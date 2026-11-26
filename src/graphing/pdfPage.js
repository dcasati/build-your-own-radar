const d3 = require('d3')

const addPdfCoverTitle = (title) => {
  d3.select('main #pdf-cover-page .pdf-title').text(title)
}

const addRadarLinkInPdfView = () => {
  d3.select('#generated-radar-link').attr('href', window.location.href)
}

const addQuadrantNameInPdfView = (order, quadrantName) => {
  const quadrantTable = d3.select(`.quadrant-table.${order}`)
  if (!quadrantTable.select('.quadrant-table__name').empty()) return

  quadrantTable.insert('div', ':first-child').attr('class', 'quadrant-table__name').text(quadrantName)
}

module.exports = { addPdfCoverTitle, addQuadrantNameInPdfView, addRadarLinkInPdfView }
