import { LAYOUTS, LAYOUT_INFO, SURFACES, makeSlide, normalizeDeck, SCHEMA } from '../public/lib/model.mjs';
/** One slide per layout, filled to capacity with long but realistic copy. */
export function stressDeck(size = '16:9', surface = '') {
  const surfaces = Object.keys(SURFACES);
  return normalizeDeck({ schema: SCHEMA, title: 'Stress deck', theme: 'coast', size, slides: LAYOUTS.map((layout, i) => makeSlide({
    id: 'stress-' + layout, layout, surface: surface || surfaces[i % 4], background: (surface || surfaces[i % 4]) === 'photo' ? '/assets/campus.png' : '', overlay: .78, eyebrow: 'Regional programme review',
    title: 'Neighbourhood repair workshops keep useful equipment out of landfill', subtitle: 'Volunteers, colleges and councils share tools, space and training across the district.',
    sources: ['District programme evaluation, chapter four'], takeaway: layout === 'casestudy' ? '' : 'Shared space matters more than new equipment.',
    blocks: Array.from({ length: Math.min(LAYOUT_INFO[layout].max, layout === 'goals' ? 17 : 6) }, (_, k) => ({
      title: layout === 'goals' ? 'Community partnership' : layout === 'metrics' ? 'repairs completed by volunteers' : ['Training volunteers', 'Finding shared space', 'Lending equipment', 'Recording repairs', 'Reaching new streets', 'Sharing results'][k % 6],
      body: layout === 'comparison' ? 'Low cost to begin\nDepends on a few people\nHard to measure' : layout === 'chart' ? '' : 'Experienced repairers coach newcomers on common household faults.',
      ...(['timeline', 'roadmap', 'casestudy'].includes(layout) ? { label: ['Spring', 'Summer', 'Autumn', 'Winter', 'Year two', 'Year three'][k % 6] } : {}),
      ...(['metrics', 'chart'].includes(layout) ? { value: ['1,240', '86%', '3.5x', '18', '9', '7', '5'][k] } : {}) }))
  })) });
}
