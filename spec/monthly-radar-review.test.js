const { test } = require('node:test')
const assert = require('node:assert/strict')
const { run, modelEndpoint } = require('../scripts/monthly-radar-review')

const source = 'https://techcommunity.microsoft.com/blog/example'
const route = (quadrant, name = quadrant) => ({
  name,
  quadrant,
  ring: 'Preview',
  isNew: 'TRUE',
  description: `<p><strong>Route:</strong> Example.</p><p><strong>Status:</strong> Preview.</p><p><strong>Prerequisites and caveats:</strong> Access required.</p><p><strong>Sources:</strong> <a href="${source}">Source</a></p>`,
})
const baseline = ['Work IQ', 'Web IQ', 'Fabric IQ', 'Foundry IQ'].map((quadrant) => route(quadrant))
const env = {
  WEBIQ_API_KEY: 'web-key',
  AZURE_OPENAI_API_KEY: 'model-key',
  AZURE_OPENAI_ENDPOINT: 'https://example.openai.azure.com',
  AZURE_OPENAI_DEPLOYMENT: 'model',
  GITHUB_TOKEN: 'github-key',
  GITHUB_REPOSITORY: 'owner/repo',
}
const ok = (data) => ({ ok: true, json: async () => data })

function fakeFetch(updates) {
  const calls = []
  async function fetchImpl(url, options) {
    calls.push({ url, options })
    if (url === 'https://api.github.com/repos/owner/repo') return ok({ default_branch: 'main' })
    if (url.endsWith('/git/ref/heads/main')) return ok({ object: { sha: 'base-sha' } })
    if (url.includes('/contents/src/microsoft-iq-radar.json?')) {
      return ok({
        encoding: 'base64',
        sha: 'file-sha',
        content: Buffer.from(JSON.stringify(baseline)).toString('base64'),
      })
    }
    if (url === 'https://api.microsoft.ai/v3/search/web') return ok({ webResults: [{ url: source }] })
    if (url === 'https://example.openai.azure.com/openai/v1/chat/completions') {
      return ok({ choices: [{ message: { content: JSON.stringify({ updates }) } }] })
    }
    if (url.endsWith('/git/refs') || url.endsWith('/contents/src/microsoft-iq-radar.json')) return ok({})
    if (url.endsWith('/pulls')) return ok({ html_url: 'https://github.com/owner/repo/pull/1' })
    throw new Error(`Unexpected request: ${url}`)
  }
  return { calls, fetchImpl }
}

test('creates a monthly branch and review PR only after validating model proposals', async () => {
  const added = route('Foundry IQ', 'New route')
  const { calls, fetchImpl } = fakeFetch([added])
  await run(env, fetchImpl, new Date('2026-11-01T09:00:00Z'))
  const createRef = calls.find((call) => call.url.endsWith('/git/refs'))
  assert.deepEqual(JSON.parse(createRef.options.body), { ref: 'refs/heads/iq-radar-review/2026-11', sha: 'base-sha' })
  const put = calls.find((call) => call.options.method === 'PUT')
  const payload = JSON.parse(put.options.body)
  assert.equal(payload.branch, 'iq-radar-review/2026-11')
  assert.deepEqual(JSON.parse(Buffer.from(payload.content, 'base64').toString('utf8')), [...baseline, added])
  assert.equal(calls.filter((call) => call.url === 'https://api.microsoft.ai/v3/search/web').length, 4)
  assert.equal(calls.filter((call) => call.url.endsWith('/pulls')).length, 1)
  assert.match(JSON.parse(calls.find((call) => call.url.endsWith('/pulls')).options.body).body, /radar data date/)
  assert.equal(calls.find((call) => call.url.includes('/openai/v1/')).options.redirect, 'error')
})

test('does not publish unverified citations or create empty pull requests', async () => {
  const bad = {
    ...route('Foundry IQ', 'Bad'),
    description: route('Foundry IQ').description.replace(source, 'https://example.com/'),
  }
  const badRun = fakeFetch([bad])
  await assert.rejects(run(env, badRun.fetchImpl), /cited source/)
  assert.equal(
    badRun.calls.some((call) => call.url.endsWith('/git/refs')),
    false,
  )
  const emptyRun = fakeFetch([])
  await run(env, emptyRun.fetchImpl)
  assert.equal(
    emptyRun.calls.some((call) => call.url.endsWith('/git/refs')),
    false,
  )
})

test('rejects unsafe model endpoints and missing credentials before network access', async () => {
  assert.throws(() => modelEndpoint('https://example.com'), /Azure OpenAI/)
  assert.throws(() => modelEndpoint('https://example.openai.azure.com.evil.example'), /Azure OpenAI/)
  assert.throws(() => modelEndpoint('https://example.openai.azure.com/path'), /Azure OpenAI/)
  await assert.rejects(
    run({ ...env, WEBIQ_API_KEY: '' }, async () => {
      throw new Error('unexpected network')
    }),
    /WEBIQ_API_KEY/,
  )
})
