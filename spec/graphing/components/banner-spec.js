const { renderBanner } = require('../../../src/graphing/components/banner')

jest.mock('../../../src/config', () => () => ({ featureToggles: { UIRefresh2022: true } }))
jest.mock('d3', () => ({
  select: (selector) => {
    const selection = (element) => ({
      text: (value) => {
        if (value === undefined) return element.textContent
        element.textContent = value
        return selection(element)
      },
      append: (tag) => {
        const child = global.document.createElement(tag)
        element.appendChild(child)
        return selection(child)
      },
      classed: (className, enabled) => {
        element.classList.toggle(className, enabled)
        return selection(element)
      },
      on: (event, handler) => {
        element.addEventListener(event, handler)
        return selection(element)
      },
    })
    return selection(global.document.querySelector(selector))
  },
}))

describe('renderBanner', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div class="hero-banner__wrapper"><h1 class="hero-banner__title-text">IQ Radar</h1></div>
      <main><div id="pdf-cover-page"><h1 class="pdf-title"></h1></div></main>
    `
  })

  it('omits a duplicate subtitle but retains the primary and PDF titles', () => {
    document.title = 'iq radar'
    const renderFullRadar = jest.fn()

    renderBanner(renderFullRadar)

    expect(document.querySelector('.hero-banner__title-text').textContent).toBe('IQ Radar')
    expect(document.querySelector('.hero-banner__subtitle-text')).toBeNull()
    expect(document.querySelector('.pdf-title').textContent).toBe('Iq radar')
    document.querySelector('.hero-banner__title-text').click()
    expect(renderFullRadar).toHaveBeenCalledTimes(1)
  })

  it('keeps a distinct radar title as the subtitle and PDF title', () => {
    document.title = 'team radar'

    renderBanner(jest.fn())

    expect(document.querySelector('.hero-banner__subtitle-text').textContent).toBe('Team radar')
    expect(document.querySelector('.pdf-title').textContent).toBe('Team radar')
  })
})
