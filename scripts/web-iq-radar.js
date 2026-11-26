#!/usr/bin/env node

const fs = require('node:fs/promises')

const endpoint = 'https://api.microsoft.ai/v3/search/web'
const quadrants = ['Work IQ', 'Web IQ', 'Fabric IQ', 'Foundry IQ']
const rings = ['Native GA', 'Configured', 'Preview', 'Announced']
const fields = ['name', 'ring', 'quadrant', 'isNew', 'description']
const officialHosts = [
  'learn.microsoft.com',
  'azure.microsoft.com',
  'blogs.microsoft.com',
  'community.fabric.microsoft.com',
  'techcommunity.microsoft.com',
  'www.microsoft.com',
]

async function readJson(path) {
  return JSON.parse(await fs.readFile(path, 'utf8'))
}

async function writeNewJson(path, data) {
  await fs.writeFile(path, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' })
}

async function search(query, apiKey, fetchImpl = fetch) {
  if (!query || !query.trim() || query.length > 1000) throw new Error('Query must be 1-1000 characters.')
  if (!apiKey || !apiKey.trim()) throw new Error('Set WEBIQ_API_KEY before searching.')
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'x-apikey': apiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ query, maxResults: 10, contentFormat: 'passage', maxLength: 3000 }),
    signal: AbortSignal.timeout(30000),
    redirect: 'error',
  })
  if (!response.ok) throw new Error(`Web IQ search failed with HTTP ${response.status}.`)
  const data = await response.json()
  if (!data || typeof data !== 'object' || !Array.isArray(data.webResults)) {
    throw new Error('Web IQ returned an invalid webResults response.')
  }
  return { query, webResults: data.webResults }
}

function routeKey(route) {
  return JSON.stringify([route.quadrant, route.name])
}

function validateDataset(routes) {
  if (!Array.isArray(routes) || routes.length === 0) throw new Error('Dataset must be a nonempty array.')
  const keys = new Set()
  for (const route of routes) {
    if (!route || typeof route !== 'object' || Array.isArray(route)) throw new Error('Invalid dataset entry.')
    if (fields.some((field) => typeof route[field] !== 'string' || !route[field].trim())) {
      throw new Error('Every dataset entry must have nonempty string fields.')
    }
    if (Object.keys(route).sort().join(',') !== [...fields].sort().join(',')) {
      throw new Error('Dataset entries must use the existing five-field schema.')
    }
    if (
      !quadrants.includes(route.quadrant) ||
      !rings.includes(route.ring) ||
      !['TRUE', 'FALSE'].includes(route.isNew)
    ) {
      throw new Error(`Invalid quadrant, ring, or isNew value for ${route.name}.`)
    }
    const key = routeKey(route)
    if (keys.has(key)) throw new Error(`Duplicate route: ${route.quadrant} / ${route.name}.`)
    keys.add(key)
  }
  if (quadrants.some((quadrant) => !routes.some((route) => route.quadrant === quadrant))) {
    throw new Error('Dataset must retain all four peer IQ sectors.')
  }
}

function propose(routes, evidence, updates) {
  validateDataset(routes)
  if (!evidence || typeof evidence.query !== 'string' || !Array.isArray(evidence.webResults)) {
    throw new Error('Invalid Web IQ evidence file.')
  }
  if (!Array.isArray(updates) || updates.length === 0) throw new Error('Reviewed updates must be a nonempty array.')
  const urls = new Set(
    evidence.webResults.filter((result) => result && typeof result.url === 'string').map((r) => r.url),
  )
  const candidate = routes.slice()
  const seen = new Set()
  for (const route of updates) {
    if (!route || typeof route !== 'object') throw new Error('Invalid reviewed route.')
    const key = routeKey(route)
    if (seen.has(key)) throw new Error('Reviewed updates contain duplicate routes.')
    seen.add(key)
    if (typeof route.description !== 'string') throw new Error('Reviewed route requires a description.')
    for (const label of ['Route', 'Status', 'Prerequisites and caveats', 'Sources']) {
      if (!route.description.includes(`<strong>${label}:</strong>`)) {
        throw new Error(`Reviewed route must include ${label}.`)
      }
    }
    const sourceSection = route.description.split('<strong>Sources:</strong>')[1]
    const links = [...sourceSection.matchAll(/href="([^"]+)"/g)].map((match) => match[1])
    if (
      !links.length ||
      links.some((link) => {
        try {
          const url = new URL(link)
          return url.protocol !== 'https:' || !officialHosts.includes(url.hostname) || !urls.has(link)
        } catch {
          return true
        }
      })
    ) {
      throw new Error('Every cited source must be an official HTTPS URL returned by this search.')
    }
    if (
      route.ring === 'Announced' &&
      (!/coming soon/i.test(route.description) ||
        !/not available|not represented as available/i.test(route.description))
    ) {
      throw new Error('Announced routes must explicitly say coming soon and not available.')
    }
    const index = candidate.findIndex((existing) => routeKey(existing) === key)
    if (index === -1) candidate.push(route)
    else candidate[index] = route
  }
  validateDataset(candidate)
  return candidate
}

async function main(args) {
  const [command, ...params] = args
  if (command === 'search' && params.length === 2) {
    const [query, output] = params
    await writeNewJson(output, await search(query, process.env.WEBIQ_API_KEY))
    console.log(`Evidence written to ${output}; review sources and route-specific status before proposing changes.`)
  } else if (command === 'propose' && params.length === 4) {
    const [dataset, evidence, updates, output] = params
    const candidate = propose(await readJson(dataset), await readJson(evidence), await readJson(updates))
    await writeNewJson(output, candidate)
    console.log(`Candidate written to ${output}; review its diff before replacing the curated dataset.`)
  } else {
    throw new Error(
      'Usage: web-iq-radar.js search <query> <new-evidence.json> | propose <dataset.json> <evidence.json> <reviewed-updates.json> <new-candidate.json>',
    )
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}

module.exports = { main, propose, search, validateDataset }
