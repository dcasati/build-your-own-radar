const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { main, propose, search } = require('../scripts/web-iq-radar')

const source = 'https://learn.microsoft.com/en-us/web-iq/integrations/mcp'
const entry = (quadrant, name = quadrant) => ({
  name,
  ring: 'Configured',
  quadrant,
  isNew: 'FALSE',
  description: `<p><strong>Route:</strong> Example.</p><p><strong>Status:</strong> Configured.</p><p><strong>Prerequisites and caveats:</strong> Access required.</p><p><strong>Sources:</strong> <a href="${source}">Source</a></p>`,
})
const baseline = () => ['Work IQ', 'Web IQ', 'Fabric IQ', 'Foundry IQ'].map((quadrant) => entry(quadrant))
const evidence = { query: 'example', webResults: [{ title: 'Source', url: source, content: 'Example' }] }

test('search uses the documented request and returns actual evidence', async () => {
  const result = await search('example', 'test-key', async (url, options) => {
    assert.equal(url, 'https://api.microsoft.ai/v3/search/web')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['x-apikey'], 'test-key')
    assert.deepEqual(JSON.parse(options.body), {
      query: 'example',
      maxResults: 10,
      contentFormat: 'passage',
      maxLength: 3000,
    })
    return { ok: true, json: async () => ({ webResults: evidence.webResults }) }
  })
  assert.deepEqual(result, evidence)
})

test('search rejects missing credentials, errors and malformed results', async () => {
  await assert.rejects(search('example', ''), /WEBIQ_API_KEY/)
  await assert.rejects(
    search('example', 'key', async () => ({ ok: false, status: 403 })),
    /HTTP 403/,
  )
  await assert.rejects(
    search('example', 'key', async () => ({ ok: true, json: async () => ({ webResults: {} }) })),
    /invalid webResults/,
  )
  await assert.rejects(
    search('example', 'key', async () => ({ ok: true, json: async () => ({}) })),
    /invalid webResults/,
  )
})

test('reviewed updates preserve other routes and can add a named route', () => {
  const original = baseline()
  const changed = { ...original[1], ring: 'Preview' }
  const added = entry('Fabric IQ', 'A new route')
  const result = propose(original, evidence, [changed, added])
  assert.equal(result.length, 5)
  assert.deepEqual(result[0], original[0])
  assert.deepEqual(result[1], changed)
  assert.deepEqual(result[2], original[2])
  assert.deepEqual(result[4], added)
  assert.equal(original[1].ring, 'Configured')
})

test('rejects unsupported citations, malformed routes, duplicate updates and missing sectors', () => {
  const original = baseline()
  assert.throws(
    () =>
      propose(original, evidence, [
        { ...original[1], description: original[1].description.replace(source, 'https://learn.microsoft.com/other') },
      ]),
    /cited source/,
  )
  assert.throws(() => propose(original, evidence, [{ ...original[1], ring: 'Unknown' }]), /Invalid quadrant/)
  assert.throws(() => propose(original, evidence, [original[1], original[1]]), /duplicate routes/)
  assert.throws(() => propose(original.slice(1), evidence, [original[1]]), /four peer/)
  assert.throws(() => propose(original, evidence, [{ ...original[1], ring: 'Announced' }]), /coming soon/)
})

test('candidate output cannot overwrite an existing file or the curated dataset', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'iq-radar-'))
  try {
    const dataset = path.join(dir, 'dataset.json')
    const results = path.join(dir, 'evidence.json')
    const updates = path.join(dir, 'updates.json')
    const candidate = path.join(dir, 'candidate.json')
    const original = JSON.stringify(baseline())
    await fs.writeFile(dataset, original)
    await fs.writeFile(results, JSON.stringify(evidence))
    await fs.writeFile(updates, JSON.stringify([entry('Web IQ')]))
    await main(['propose', dataset, results, updates, candidate])
    assert.equal(await fs.readFile(dataset, 'utf8'), original)
    assert.equal(JSON.parse(await fs.readFile(candidate, 'utf8')).length, 4)
    await assert.rejects(main(['propose', dataset, results, updates, dataset]), /EEXIST/)
    await assert.rejects(main(['propose', dataset, results, updates, candidate]), /EEXIST/)
    assert.equal(await fs.readFile(dataset, 'utf8'), original)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})
