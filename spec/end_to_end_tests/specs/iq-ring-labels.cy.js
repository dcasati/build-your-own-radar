describe('IQ Radar ring labels', () => {
  it('shows and clears no-results search guidance', () => {
    cy.visit(Cypress.env('host'))
    cy.get('#auto-complete').type('no-such-iq-connection')
    cy.get('.iq-search-feedback').should('be.visible').and('contain.text', 'No connections found')
    cy.get('#auto-complete').clear().type('Copilot')
    cy.get('.iq-search-feedback').should('be.empty')
    cy.get('.ui-menu-item').should('exist')
    cy.get('#auto-complete').clear()
    cy.get('.iq-search-feedback').should('be.empty')
  })

  it('copies the current route link and reports clipboard errors', () => {
    cy.viewport(1440, 900)
    cy.visit(Cypress.env('host'), {
      onBeforeLoad(win) {
        Object.defineProperty(win.navigator, 'clipboard', {
          configurable: true,
          value: { writeText: cy.stub().resolves().as('copy') },
        })
      },
    })
    cy.get('.blip-link[aria-label*="Microsoft 365 Copilot context"]').click()
    cy.get('.iq-route-copy').click()
    cy.get('.iq-route-permalink')
      .invoke('prop', 'href')
      .then((url) => cy.get('@copy').should('have.been.calledOnceWithExactly', url))
    cy.get('.iq-copy-status').should('have.text', 'Link copied.')
    cy.get('@copy').then((stub) => stub.rejects(new Error('Clipboard denied')))
    cy.get('.iq-route-copy').click()
    cy.get('.iq-copy-status').should('contain.text', 'Could not copy the link')
    cy.get('.iq-route-permalink').should('be.visible').and('have.attr', 'href').and('contain', 'route=')
    cy.get('.iq-route-close').click()
    cy.get('.iq-copy-status').should('be.empty')
  })

  it('expands dot hit areas without changing the visible dot and opens the intended route', () => {
    cy.viewport(1440, 900)
    cy.visit(Cypress.env('host'))
    cy.get('.blip-link[aria-label*="Microsoft 365 Copilot context"]')
      .find('.iq-blip-target')
      .should(($target) => {
        const bounds = $target[0].getBoundingClientRect()
        const dot = $target[0].parentNode.querySelector('circle').getBoundingClientRect()
        if (bounds.width <= dot.width || bounds.height <= dot.height) throw new Error('Target is not larger than dot')
      })
      .click('left')
    cy.get('#iq-route-title').should('have.text', 'Microsoft 365 Copilot context')
  })
  ;[1440, 390].forEach((width) => {
    it(`introduces the radar and leads to working routes at ${width}px`, () => {
      cy.viewport(width, 900)
      cy.visit(Cypress.env('host'))
      cy.get('.iq-radar-context').should('be.visible').and('contain.text', 'Explore documented connections')
      cy.get('.iq-radar-updated time')
        .should('be.visible')
        .should(($time) => {
          const date = $time.attr('datetime')
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Invalid radar data date')
          const label = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric',
            timeZone: 'UTC',
          })
          if ($time.text() !== label) throw new Error('Visible date does not match the machine-readable date')
        })
      cy.get('#auto-complete').should('be.visible').and('have.attr', 'aria-label', 'Find a connection')
      cy.get('#auto-complete').should(($input) => {
        if ($input[0].getBoundingClientRect().bottom > 844) throw new Error('Search must be above the fold')
      })
      cy.get('.iq-radar-guide').should('not.have.attr', 'open')
      cy.get('.iq-radar-guide summary').click()
      cy.get('.iq-radar-start li').should('have.length', 3)
      cy.get('.iq-radar-rings').should('be.visible').and('contain.text', 'Requires setup')
      cy.get('.iq-radar-guide')
        .invoke('text')
        .should('match', /not a quality\s+ranking/)
      cy.get('.iq-radar-guide summary').click()
      cy.get('#auto-complete').type('Microsoft 365 Copilot context')
      cy.get('.ui-menu-item').first().click()
      cy.get('.iq-route-panel')
        .should('be.visible')
        .and('contain.text', 'Prerequisites and caveats')
        .and('contain.text', 'Sources')
    })
  })

  it('keeps the map stable, synchronizes accessible state, and restores route history', () => {
    cy.viewport(1440, 1000)
    cy.visit(Cypress.env('host'))
    let mapWidth
    cy.get('#radar-plot').then(($map) => {
      mapWidth = $map[0].getBoundingClientRect().width
    })
    cy.get('.blip-link[aria-label*="Microsoft 365 Copilot context"]').click()
    cy.get('#iq-route-title').should('have.text', 'Microsoft 365 Copilot context').and('be.focused')
    cy.get('.iq-route-meta').should('have.text', 'Work IQ / Built in')
    cy.get('.blip-list__item-container[data-blip-id="1"] button').should('have.attr', 'aria-expanded', 'true')
    cy.location('hash').should('include', 'route=')
    cy.get('#radar-plot').should('not.have.class', 'quadrant-view')
    cy.get('#radar-plot').should(($map) => {
      if ($map[0].getBoundingClientRect().width !== mapWidth) throw new Error('Selecting a route resized the map')
      const bounds = $map[0].getBoundingClientRect()
      $map.find('.quadrant-group-first .line-text').each((_index, label) => {
        const labelBounds = label.getBoundingClientRect()
        if (labelBounds.left < bounds.left || labelBounds.right > bounds.right) {
          throw new Error('Ring label is clipped')
        }
      })
    })
    cy.reload()
    cy.get('#iq-route-title').should('have.text', 'Microsoft 365 Copilot context')
    cy.get('.iq-route-close').click()
    cy.get('.blip-list__item-container[data-blip-id="1"] button').should('have.attr', 'aria-expanded', 'false')
    cy.go('back')
    cy.get('#iq-route-title').should('have.text', 'Microsoft 365 Copilot context')
    cy.go('forward')
    cy.get('#iq-route-title').should('have.text', 'Explore a connection')
  })

  it('animates sector zoom and the return to all IQs without moving the layout', () => {
    cy.viewport(1440, 1000)
    cy.visit(Cypress.env('host'))
    let overviewWidth
    cy.get('#radar-plot').then(($map) => {
      overviewWidth = $map[0].viewBox.baseVal.width
    })
    cy.contains('.iq-nav button', 'Work IQ').click()
    cy.window().then(
      (win) =>
        new Cypress.Promise((resolve, reject) => {
          const started = performance.now()
          function checkFrame() {
            const width = win.document.querySelector('#radar-plot').viewBox.baseVal.width
            if (width > 592 && width < overviewWidth) return resolve()
            if (performance.now() - started > 2000) return reject(new Error('Sector zoom did not animate'))
            win.requestAnimationFrame(checkFrame)
          }
          checkFrame()
        }),
    )
    cy.get('#radar-plot').should(($map) => {
      if (Math.abs($map[0].viewBox.baseVal.width - 592) > 0.01) throw new Error('Zoom has not settled')
    })
    cy.contains('.iq-nav button', 'All IQs').click()
    cy.get('#radar-plot').should(($map) => {
      if (Math.abs($map[0].viewBox.baseVal.width - overviewWidth) > 0.01) {
        throw new Error('Overview has not settled')
      }
    })
    cy.get('.quadrant-group').should('not.have.attr', 'aria-hidden')
  })

  it('skips zoom animation when reduced motion is requested', () => {
    cy.viewport(1440, 1000)
    cy.visit(Cypress.env('host'), {
      onBeforeLoad(win) {
        const matchMedia = win.matchMedia.bind(win)
        cy.stub(win, 'matchMedia').callsFake((query) => {
          const media = matchMedia(query)
          if (query === '(prefers-reduced-motion: reduce)') {
            Object.defineProperty(media, 'matches', { value: true })
          }
          return media
        })
      },
    })
    cy.contains('.iq-nav button', 'Work IQ').click()
    cy.get('#radar-plot').then(($map) => {
      if ($map[0].viewBox.baseVal.width !== 592) throw new Error('Reduced motion must skip interpolation')
    })
  })

  it('finishes rapid IQ selections on the latest sector with complete labels', () => {
    cy.viewport(1440, 1000)
    cy.visit(Cypress.env('host'))
    cy.window().then((win) => {
      ;['Work IQ', 'Fabric IQ', 'Foundry IQ'].forEach((iq) => {
        win.document.querySelector(`.iq-nav button[data-iq="${iq}"]`).click()
      })
    })
    cy.get('#radar-plot').should(($map) => {
      const box = $map[0].viewBox.baseVal
      if (Math.abs(box.x - 480) > 0.01 || Math.abs(box.y - 480) > 0.01 || Math.abs(box.width - 592) > 0.01) {
        throw new Error('The latest sector zoom has not settled')
      }
      const bounds = $map[0].getBoundingClientRect()
      $map.find('.quadrant-group-fourth .line-text').each((_index, label) => {
        const labelBounds = label.getBoundingClientRect()
        if (labelBounds.left < bounds.left || labelBounds.right > bounds.right) {
          throw new Error('Zoomed ring label is clipped')
        }
      })
    })
    cy.get('.quadrant-group:not(.quadrant-group-fourth)').should('have.attr', 'aria-hidden', 'true')
    cy.get('.quadrant-group-first .blip-link').first().should('have.css', 'pointer-events', 'none')
  })

  it('supports mobile IQ navigation, keyboard selection, and closing details', () => {
    cy.viewport(390, 844)
    cy.visit(Cypress.env('host'))
    cy.get('.iq-nav').should('not.be.visible')
    cy.get('.all-quadrants-mobile button').should('have.length', 4).and('be.visible')
    cy.contains('.all-quadrants-mobile button', 'Work IQ').click()
    cy.get('.all-quadrants-mobile').should('not.be.visible')
    cy.get('.iq-nav').should('be.visible')
    cy.get('.iq-nav button[data-iq="Work IQ"]').should('have.attr', 'aria-pressed', 'true')
    cy.get('.iq-nav button[data-iq="Fabric IQ"]').click().should('have.attr', 'aria-pressed', 'true')
    cy.go('back')
    cy.get('.iq-nav button[data-iq="Work IQ"]').should('have.attr', 'aria-pressed', 'true')
    cy.go('forward')
    cy.get('.iq-nav button[data-iq="Fabric IQ"]').should('have.attr', 'aria-pressed', 'true')
    cy.get('.iq-nav button[data-iq="Work IQ"]').click()
    cy.get('.quadrant-table.first button').first().focus().type('{enter}')
    cy.get('#iq-route-title').should('be.visible').and('be.focused')
    cy.get('#iq-route-title').type('{esc}')
    cy.get('.quadrant-table.first button').first().should('be.focused').and('have.attr', 'aria-expanded', 'false')
    cy.get('.iq-nav button').contains('All IQs').click()
    cy.get('.all-quadrants-mobile').should('be.visible')
    cy.get('.all-quadrants-mobile button').first().should('be.focused')
    cy.get('.iq-nav').should('not.be.visible')
    cy.get('.iq-route-panel').should('not.be.visible')
    cy.document().should((doc) => {
      if (doc.documentElement.scrollWidth > 390) throw new Error('Mobile content overflows')
    })
  })

  it('prints every IQ even when one is selected', () => {
    cy.viewport(390, 844)
    cy.visit(Cypress.env('host'))
    cy.contains('.all-quadrants-mobile button', 'Work IQ').click()
    cy.get('.quadrant-table[hidden]').should('have.length', 3)
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Emulation.setEmulatedMedia',
        params: { media: 'print' },
      }),
    )
    cy.get('.quadrant-table').each(($table) => cy.wrap($table).should('have.css', 'display', 'block'))
    cy.get('.iq-map').should('have.css', 'display', 'none')
    cy.then(() =>
      Cypress.automation('remote:debugger:protocol', {
        command: 'Emulation.setEmulatedMedia',
        params: { media: '' },
      }),
    )
    cy.get('.quadrant-table[hidden]').should('have.length', 3).and('not.be.visible')
  })

  it('explains unavailable route links rather than showing another route', () => {
    cy.viewport(390, 844)
    cy.visit(`${Cypress.env('host')}/#route=missing`)
    cy.get('#iq-route-title').should('be.visible').and('have.text', 'Connection not found')
    cy.get('.iq-route-content').should('contain.text', 'not in the current dataset')
  })

  it('preserves alternate radar labels and navigation', () => {
    cy.viewport(1440, 900)
    cy.readFile('spec/end_to_end_tests/resources/localfiles/radar.json').then((data) => {
      cy.intercept('GET', 'https://radar.example/radar.json', data)
    })
    cy.visit(`${Cypress.env('host')}/?documentId=${encodeURIComponent('https://radar.example/radar.json')}`)
    cy.get('body').should('not.have.class', 'iq-radar-page')
    cy.get('.iq-radar-updated').should('not.be.visible')
    cy.get('.iq-route-panel').should('not.exist')
    cy.get('.quadrant-subnav').should('contain.text', 'All quadrants')
    cy.get('#radar-plot .line-text').first().should('have.text', 'Adopt')
    cy.contains('button', 'Print this Radar').should('exist')
  })

  it('shows complete, non-overlapping ring names on the radar', () => {
    cy.viewport(1440, 900)
    cy.visit(Cypress.env('host'))
    cy.get('#radar-plot .quadrant-group').each(($quadrant) => {
      cy.wrap($quadrant).find('.line-text').should('have.length', 4)
      const expected = ['Built in', 'Requires setup', 'Preview', 'Coming later']
      expected.forEach((name, index) => {
        cy.wrap($quadrant).find('.line-text').eq(index).should('have.text', name)
      })
      cy.wrap($quadrant)
        .find('.line-text')
        .should(($labels) => {
          const bounds = [...$labels].map((label) => label.getBoundingClientRect()).sort((a, b) => a.left - b.left)
          bounds.slice(1).forEach((bound, index) => {
            if (bounds[index].right > bound.left) throw new Error('Ring labels overlap')
          })
        })
    })
  })

  it('renders one semantic heading per IQ route list', () => {
    cy.viewport(1440, 900)
    cy.visit(Cypress.env('host'))
    ;['Work IQ', 'Web IQ', 'Fabric IQ', 'Foundry IQ'].forEach((name) => {
      cy.get('.quadrant-table__name')
        .filter((_index, heading) => heading.textContent === name)
        .should('have.length', 1)
    })
    cy.get('.quadrant-table').each(($table) => {
      cy.wrap($table).find('h2.quadrant-table__name').should('have.length', 1).and('be.visible')
    })
  })

  it('distinguishes new and existing blips and describes the legend', () => {
    cy.viewport(1440, 900)
    cy.visit(Cypress.env('host'))
    cy.get('.radar-legends').should('contain.text', 'New (outlined)').and('contain.text', 'Existing (solid)')
    cy.get('.blip-link[aria-label*="Foundry hosted agents on AKS"]').as('newBlip')
    cy.get('@newBlip').should('have.attr', 'aria-label').and('contain', 'New.')
    cy.get('@newBlip').find('.new-blip-outline').should('have.length', 1)
    cy.get('@newBlip').find('circle').should('have.attr', 'r', '10')
    cy.get('.blip-link[aria-label*="Microsoft 365 Copilot context"]').as('existingBlip')
    cy.get('@existingBlip').should('have.attr', 'aria-label').and('contain', 'Existing.')
    cy.get('@existingBlip').find('.new-blip-outline').should('not.exist')
    cy.get('@existingBlip').find('circle').should('have.attr', 'r', '12')
  })

  it('shows the new Work IQ agent and chat routes', () => {
    cy.visit(Cypress.env('host'))
    ;['Agent Builder declarative agents', 'Researcher and Analyst agents', 'Copilot Chat Work IQ grounding'].forEach(
      (name) => {
        cy.get('.blip-link').filter(`[aria-label*="${name}"]`).should('have.length', 1)
      },
    )
  })

  it('omits the print button from the IQ Radar', () => {
    cy.visit(Cypress.env('host'))
    cy.contains('Generate new Radar').should('not.exist')
    cy.contains('button', 'Print this Radar').should('not.exist')
  })
})
