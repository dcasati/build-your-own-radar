const routes = require('../src/microsoft-iq-radar.json')

describe('Microsoft IQ Radar data', () => {
  const expectedQuadrants = ['Fabric IQ', 'Foundry IQ', 'Web IQ', 'Work IQ']

  it('covers exactly the four peer IQ capabilities', () => {
    expect([...new Set(routes.map((route) => route.quadrant))].sort()).toEqual(expectedQuadrants)
  })

  it('gives every route a status, caveats, and an official source', () => {
    routes.forEach((route) => {
      expect(route.name).toBeTruthy()
      expect(route.description).toContain('<strong>Route:</strong>')
      expect(route.description).toContain('<strong>Status:</strong>')
      expect(route.description).toContain('<strong>Prerequisites and caveats:</strong>')
      expect(route.description).toContain('<strong>Sources:</strong>')
      expect(route.description).toMatch(
        /href="https:\/\/(learn\.microsoft\.com|azure\.microsoft\.com|blogs\.microsoft\.com|community\.fabric\.microsoft\.com|techcommunity\.microsoft\.com|www\.microsoft\.com)\//,
      )
    })
  })

  it('identifies hosted agents on AKS as a limited preview hosting option, not automatic IQ provisioning', () => {
    const route = routes.find((entry) => entry.name === 'Foundry hosted agents on AKS')
    expect(route).toMatchObject({ quadrant: 'Foundry IQ', ring: 'Preview', isNew: 'TRUE' })
    expect(route.description).toContain('Limited preview')
    expect(route.description).toContain('not evidence that Foundry IQ is automatically provisioned or connected')
    expect(route.description).toContain('https://techcommunity.microsoft.com/blog/appsonazureblog/')
  })

  it('distinguishes Copilot agents and Chat from unverified or basic-only routes', () => {
    const builder = routes.find((entry) => entry.name === 'Agent Builder declarative agents')
    const agents = routes.find((entry) => entry.name === 'Researcher and Analyst agents')
    const chat = routes.find((entry) => entry.name === 'Copilot Chat Work IQ grounding')

    expect(builder).toMatchObject({ quadrant: 'Work IQ', ring: 'Configured', isNew: 'TRUE' })
    for (const route of [agents, chat]) {
      expect(route).toMatchObject({ quadrant: 'Work IQ', ring: 'Native GA', isNew: 'TRUE' })
    }
    expect(builder.description).toContain('SharePoint agents are a separate experience')
    expect(builder.description).toContain('does not establish that they use the Work IQ MCP endpoint')
    expect(agents.description).toContain('does not imply every Microsoft 365 agent')
    expect(chat.description).toContain('Basic Chat is primarily web-grounded')
    expect(chat.description).toContain('do not assume every Chat response uses Work IQ')
  })

  it('keeps announced capabilities out of available rings', () => {
    routes
      .filter((route) => route.ring === 'Announced')
      .forEach((route) => {
        expect(route.description).toMatch(/Coming soon|coming soon/)
        expect(route.description).toMatch(/not available|not represented as available/i)
      })
  })

  it('distinguishes Work IQ routes and Foundry IQ source-specific retrieval paths', () => {
    const workIqCodeRoute = routes.find((route) => route.name === 'Work IQ Code plugin / MCP')
    const workIqChatGptRoute = routes.find((route) => route.name === 'ChatGPT Business and Enterprise plugin')
    const anthropicWorkIqRoute = routes.find((route) => route.name === 'Anthropic Work IQ plugin')
    const foundryMcpRoute = routes.find((route) => route.name === 'Foundry IQ knowledge base MCP endpoint')
    const foundryRestRoute = routes.find((route) => route.name === 'Foundry IQ REST agentic retrieval')

    expect(workIqCodeRoute.description).toContain(
      'live Claude authentication and behavior have not been independently verified',
    )
    expect(workIqChatGptRoute.description).toContain('workspace administrator')
    expect(anthropicWorkIqRoute.description).toContain(
      'separately describes OpenAI and Anthropic Work IQ plugins as generally available',
    )
    expect(anthropicWorkIqRoute.description).toContain("The sources don't reconcile")
    expect(foundryMcpRoute.description).toContain('RemoteTool connection is preview')
    expect(foundryRestRoute.description).toContain('GA REST contract')
  })
})
