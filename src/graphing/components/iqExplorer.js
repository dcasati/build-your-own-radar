const d3 = require('d3')

function renderIqExplorer(quadrants, size) {
  const heading = d3.select('.hero-banner__title-text').on('click', null)
  const home = document.createElement('a')
  home.href = '/'
  home.textContent = heading.text()
  heading.node().replaceChildren(home)
  const routes = quadrants.flatMap((quadrant) =>
    quadrant.quadrant.blips().map((blip) => ({
      blip,
      iq: quadrant.quadrant.name(),
      // Route names, unlike plotted numbers, stay stable when the dataset is reordered.
      key: `${quadrant.quadrant.name()}/${blip.name()}`,
    })),
  )
  const radar = document.querySelector('#radar')
  const svg = document.querySelector('#radar-plot')
  const overview = `-8 -8 ${size + 16} ${size + 16}`
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  svg.setAttribute('viewBox', overview)
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet')
  svg.setAttribute('aria-label', 'IQ integration routes. Select a numbered dot to open its details.')
  const map = document.createElement('div')
  map.className = 'iq-map'
  radar.prepend(map)
  map.append(svg, document.querySelector('.radar-legends'))

  const panel = document.createElement('aside')
  panel.className = 'iq-route-panel'
  panel.id = 'iq-route-panel'
  panel.setAttribute('aria-labelledby', 'iq-route-title')
  panel.innerHTML = `
    <div class="iq-route-panel__actions">
      <a class="iq-route-permalink" hidden>Link to this route</a>
      <button type="button" class="iq-route-copy" hidden>Copy link</button>
      <button type="button" class="iq-route-close" hidden>Close details</button>
    </div>
    <p class="iq-copy-status" role="status" aria-live="polite"></p>
    <p class="iq-route-meta"></p>
    <h2 id="iq-route-title" tabindex="-1">Explore a connection</h2>
    <div class="iq-route-content"><p>Select a numbered dot or route name to see its availability, requirements, and sources.</p></div>`
  map.after(panel)

  const mobileChoices = document.querySelector('.all-quadrants-mobile')
  const nav = document.querySelector('.iq-nav')
  mobileChoices.querySelectorAll('button').forEach((button) => {
    button.style.removeProperty('background-image')
  })
  const mobileHint = document.createElement('p')
  mobileHint.className = 'iq-mobile-hint'
  mobileHint.textContent = 'Choose an IQ to see its connections.'
  mobileChoices.prepend(mobileHint)
  radar.before(mobileChoices)
  document.querySelector('.iq-ring-key').hidden = false

  const routeList = document.querySelector('.quadrant-table__container')
  routeList.setAttribute('aria-label', 'Connections by IQ and availability')
  routeList.setAttribute('role', 'region')
  const announcement = document.createElement('p')
  announcement.className = 'iq-sr-only'
  announcement.setAttribute('role', 'status')
  radar.append(announcement)

  const title = panel.querySelector('h2')
  const content = panel.querySelector('.iq-route-content')
  const close = panel.querySelector('.iq-route-close')
  const permalink = panel.querySelector('.iq-route-permalink')
  const copy = panel.querySelector('.iq-route-copy')
  const copyStatus = panel.querySelector('.iq-copy-status')
  let selectedRoute
  let selectedIq = ''
  let returnTarget
  let cameraOrder
  let viewVersion = 0

  const blipLinks = d3
    .selectAll('.blip-link')
    .nodes()
    .filter((link) => routes.some((route) => String(route.blip.id()) === link.dataset.blipId))
  const centers = blipLinks.map((link) => link.transform.baseVal.consolidate().matrix)
  blipLinks.forEach((link, index) => {
    const closest = Math.min(
      ...centers
        .filter((_center, other) => other !== index)
        .map((center) => Math.hypot(center.e - centers[index].e, center.f - centers[index].f) / 2),
    )
    const radius = Math.min(22, closest - 0.25)
    d3.select(link)
      .insert('path', ':first-child')
      .attr('class', 'iq-blip-target')
      .attr(
        'd',
        `M ${18 - radius} 18 a ${radius} ${radius} 0 1 0 ${radius * 2} 0 a ${radius} ${radius} 0 1 0 -${radius * 2} 0`,
      )
      .attr('fill', 'transparent')
      .attr('pointer-events', 'all')
      .attr('aria-hidden', 'true')
  })

  function updateCamera(order, animate) {
    if (cameraOrder === order) return
    cameraOrder = order
    const half = size / 2
    const frames = {
      first: [-16, -16],
      second: [-16, half - 48],
      third: [half - 48, -16],
      fourth: [half - 48, half - 48],
    }
    // Leave room around the sector for the complete outer ring labels.
    const frame = order ? `${frames[order].join(' ')} ${half + 64} ${half + 64}` : overview
    const chart = d3.select(svg).interrupt('iq-zoom')
    if (!animate || reducedMotion.matches || window.innerWidth <= 900) {
      chart.attr('viewBox', frame)
    } else {
      chart.transition('iq-zoom').duration(800).ease(d3.easeCubicInOut).attr('viewBox', frame)
    }
  }

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      const order = cameraOrder
      cameraOrder = undefined
      if (order) updateCamera(order, false)
      else d3.select(svg).interrupt('iq-zoom').attr('viewBox', overview)
    }
  })

  const groups = d3.selectAll('.quadrant-group')
  groups
    .on('mouseover', function () {
      const hovered = this
      groups.classed('iq-hover-muted', function () {
        return this !== hovered
      })
    })
    .on('mouseout', () => groups.classed('iq-hover-muted', false))

  function writeLocation() {
    const params = new URLSearchParams()
    if (selectedIq) params.set('iq', selectedIq)
    if (selectedRoute) params.set('route', selectedRoute.key)
    const hash = params.size ? `#${params}` : '#iq-radar-explorer'
    if (location.hash !== hash) history.pushState(null, '', hash)
  }

  function updateView(animate = true) {
    viewVersion++
    copyStatus.textContent = ''
    panel.scrollTop = 0
    radar.dataset.iq = selectedIq
    nav.classList.toggle('iq-overview', !selectedIq && !selectedRoute)
    const activeOrder = quadrants.find((quadrant) => quadrant.quadrant.name() === selectedIq)?.order
    svg.classList.toggle('iq-zoomed', Boolean(activeOrder))
    updateCamera(activeOrder, animate)
    d3.selectAll('.iq-nav button').attr('aria-pressed', function () {
      return this.dataset.iq === selectedIq ? 'true' : 'false'
    })
    groups
      .classed('iq-hover-muted', false)
      .classed('iq-muted', function () {
        return Boolean(activeOrder && !this.classList.contains(`quadrant-group-${activeOrder}`))
      })
      .attr('aria-hidden', function () {
        return this.classList.contains('iq-muted') ? 'true' : null
      })
      .style('opacity', null)
    d3.selectAll('.quadrant-table').each(function () {
      this.hidden = Boolean(activeOrder && !this.classList.contains(activeOrder))
      this.classList.add('selected')
    })
    d3.selectAll('.blip-list__item-container__name')
      .attr('aria-hidden', null)
      .attr('tabindex', null)
      .attr('aria-controls', panel.id)
      .attr('aria-expanded', function () {
        return this.parentElement.dataset.blipId === String(selectedRoute?.blip.id()) ? 'true' : 'false'
      })
    d3.selectAll('.blip-list__item-container').classed('iq-selected', function () {
      return this.dataset.blipId === String(selectedRoute?.blip.id())
    })
    d3.selectAll('.blip-link')
      .attr('tabindex', function () {
        return this.closest('.iq-muted') ? -1 : null
      })
      .attr('aria-current', function () {
        return this.dataset.blipId === String(selectedRoute?.blip.id()) ? 'true' : null
      })
      .attr('href', function () {
        const route = routes.find((entry) => String(entry.blip.id()) === this.dataset.blipId)
        return route ? `#${new URLSearchParams({ route: route.key })}` : null
      })
    d3.selectAll('.quadrant-rect')
      .attr('tabindex', function () {
        return this.closest('.iq-muted') ? -1 : 0
      })
      .attr('role', 'button')
      .attr('aria-label', function () {
        const quadrant = quadrants.find((entry) => this.closest(`.quadrant-group-${entry.order}`))
        return `Show ${quadrant.quadrant.name()} connections`
      })
    mobileChoices.hidden = Boolean(selectedIq || selectedRoute)
    panel.classList.toggle('has-route', Boolean(selectedRoute))
    close.hidden = !selectedRoute
    permalink.hidden = !selectedRoute
    copy.hidden = !selectedRoute
    if (selectedRoute) {
      title.textContent = selectedRoute.blip.name()
      panel.querySelector('.iq-route-meta').textContent = `${selectedRoute.iq} / ${selectedRoute.blip.ring().name()}`
      content.innerHTML = selectedRoute.blip.description()
      permalink.href = `#${new URLSearchParams({ iq: selectedIq, route: selectedRoute.key })}`
    } else {
      title.textContent = 'Explore a connection'
      panel.querySelector('.iq-route-meta').textContent = selectedIq || 'Four IQs. Documented routes.'
      content.innerHTML =
        '<p>Select a numbered dot or route name to see its availability, requirements, and sources.</p>'
    }
  }

  function focusDetails() {
    // Focus does not wait on an animation timer.
    title.focus()
  }

  function selectRoute(route, trigger) {
    returnTarget = trigger || document.activeElement
    selectedRoute = route
    selectedIq = route.iq
    updateView()
    writeLocation()
    focusDetails()
  }

  window.addEventListener('iq-select-route', (event) => {
    const route = routes.find((entry) => String(entry.blip.id()) === event.detail.id)
    if (route) selectRoute(route, event.detail.trigger)
  })
  window.addEventListener('iq-select-sector', (event) => {
    const focusMobileChoices =
      !event.detail.name && nav.contains(document.activeElement) && window.matchMedia('(max-width: 900px)').matches
    selectedIq = event.detail.name || ''
    selectedRoute = undefined
    updateView()
    writeLocation()
    announcement.textContent = selectedIq ? `Showing ${selectedIq} connections.` : 'Showing all IQ connections.'
    if (focusMobileChoices) mobileChoices.querySelector('button').focus()
  })
  close.addEventListener('click', () => {
    selectedRoute = undefined
    updateView()
    writeLocation()
    if (returnTarget?.isConnected && returnTarget !== document.body) returnTarget.focus()
    else document.querySelector('.iq-nav button[aria-pressed="true"]').focus()
  })
  copy.addEventListener('click', async () => {
    const version = viewVersion
    const url = permalink.href
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(url)
      if (version === viewVersion) copyStatus.textContent = 'Link copied.'
    } catch (error) {
      if (version === viewVersion) {
        copyStatus.textContent = 'Could not copy the link. Use “Link to this route” to copy it manually.'
      }
    }
  })
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && selectedRoute) close.click()
  })

  function restoreLocation(animate = true) {
    const params = new URLSearchParams(location.hash.slice(1))
    const routeKey = params.get('route')
    selectedRoute = routes.find((route) => route.key === routeKey)
    const iq = params.get('iq')
    selectedIq = selectedRoute?.iq || (quadrants.some((q) => q.quadrant.name() === iq) ? iq : '')
    updateView(animate)
    if (routeKey && !selectedRoute) {
      panel.classList.add('has-route')
      title.textContent = 'Connection not found'
      content.textContent = 'This route is not in the current dataset. Choose an IQ or search for another connection.'
    }
  }
  window.addEventListener('popstate', () => restoreLocation())
  window.addEventListener('hashchange', () => restoreLocation())
  restoreLocation(false)
}

module.exports = { renderIqExplorer }
