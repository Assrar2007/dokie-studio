// Original starting points. They open without any AI model. Wording is guidance to overwrite, and
// every sample figure is labelled as an example so it cannot pass for a real one.
import { makeSlide, normalizeDeck, SCHEMA, uid } from './model.mjs';
const EXAMPLE = ['Example figures. Replace with your data.'];
const b = (title, body = '', more = {}) => ({ title, body, ...more });
const s = (layout, title, more = {}) => ({ layout, title, ...more });

export const STARTERS = [
  { id: 'proposal', name: 'Project proposal', use: 'Win agreement on a plan', theme: 'studio', slides: [
    s('hero', 'A clear plan people can say yes to', { subtitle: 'Name the change you propose and who it helps.', surface: 'paper', art: 'tiles' }),
    s('split', 'Start with the problem your audience already feels', { blocks: [b('What happens today', 'Describe one situation your audience will recognise. Keep it specific.'), b('Who it affects', 'Name the people and how often they meet the problem.'), b('What it costs', 'Time, money, trust or missed work. Use a sourced figure if you have one.'), b('Why now', 'Explain what changes if nothing is done this year.')] }),
    s('comparison', 'Three ways forward, one recommendation', { blocks: [b('Leave it as is', 'No new cost\nThe problem continues\nRisk grows quietly'), b('Fix one part', 'Quick to start\nHelps some people\nNeeds repeat work'), b('Recommended plan', 'Solves the root cause\nShared ownership\nResults you can check')], takeaway: 'Say which option you recommend and why, in one sentence.' }),
    s('flow', 'How the work gets done', { surface: 'ink', blocks: [b('Listen', 'Talk with the people who live with the problem.'), b('Shape', 'Agree the smallest useful version.'), b('Trial', 'Run it with one team and record what happens.'), b('Roll out', 'Extend what worked. Stop what did not.')] }),
    s('roadmap', 'From first conversation to everyday use', { blocks: [b('Agree the scope', 'One page, one owner, one measure.', { label: 'Month 1' }), b('Run the trial', 'One team, with weekly check-ins.', { label: 'Months 2–3' }), b('Decide together', 'Review the evidence with the sponsors.', { label: 'Month 4' }), b('Extend it', 'Train each team before it starts.', { label: 'Months 5–6' })] }),
    s('metrics', 'How we will know it worked', { sources: EXAMPLE, blocks: [b('of requests answered the same day', 'Set the target with the team that owns it.', { value: '80%' }), b('steps removed from the process', '', { value: '4' }), b('teams using it by month six', '', { value: '12' }), b('review meeting each month', '', { value: '1' })] }),
    s('closing', 'Approve the trial and we start on Monday', { surface: 'ink', art: 'strata', subtitle: 'Ask for one decision. Make it easy to give.', blocks: [b('Decide', 'Approve scope and owner today.'), b('Assign', 'Name the trial team this week.'), b('Review', 'Meet again when the trial ends.')] })
  ] },
  { id: 'research', name: 'Research talk', use: 'Explain a question, method and finding', theme: 'plum', slides: [
    s('hero', 'What we asked, what we found, what it means', { surface: 'ink', art: 'orbits', subtitle: 'Your name, institution and date' }),
    s('editorial', 'The question behind the study', { art: 'facets', blocks: [b('In one sentence', 'State the question so that someone outside your field could repeat it to a friend.'), b('What was known', 'Summarise earlier work and cite it.'), b('What was missing', 'Name the gap this study addresses.')] }),
    s('timeline', 'How the study unfolded', { blocks: [b('Design', 'Protocol and ethics review.', { label: 'Spring' }), b('Recruitment', 'Who took part and how they were found.', { label: 'Summer' }), b('Collection', 'What was measured, and when.', { label: 'Autumn' }), b('Analysis', 'Methods chosen before seeing results.', { label: 'Winter' }), b('Review', 'Independent checks and corrections.', { label: 'Next spring' })] }),
    s('chart', 'Lead with the finding, then show the bars', { sources: EXAMPLE, blocks: [b('Group A', '', { value: '64%' }), b('Group B', '', { value: '51%' }), b('Group C', '', { value: '38%' }), b('Comparison group', '', { value: '29%' })], takeaway: 'Say what the difference means, and what it does not prove.' }),
    s('network', 'One result touches several fields', { blocks: [b('Your central finding'), b('Theory', 'Which idea does it support or challenge?'), b('Practice', 'Who could act differently tomorrow?'), b('Policy', 'Which rule or guideline might it inform?'), b('Next studies', 'What should be tested next?')] }),
    s('cards', 'Read the result with these limits in mind', { blocks: [b('Sample', 'Who is not represented here.'), b('Measures', 'What the instrument cannot see.'), b('Cause', 'Which other explanations remain open.')] }),
    s('closing', 'The evidence is stronger. The question is sharper.', { surface: 'ink', art: 'orbits', subtitle: 'Link to the paper, data and contact address' })
  ] },
  { id: 'case', name: 'Case study', use: 'Show how real work changed something', theme: 'coast', slides: [
    s('hero', 'How one team changed the way it works', { surface: 'paper', art: 'columns', subtitle: 'Organisation, place and period' }),
    s('casestudy', 'The story in three moves', { subtitle: 'Keep each step to something you can evidence.', blocks: [b('Where they started', 'Describe the situation before the change, using their own words where you can.', { label: 'Context' }), b('What they did', 'Name the decision that mattered most and who made it.', { label: 'Action' }), b('What changed', 'Report the outcome, the date it was measured and the source.', { label: 'Result' })] }),
    s('feature', 'Show the place, the people or the product', { art: 'strata', subtitle: 'Swap this artwork for your own photograph in Design.', blocks: [b('What to look at', 'Point to the detail that carries the story.'), b('Why it matters', 'Connect the detail to the result.')] }),
    s('metrics', 'Results worth remembering', { surface: 'ink', sources: EXAMPLE, blocks: [b('faster from request to answer', '', { value: '2.5x' }), b('of staff trained', '', { value: '90%' }), b('sites using the method', '', { value: '7' })] }),
    s('quote', 'In their words', { blocks: [b('Speaker name, role', 'Replace this with a real quotation, approved by the person who said it.')], art: 'orbits' }),
    s('cards', 'What other teams can borrow', { blocks: [b('Start small', 'One site, one routine.'), b('Share early', 'Show unfinished work to the people affected.'), b('Keep score', 'Agree the measure before the first change.'), b('Hand over', 'Leave a named owner behind.')] }),
    s('closing', 'Which part would work for you?', { surface: 'ink', art: 'columns', subtitle: 'Invite one question to start the discussion.' })
  ] },
  { id: 'lesson', name: 'Lesson or workshop', use: 'Teach a topic and check understanding', theme: 'orchard', slides: [
    s('hero', 'Teach one idea well', { surface: 'ink', art: 'facets', subtitle: 'Course, session number and date' }),
    s('goals', 'What this session covers', { blocks: ['Key terms', 'A worked example', 'Common mistakes', 'Pair practice', 'Short quiz', 'Where to read more'].map(x => b(x)) }),
    s('editorial', 'Begin with something they have seen', { art: 'tiles', blocks: [b('', 'Open with an everyday example before you introduce the formal term.'), b('The term', 'Define it in one plain sentence.'), b('The link', 'Show how the example fits the definition.')] }),
    s('flow', 'Work through it together', { blocks: [b('Read', 'Underline what is given.'), b('Choose', 'Pick a method and say why.'), b('Solve', 'Show every step.'), b('Check', 'Test the answer against the question.')] }),
    s('quiz', 'Check your understanding', { blocks: [b('Write a question with one clear answer', 'A  First option     B  Second option     C  Third option', { answer: 'Explain the correct option here.' }), b('Ask learners to apply the idea', 'A  First option     B  Second option     C  Third option', { answer: 'Explain the correct option here.' }), b('Ask about a common mistake', 'A  First option     B  Second option     C  Third option', { answer: 'Explain the correct option here.' })] }),
    s('closing', 'Explain it to someone else this week', { surface: 'accent', art: 'tiles', blocks: [b('Practise', 'Set one short exercise.'), b('Read', 'Give one source, with page numbers.')] })
  ] },
  { id: 'launch', name: 'Product story', use: 'Introduce something new', theme: 'graphite', slides: [
    s('hero', 'Say what it does in seven words', { surface: 'ink', art: 'columns', subtitle: 'Then say who it is for.' }),
    s('split', 'The job people are trying to do', { blocks: [b('One person, one task', 'Describe the moment your product becomes useful.'), b('What gets in the way', 'The step they repeat, wait for or avoid.'), b('What they try instead', 'The workaround you are competing with.')] }),
    s('feature', 'Show it working', { art: 'tiles', blocks: [b('The key moment', 'Replace the artwork with a screenshot of the step that matters.')] }),
    s('network', 'Where it fits', { surface: 'ink', blocks: [b('Your product'), b('People', 'Who uses it each day.'), b('Tools', 'What it connects with.'), b('Data', 'What it reads, stores and never keeps.'), b('Support', 'Who helps when it breaks.')] }),
    s('comparison', 'Before and after', { blocks: [b('Before', 'Several tools for one task\nWork copied by hand\nMistakes found late'), b('After', 'One place to finish it\nInformation entered once\nProblems shown early')] }),
    s('roadmap', 'What comes next', { blocks: [b('First release', 'The one job, done well.', { label: 'Now' }), b('Connections', 'The tools people asked for first.', { label: 'Next' }), b('Teams', 'Sharing, roles and review.', { label: 'Later' })] }),
    s('closing', 'Try it with one real task', { surface: 'accent', art: 'columns', subtitle: 'Tell people exactly where to start.' })
  ] }
];
export function starterDeck(id, overrides = {}) {
  const st = STARTERS.find(x => x.id === id); if (!st) throw new Error('Starting point not found.');
  // Stable per-slide seeds keep gallery previews identical to the deck that opens.
  return normalizeDeck({ schema: SCHEMA, id: uid(), title: st.name, theme: st.theme, slides: st.slides.map((x, i) => makeSlide({ ...x, id: `${st.id}-${i + 1}` })), ...overrides });
}
