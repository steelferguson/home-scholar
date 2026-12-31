// The parent view of a lesson: what it covers, every question with its right
// answer, and what to look for. Pure: lessonKey(content) turns a lesson's JSON
// into plain blocks the page draws, one extractor per lesson type.
//
//   { type, kind, minutes, about, blocks: [block] }
//   block  { type: 'text',    heading, text: [paragraph], numbered? }
//          { type: 'list',    heading, items: [string], ordered? }
//          { type: 'defs',    heading, items: [{ term, text }] }
//          { type: 'qa',      heading, note?, items: [{ q, context?, choices?, a, proof?, why?, paper? }] }
//          { type: 'outline', heading, items: [{ kind, title, text?, context?, choices?, a?, why?, hint? }] }
//
// tests/lesson-key.test.js runs it over every kid lesson under public/content.
// An unknown type, step or question gives a plain line, never an error, so
// newer content on an older app still opens.
import { sentenceMap, sentenceText, evidenceAnswers, evidenceRefs, passageWordCount, recallQuestions } from './reading.js'
import { fixedSentence, fillBlank, promptFor as grammarPrompt } from './grammar.js'
import { buildSkillSet } from './mathgen/session.js'
import { lessonEntries, questionCount } from './mathgen/lesson.js'
import { skillLabel, answerLabel } from './mathgen/index.js'
import { fmt } from './mathgen/item.js'
import { buildPracticeSet, playableSubtests, kidSubtest, kidExplain, questionCount as cogQuestions } from './cogPractice.js'
import { buildSet, buildFamilySet, factsFor, toQuestion, questionParts, strategyHint, SET_SIZE } from './mathFacts.js'
import { makeRng, hashString } from './cog/rng.js'
import { pictureWords } from './printables/math.js'
import { checkpointParts, estimateMinutes } from './checkpoint.js'
import { phraseFor } from './checkpointPhrases.js'
import { glyphs } from './handwriting/glyphs.js'
import { practiceSet } from './handwriting/course.js'
import { fingerFor, FINGERS, DEFAULT_GOAL } from './typing.js'
import { plannerFor, checklistFor, examplesFor, draftFor, revisesOwn, GENRE_LABELS } from './writing.js'
import { DIAGRAMS } from '../components/visual/widgets/kids/science/diagrams.js'
import { ACTIONS, OBJECTS, actionsFor } from '../components/visual/widgets/kids/science/changeMatter.js'
import { sortSetup } from '../components/visual/widgets/kids/social/goodsServices.js'
import { resolve as whoPairs } from '../components/visual/widgets/kids/social/whoDoesIt.js'
import { KIND_LABELS, kindLabel, typicalMinutes } from './lessonKinds.js'
import { getMap, nameOfHit } from '../components/visual/widgets/kids/social/mapExplorer.js'
import { cardInfo } from '../components/visual/widgets/kids/social/symbols.js'
import { VIEWS } from '../components/visual/widgets/kids/social/geo.js'

export { KIND_LABELS, kindLabel, typicalMinutes }

const list = v => (Array.isArray(v) ? v : [])
const str = v => (v == null ? '' : String(v))
// Lesson markdown as plain text: no #, **, *, > marks. Keeps line breaks.
export const plain = md => str(md).replace(/^#{1,6}\s+/gm, '').replace(/^>\s?/gm, '').replace(/\*\*(.+?)\*\*/gs, '$1').replace(/(^|[^\w*])\*(\S(?:.*?\S)?)\*(?!\w)/gs, '$1$2').trim()
const paragraphs = text => plain(text).split(/\n{2,}/).map(p => p.trim()).filter(Boolean)
const join = (items, last = 'and') => (items.length > 1 ? `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}` : items[0] || '')
const face = card => (card && typeof card === 'object' ? [card.emoji, card.label ?? card.es ?? card.text].filter(Boolean).join(' ') : str(card))
// "Need: food, water. Want: candy."
const binned = (bins, items, name = i => i.label ?? i.word) => bins.map(bin => {
  const id = bin?.id ?? bin
  return `${bin?.label ?? bin}: ${items.filter(i => i.bin === id).map(name).join(', ')}`
}).join('. ')
const block = (type, heading, body) => ({ type, heading, ...body })

// ---------- Reading passages ----------
const IN_TEXT = { yes: 'Yes, the text says this.', no: 'No, the text says something different.', not_said: 'It does not say.' }
function proofFor(content, q) {
  if (q.type === 'in_text' && q.answer === 'not_said') return `The text never says it. The closest part is ${place(content, evidenceRefs(q)[0])}.`
  const refs = q.type === 'find_evidence' ? evidenceAnswers(q) : evidenceRefs(q).slice(0, 1) // the best one
  const lines = refs.map(ref => sentenceText(content.passage, ref) || list(content.passage).find(p => p.id === ref)?.text).filter(Boolean)
  return lines.length ? lines.join(' ... or ') : null
}
function place(content, ref) {
  const n = list(content.passage).findIndex(p => p.id === str(ref).split('.')[0])
  return n < 0 ? 'the whole text' : `paragraph ${n + 1}`
}
function readingItem(content, q) {
  const base = { q: plain(q.prompt || q.statement || ''), choices: q.choices }
  if (q.type === 'find_evidence') return { ...base, a: `This sentence in ${join([...new Set(evidenceAnswers(q).map(id => place(content, id)))], 'or')}:`, proof: proofFor(content, q) }
  if (q.type === 'in_text') return { ...base, q: `Is this in the text? "${plain(q.statement)}"`, a: IN_TEXT[q.answer] || str(q.answer), proof: proofFor(content, q) }
  if (q.type === 'sequence') return { ...base, a: list(q.items).map((item, i) => `${i + 1}. ${item}`).join('\n') }
  if (q.type === 'short_response') return { ...base, a: 'In your child’s own words. Look for a full sentence that answers the question and gives a reason from the text. It lands in your review queue.' }
  if (q.choices) return { ...base, a: str(q.choices[q.answer]), proof: proofFor(content, q) }
  return { ...base, a: str(q.answer ?? 'See the lesson.') }
}
function readingKey(content) {
  const words = content.word_count || passageWordCount(content.passage)
  const glossary = Object.entries(content.glossary || {})
  const recall = recallQuestions(content)
  return {
    minutes: Math.max(5, Math.round(words / 60 + (list(content.questions).length + recall.length) * 0.8)),
    about: `${words} words${content.genre ? `, ${str(content.genre).replace(/_/g, ' ')}` : ''}. Read alone, then ${list(content.questions).length} questions with the text to look back at.`,
    blocks: [
      recall.length && block('text', 'The story so far', { text: list(content.recap.text) }),
      recall.length && block('qa', 'Before you read (from memory)', { items: recall.map(q => ({ ...readingItem(content, q), proof: 'From an earlier chapter. It is in “The story so far” too.' })) }),
      block('text', 'The passage', { text: sentenceMap(content.passage).map(p => p.sentences.map(s => s.text + (s.breakAfter ? '\n' : ' ')).join('').trim()), numbered: true }),
      glossary.length && block('defs', 'Words with a tap-to-see meaning', { items: glossary.map(([term, text]) => ({ term, text })) }),
      block('qa', 'Questions and answers', { items: list(content.questions).map(q => readingItem(content, q)) }),
    ],
  }
}

// ---------- Quiz rounds ----------
function quizItem(q) {
  const labels = list(q.choices).map(face)
  const why = q.why
  switch (q.type) {
    case 'choose-word': return { q: `${q.prompt ? `${plain(q.prompt)} ` : ''}${q.sentence}`, choices: labels, a: fillBlank(q, q.answer), why }
    case 'fix-sentence': return { q: `${grammarPrompt(q)} "${q.sentence}"`, a: fixedSentence(q), why: why || list(q.fixes).map(f => f.why).filter(Boolean).join(' ') || undefined }
    case 'sort-words': return { q: grammarPrompt(q), a: binned(list(q.bins), list(q.items)), why }
    case 'sentence-or-not': return { q: `Is this a complete sentence? "${q.text}"`, a: q.answer ? 'Yes, a complete sentence.' : 'No, not a complete sentence.', why }
    case 'true-or-not': return { q: `True or not? ${plain(q.text)}`, a: q.answer ? 'True.' : 'Not true.', why }
    case 'pick-one': return { q: plain(q.prompt), choices: labels, a: labels[q.answer], why }
    case 'put-in-order': return { q: plain(q.prompt) || 'Put them in order.', a: list(q.items).map((c, i) => `${i + 1}. ${face(c)}`).join('\n'), why }
    case 'match-up': return { q: plain(q.prompt) || 'Match them up.', a: list(q.pairs).map(p => `${face(p.left)} = ${face(p.right)}`).join('\n'), why }
    case 'match-pairs': return { q: 'Match each word to its picture.', a: list(q.pairs).map(p => `${p.es} = ${[p.emoji, p.en].filter(Boolean).join(' ')}`).join('\n') }
    case 'word-order': return { q: `Put the words in order. ${plain(q.prompt_en)}`.trim(), a: list(q.words).join(' ') }
    case 'sight-word': return { q: 'Hear a word, then tap it.', choices: labels, a: q.word }
    case 'tap-picture': return { q: `Hear and see "${q.prompt_es}"${q.prompt_en ? ` (${q.prompt_en})` : ''}, then tap the picture.`, choices: labels, a: labels[q.answer] }
    case 'listen-choose': return { q: `Hear "${q.prompt_es}", then tap the picture.`, choices: labels, a: labels[q.answer] }
    default: return { q: plain(q.prompt || q.text || q.sentence || q.question || 'Question'), choices: labels.length ? labels : undefined, a: labels[q.answer] ?? str(q.answer ?? 'See the lesson.'), why }
  }
}
function quizKey(content) {
  const questions = list(content.questions)
  return {
    minutes: Math.max(3, Math.round(questions.length * 0.5)),
    about: `${questions.length} questions. A missed one shows the right answer before moving on.`,
    blocks: [block('qa', 'Questions and answers', { items: questions.map(quizItem) })],
  }
}

// ---------- Word work ----------
const ACTIVITY_NAMES = { spell: 'Spell it', build: 'Build it', sort: 'Sort it', word_parts: 'Word parts', match: 'Match it', abc_order: 'ABC order', context: 'What does it mean?' }
const RELATIONS = { synonym: 'same meaning', antonym: 'opposites', contraction: 'the short form', compound: 'one word from two', meaning: 'what it means' }
function wordBlock(a) {
  const heading = ACTIVITY_NAMES[a.kind] || 'Activity'
  const note = a.prompt ? plain(a.prompt) : undefined
  switch (a.kind) {
    case 'sort': return block('qa', heading, { note, items: list(a.bins).map(bin => ({ q: [bin.label, bin.hint && `(${bin.hint})`].filter(Boolean).join(' '), a: list(a.items).filter(i => i.bin === bin.id).map(i => i.word).join(', ') })) })
    case 'build': return block('qa', heading, { note, items: list(a.words).map(w => ({ q: w.clue || 'Build the word.', a: `${w.word} (${list(w.tiles).join(' + ')})` })) })
    case 'spell': return block('defs', heading, { note: [note, a.count && a.count < list(a.words).length ? `Each time asks ${a.count} of these, the ones missed most first.` : null].filter(Boolean).join(' ') || undefined, items: list(a.words).map(w => ({ term: w.word, text: w.sentence || '' })) })
    case 'word_parts': return block('qa', heading, { note, items: list(a.items).map(i => ({ q: `${i.base} with ${i.part}`, choices: i.result_choices, a: `${i.result}: ${list(i.meaning_choices)[i.meaning_answer] ?? ''}`.replace(/: $/, '') })) })
    case 'match': return block('qa', `${heading}: ${RELATIONS[a.relation] || 'pairs'}`, { note, items: list(a.pairs).map(p => ({ q: str(p?.[0]), a: str(p?.[1]) })) })
    case 'abc_order': return block('qa', heading, { note, items: list(a.sets).map(s => ({ q: list(s.words).join(', '), a: list(s.answer).join(', ') })) })
    case 'context': return block('qa', heading, { note, items: list(a.items).map(i => ({ q: `${i.sentence} What does "${i.word}" mean?`, choices: i.choices, a: str(list(i.choices)[i.answer]) })) })
    default: return block('text', heading, { text: [note || 'A new kind of activity. Open the lesson to see it.'] })
  }
}
function wordKey(content) {
  const activities = list(content.activities)
  const words = [...new Set(activities.filter(a => a.kind === 'spell').flatMap(a => list(a.words).map(w => w.word)))]
  return {
    minutes: Math.max(5, Math.round(activities.reduce((n, a) => n + (a.count || list(a.words || a.items || a.pairs || a.sets).length) * (a.kind === 'spell' ? 0.5 : 0.25), 0))),
    about: `${content.pattern ? `Pattern: ${content.pattern}. ` : ''}${content.part === 'check' ? 'The second lesson on the pattern: a spelling check.' : 'The first lesson on the pattern: learn it, then spell it.'}`,
    blocks: [words.length && block('list', 'Word list', { items: words, inline: true }), ...activities.map(wordBlock)],
  }
}

// ---------- Writing ----------
const LOOK_FOR = {
  sentences: ['Each sentence tells who and what happened.', 'It starts with a capital and ends with a . ! or ?', 'At least one sentence tells where, when, why or how.'],
  story: ['A beginning, a middle and an end, in order.', 'You can tell who is in it and what went wrong or changed.', 'One or two details that help you picture it.'],
  informational: ['It stays on one topic.', 'At least two or three true facts, not just opinions.', 'A sentence that starts it and one that wraps it up.'],
  letter: ['A greeting and a closing, each with a comma.', 'It talks to the person it is written to.', 'A real reason for writing.'],
  opinion: ['It says clearly what the writer thinks.', 'At least one reason that starts with because (two is better).', 'It ends by saying the opinion again another way.'],
  'how-to': ['The steps are in an order that would work.', 'Words like first, next, then and last.', 'Nothing important is left out: could you follow it?'],
  poem: ['Short lines on purpose.', 'Words that sound good together: a rhyme, a rhythm or a repeated word.', 'A picture you can see, hear or feel.'],
  'thank-you note': ['It says what the thank you is for.', 'It tells why it mattered.', 'A greeting and a closing.'],
  revise: ['The new version really is different: count the changes.', 'Mistakes in capitals and end marks are fixed.', 'Added details make it clearer, not just longer.'],
}
function writingKey(content) {
  const draft = draftFor(content)
  const examples = examplesFor(content)
  return {
    minutes: 20,
    about: `${GENRE_LABELS[content.genre] || 'Writing'}. ${content.goal || ''} Typed or on paper; it lands in your review queue.`.replace(/\s+/g, ' '),
    blocks: [
      block('text', 'The prompt', { text: [plain(content.prompt), content.starter && `Story starter: ${content.starter}`, revisesOwn(content) && 'Your child picks one of their own earlier pieces and makes it better.'].filter(Boolean) }),
      draft && block('text', 'The draft to make better', { text: [draft] }),
      examples.length > 0 && block('qa', 'Examples in the lesson', { items: examples.map(e => ({ q: e.before, a: e.after })) }),
      block('defs', 'The planner', { items: plannerFor(content).map(p => ({ term: p.label, text: p.hint || '' })) }),
      block('list', 'The checklist', { items: checklistFor(content) }),
      block('list', 'What to look for when you rate it', { items: LOOK_FOR[content.genre] || LOOK_FOR.sentences }),
      block('defs', 'How to rate', { items: [
        { term: '🟢 Got it', text: 'All or nearly all of the list above is there, mostly without help.' },
        { term: '🟡 Getting there', text: 'Some of it is there, or it needed a lot of help.' },
        { term: '🔴 Needs help', text: 'It is not there yet. Do the next one together, out loud first.' },
      ] }),
    ],
  }
}

// ---------- Kid idea lessons ----------
const yesNo = v => (v ? 'yes' : 'no')
// The place a map task is after: "the playground", "Main Street or Oak Street".
// '' when the task names it itself (the title, the compass, the legend).
function mapTarget(map, target) {
  if (['title', 'compass', 'legend'].includes(target)) return ''
  if (/^(compass|legend):/.test(target)) return `(${nameOfHit(map, target)})`
  const kind = target.startsWith('kind:') ? target.slice(5) : null
  const names = getMap(map).places.filter(x => (kind ? x.kind === kind : x.id === target)).map(x => x.name)
  return names.length ? `(${join(names, 'or')})` : ''
}
// What a widget step wants, in words: the right answers where they are not
// already in the step's own text. null: the text and hint say it all.
function widgetAnswer(id, p, goal) {
  switch (id) {
    case 'sort-bins': return binned(list(p.bins), list(p.cards))
    case 'social-sort': return binned(list(p.bins), list(p.items))
    case 'goods-services': {
      if (p.mode === 'shop') return null
      const { bins, items } = sortSetup(p)
      return binned(bins, items)
    }
    case 'symbols': return list(p.cards).map(cardInfo).filter(Boolean).map(c => `${c.name}: ${c.meaning}`).join('\n')
    case 'who-does-it': return whoPairs(p).pairs.map(x => `${x.left.label} = ${x.right.label}`).join('\n')
    case 'change-matter': return actionsFor(p).map(a => {
      const r = OBJECTS[p.object]?.actions?.[a]
      return r && `${ACTIONS[a]?.label || a}: it becomes ${r.after}. Still the same stuff? ${yesNo(r.same)}.${list(p.ask).includes('back') && r.back !== undefined ? ` Can it go back? ${yesNo(r.back)}.` : ''} ${r.why}`
    }).filter(Boolean).join('\n')
    case 'label-diagram': return list(DIAGRAMS[p.diagram]?.spots).filter(x => !p.parts || p.parts.includes(x.id)).map(x => `${x.label}: ${x.info}`).join('\n')
    case 'proof-finder': return [
      ...list(p.questions).map(q => `${q.ask} ${q.answer} Proof: "${[].concat(q.proof).map(i => list(p.sentences)[i]).join('" or "')}"`),
      ...list(p.statements).map(s => `"${s.text}" ${s.inText ? `In the text: "${[].concat(s.proof ?? []).map(i => list(p.sentences)[i]).filter(Boolean).join('" or "')}"` : 'Not in the text.'}`),
    ].join('\n')
    case 'clue-and-know': return list(p.puzzles).map(z => `${z.ask} ${str(list(z.so?.choices)[z.so?.answer]).replace(/([^.!?])$/, '$1.')} Clue: "${[].concat(z.clue).map(i => list(p.sentences)[i]).join('" or "')}"${z.know ? ` What we know: ${list(z.know.choices)[z.know.answer]}` : ''}`).join('\n')
    case 'food-chain': return `${list(p.chain).map(face).join(' → ')}. Producer: ${list(p.chain).filter(c => c.role === 'producer').map(c => c.label).join(', ')}. Consumers: ${list(p.chain).filter(c => c.role === 'consumer').map(c => c.label).join(', ')}.`
    case 'life-cycle': return list(p.stages).map(s => s.label).join(' → ')
    case 'timeline': return list(p.events).map(e => [e.when, e.label].filter(Boolean).join(': ')).join(' → ')
    case 'map-explorer': return list(p.tasks).map(t => `${plain(t.prompt).replace(/ ?Tap it\.$/, '')} ${mapTarget(p.map, str(t.target))}`.trim()).join('\n')
    case 'world-map': {
      const view = VIEWS[p.view || 'world']
      const places = Object.fromEntries(Object.values(view || {}).filter(Array.isArray).flat().filter(x => x?.id && x.name).map(x => [x.id, x.name]))
      return `Places: ${list(p.targets || goal?.ids).map(x => places[x] || str(x).replace(/-/g, ' ')).join(', ')}`
    }
    case 'weather-chart': {
      const days = list(p.days)
      const top = days.reduce((a, b) => (b.temp > a.temp ? b : a), days[0] || {})
      if (p.mode === 'read') return `The warmest day is ${top.day}, ${top.temp} degrees.`
      return [...new Set(days.map(d => d.weather))].map(w => `${w}: ${days.filter(d => d.weather === w).length}`).join(', ')
    }
    case 'graph-builder': return [
      ...list(p.questions).map(q => `${q.question} ${list(q.choices)[q.answer]}`),
      goal?.values && list(p.categories).map((c, i) => `${c.label} ${goal.values[i]}`).join(', '),
    ].filter(Boolean).join('\n') || null
    case 'compare-numbers': return `${fmt(p.a)} ${p.a > p.b ? '>' : p.a < p.b ? '<' : '='} ${fmt(p.b)}`
    case 'number-bond': return Array.isArray(p.parts) && p.parts.every(Number.isFinite) ? `${p.parts.join(' and ')} make ${p.parts.reduce((a, b) => a + b, 0)}` : null
    case 'fact-family': {
      const [a, b] = list(p.numbers)
      return p.op === 'multiply' ? `${a} × ${b} = ${a * b}, ${b} × ${a} = ${a * b}, ${a * b} ÷ ${a} = ${b}, ${a * b} ÷ ${b} = ${a}` : [...new Set([`${a} + ${b} = ${a + b}`, `${b} + ${a} = ${a + b}`, `${a + b} - ${a} = ${b}`, `${a + b} - ${b} = ${a}`])].join(', ')
    }
    case 'fraction-cutter': return p.mode === 'equal' ? list(p.items).map((x, i) => `Shape ${i + 1}: ${x.sizes ? 'not equal' : `${x.parts} equal parts`}`).join('. ') : null
    default: {
      const asked = list(p.questions).filter(q => q?.question && q.choices).map(q => `${q.question} ${q.choices[q.answer]}`)
      if (asked.length) return asked.join('\n')
      if (goal?.type === 'time') return `${goal.hour}:${String(goal.minute).padStart(2, '0')}`
      return null
    }
  }
}
// The heading of a text step, and the rest of its words.
function stepTitle(md) {
  const parts = paragraphs(md)
  return { title: (parts[0] || '').split('\n')[0], text: [parts[0]?.split('\n').slice(1).join('\n'), ...parts.slice(1)].filter(Boolean).join('\n') }
}
function outlineStep(step) {
  if (step.type === 'quiz') return { kind: 'Question', title: plain(step.question), context: plain(step.md) || undefined, choices: step.choices, a: str(list(step.choices)[step.answer]), why: step.explain && plain(step.explain) }
  if (step.type === 'number') return { kind: 'Question', title: plain(step.question), a: fmt(step.answer), why: step.explain && plain(step.explain) }
  if (step.type === 'widget') {
    const answer = widgetAnswer(step.widget, step.props || {}, step.goal)
    const { title, text } = stepTitle(step.md || step.goal?.hint || 'A hands-on activity.')
    return { kind: step.goal ? 'Hands on' : 'Look', title, text: text || undefined, a: answer || undefined, hint: step.goal?.hint ? plain(step.goal.hint) : undefined }
  }
  const { title, text } = stepTitle(step.md || step.caption || step.title || 'A step to look at.')
  return { kind: 'Idea', title, text: [text, step.big].filter(Boolean).join('\n') || undefined }
}
function visualKey(content) {
  const steps = list(content.steps)
  const act = content.activity
  const asks = steps.filter(s => s.type === 'quiz' || s.type === 'number').length
  const ideas = steps.filter(s => s.type === 'text' && /^#/.test(str(s.md))).map(s => stepTitle(s.md).title)
  return {
    minutes: Math.max(4, Math.round(steps.length * 0.6)),
    about: `${steps.length} short steps${asks ? `, ${asks} of them questions` : ''}${act ? ', then an activity to do at home' : ''}.${ideas.length ? ` Starts with: ${ideas[0]}` : ''}`,
    blocks: [
      block('outline', 'Step by step', { items: steps.map(outlineStep) }),
      act && block('defs', `Try it at home: ${act.title}`, { items: [
        act.time && { term: 'Time', text: act.time }, { term: 'You need', text: list(act.materials).join(', ') },
        act.predict && { term: 'Ask first', text: act.predict }, act.talk && { term: 'Talk about it', text: act.talk }, act.safety && { term: 'Stay safe', text: act.safety },
      ].filter(Boolean) }),
      act && block('list', 'Steps', { items: list(act.steps), ordered: true }),
    ],
  }
}

// ---------- Generated practice ----------
export const SAMPLES = 3
const LEVEL_WORDS = { 1: 'easiest', 2: 'second grade', 3: 'harder', 4: 'challenge' }
// Skills the check-ups do not have a phrase for (checkpointPhrases.js).
const MORE_PHRASES = {
  'money.notation': 'writing amounts with the cent sign, the dollar sign and the decimal point', 'add2.multi': 'adding three or four two-digit numbers',
  'meas.estimate': 'making a sensible guess at a length', 'meas.area': 'finding area by counting squares', 'geo.solids': 'naming solids and counting faces, edges and vertices',
  'geo.compose': 'putting shapes together and taking them apart', 'frac.compare': 'more equal parts means each part is smaller',
  'fin.earn': 'money comes from work', 'fin.save_spend': 'saving, spending and working out what is left', 'fin.bank': 'deposits add, withdrawals take away',
  'fin.borrow': 'borrowing, lending and paying back', 'fin.producers': 'who makes things and who buys them',
}
const op = s => (s === '-' ? '−' : s)
// A generated problem's picture in words. '' when the prompt says it all.
function shown(d) {
  if (!d) return ''
  switch (d.kind) {
    case 'vertical': return d.rows.map(r => fmt(r)).join(` ${op(d.op)} `)
    case 'equation': return d.parts.map(p => (p === null ? '□' : typeof p === 'number' ? fmt(p) : op(p))).join(' ')
    case 'sequence': return d.terms.map(t => (t === null ? '___' : fmt(t))).join(', ')
    case 'compare': return `${d.left.text} ○ ${d.right.text}`
    case 'text': return d.text
    case 'scene': return `${d.emoji ? `${d.emoji} ` : ''}${d.text}`
    case 'story': case 'groups': case 'order': return ''
    case 'clock': return `A clock with the short hand near ${d.hour} and the long hand on minute ${d.minute}`
    case 'coins': return `Coins: ${d.coins.map(c => `${c}¢`).join(', ')}`
    case 'base_ten': return `Blocks: ${[[d.hundreds, 'hundred'], [d.tens, 'ten'], [d.ones, 'one']].filter(([n]) => n).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(', ')}`
    case 'number_line': return `A number line from ${fmt(d.start)} to ${fmt(d.end)}, counting by ${d.step}${d.mark != null ? ', with an arrow' : ''}`
    case 'ruler': return `A ${d.unit === 'cm' ? 'centimeter' : 'inch'} ruler with ${d.objects.map(o => `a ${o.name} from ${o.start} to ${o.start + o.length}`).join(' and ')}`
    case 'bar_graph': case 'pictograph': return `${d.title}: ${d.categories.map(c => `${c.label} ${c.value}`).join(', ')}`
    case 'pairs': return `${d.count} dots in pairs`
    case 'fraction': return [`A ${d.shape === 'circle' ? 'circle' : 'bar'} with ${pictureWords(d)}`, d.also && `and one with ${pictureWords({ kind: 'fraction', ...d.also })}`].filter(Boolean).join(' ')
    case 'area': return `Rectangles: ${d.shapes.map(s => `${s.rows} rows of ${s.cols} squares`).join(', ')}`
    case 'compose': return `A shape made of ${list(d.pieces).length} pieces`
    case 'polygon': case 'solid': return `A picture: ${pictureWords(d)}`
    default: return 'A picture'
  }
}
const letter = i => String.fromCharCode(65 + i)
function mathItem(item) {
  const pics = list(item.choices).some(c => c.display)
  const names = list(item.choices).map((c, i) => c.text || pictureWords(c.display) || `picture ${letter(i)}`)
  const label = item.answerType === 'choice' ? names[item.answer] : answerLabel(item)
  return { q: item.prompt, context: shown(item.display) || undefined, choices: item.answerType === 'choice' || pics || item.answerType === 'order' ? names : undefined,
    a: item.unit ? `${label} ${item.unit}` : str(label), why: item.explanation }
}
function skillPracticeKey(content, { seed }) {
  const { ready } = lessonEntries(content)
  const count = questionCount(content)
  const levels = [...new Set(ready.map(e => e.level))].sort()
  // The first problems of a real set, one from each skill in a mixed one.
  const set = buildSkillSet({ ...content, questions: Math.max(SAMPLES, Math.min(count, ready.length)) }, seed)
  return {
    minutes: Math.max(2, Math.round(count * 0.45)),
    about: `${count} fresh problems each time, at level ${levels.join(' and ')} of 4 (${levels.map(l => LEVEL_WORDS[l]).join(' and ')}). A missed one shows how, and comes back once.`,
    blocks: [
      block('list', 'What it practices', { items: ready.map(e => `${skillLabel(e.skill)}: ${MORE_PHRASES[e.skill] || phraseFor(e.skill)}`) }),
      block('qa', 'Sample problems', { note: 'Made by the same problem maker the lesson uses. The lesson makes new ones each time.', items: set.slice(0, SAMPLES).map(mathItem) }),
    ],
  }
}

const OPERATIONS = { addition: 'Adding', subtraction: 'Taking away', mixed: 'Adding and taking away', multiplication: 'Times', division: 'Dividing', mixed_muldiv: 'Times and dividing' }
const STRATEGY_NAMES = {
  plus0and1: 'plus 0 and plus 1', doubles: 'doubles', near_doubles: 'near doubles (use a double, then one more)', make_ten: 'make ten first', plus9: 'plus 9 (add 10, take 1 away)',
  plus10: 'plus 10', fact_family: 'fact families',
}
function factsKey(content, { seed }) {
  const facts = factsFor(content)
  const rng = makeRng(hashString(`key:${seed}`)).next
  const size = content.questions || SET_SIZE
  const set = (content.strategy === 'fact_family' ? buildFamilySet(facts, {}, SAMPLES, rng) : buildSet(facts, {}, SAMPLES, rng)).map(f => toQuestion(f, content.form, rng))
  const biggest = Math.max(...facts.map(f => f.answer))
  return {
    minutes: Math.max(1, Math.round(size * 0.13)),
    about: `${size} typed answers. Missed facts come back at the end of the set, and more often on other days.`,
    blocks: [
      block('list', 'What it practices', { items: [
        `${OPERATIONS[content.operation] || 'Math facts'}${list(content.tables).length ? ` by ${join(content.tables.map(String))}` : ''}, answers up to ${biggest}`,
        content.strategy && `Strategy: ${STRATEGY_NAMES[content.strategy] || str(content.strategy).replace(/_/g, ' ')}`,
        content.form === 'missing' && 'Find the missing number, like 7 + □ = 12',
        `${facts.length} different facts in the pool`,
      ].filter(Boolean) }),
      block('qa', 'Sample problems', { note: 'Picked the same way the lesson picks them. The lesson makes new ones each time.', items: set.map(q => {
        const { parts, blank } = questionParts(q)
        return { q: parts.map((x, i) => (i === blank ? '□' : op(x))).join(' '), a: str(q.answer), why: strategyHint(q.fact || q, content.strategy) || undefined }
      }) }),
    ],
  }
}

const SHADE = { none: 'empty', half: 'half filled', full: 'filled' }
// Figures in words. A turn or a size is only named when the figures differ in it.
const figuresOf = item => [...list(item.prompt.cells), ...list(item.prompt.figures), ...item.choices.map(c => c.figure)].filter(Boolean)
function figureNamer(item) {
  const all = figuresOf(item)
  const varies = key => new Set(all.map(f => f[key])).size > 1
  const [turns, sizes, flips] = ['rotation', 'size', 'flipped'].map(varies)
  return f => (f ? `${f.count} ${SHADE[f.shading]} ${f.shape}${f.count === 1 ? '' : 's'}${turns ? `, turned ${f.rotation} degrees` : ''}${sizes ? `, ${f.size < 0.7 ? 'small' : f.size < 0.9 ? 'medium' : 'large'}` : ''}${flips && f.flipped ? ', flipped' : ''}` : '?')
}
function cogPrompt(p, figure) {
  switch (p?.kind) {
    case 'series': return `${p.terms.join(', ')}, ___`
    case 'analogy': return `${p.a1} is to ${p.b1} as ${p.a2} is to ___`
    case 'classification': return `${join(p.words)} go together. Which one belongs with them?`
    case 'sentence': return p.sentence
    case 'number_analogy': return p.pairs.map(([a, b]) => `${a} → ${b ?? '___'}`).join(', ')
    case 'equation': return [...list(p.givens), p.question].map(str).join(', ')
    case 'matrix': return `Top row: ${figure(p.cells[0])}, then ${figure(p.cells[1])}. Bottom row: ${figure(p.cells[2])}, then ___`
    case 'figure_group': return `These go together: ${p.figures.map(figure).join('; ')}. Which one belongs?`
    case 'fold': return `Paper folded ${p.folds.length === 1 ? 'once' : `${p.folds.length} times`}, then ${p.punches.length === 1 ? 'one hole' : `${p.punches.length} holes`} punched. Where are the holes when it opens?`
    default: return 'A picture puzzle'
  }
}
function cogChoice(c, i, figure) {
  if (c?.kind === 'text') return c.text
  if (c?.kind === 'figure') return figure(c.figure)
  if (c?.kind === 'holes') return `picture ${letter(i)}, with ${c.holes.length} ${c.holes.length === 1 ? 'hole' : 'holes'}`
  return `picture ${letter(i)}`
}
// Paper folding needs its picture: { grid, folds, punches, holes }.
const paperOf = item => (item.prompt.kind === 'fold' ? { grid: item.prompt.grid, folds: item.prompt.folds, punches: item.prompt.punches, holes: item.choices[item.answer].holes } : undefined)
function cogKey(content, { seed }) {
  const kinds = playableSubtests(content.subtests).map(kidSubtest)
  const count = cogQuestions(content)
  return {
    minutes: Math.max(3, Math.round(count * 0.7)),
    about: `${count} puzzles${content.level ? ` at level ${content.level}` : ', at the level the app has found for each kind'}. Enrichment: how to think, not a grade.`,
    blocks: [
      block('defs', 'What it practices', { items: kinds.map(k => ({ term: k.name, text: k.how })) }),
      block('qa', 'Sample puzzles', { note: `Made by the same puzzle maker the lesson uses${content.level ? '' : ', shown at level 1'}. The lesson makes new ones each time.`,
        items: buildPracticeSet({ ...content, questions: SAMPLES }, { seed }).map(item => {
          const figure = figureNamer(item)
          const choices = item.choices.map((c, i) => cogChoice(c, i, figure))
          return { q: cogPrompt(item.prompt, figure), choices, a: str(choices[item.answer]), why: kidExplain(item.explain) || undefined, paper: paperOf(item) }
        }) }),
    ],
  }
}

function handwritingKey(content) {
  const set = practiceSet(content)
  const items = [...new Set(set)].map(term => ({ term, text: glyphs[term].map(s => s.cue).join(' ') }))
  return {
    minutes: typicalMinutes('handwriting'),
    about: set ? 'Trace each shape in order. Lift after each stroke. Tap Show me to see the path.' : 'This tracing set is unavailable.',
    blocks: [
      block('defs', 'Stroke directions', { items }),
      block('text', 'Try on paper', { text: ['After tracing, ask your child to write one of these shapes from memory. Check where the pencil starts and which way it moves.'] }),
    ],
  }
}

const STAGE_NAMES = { home_row: 'Home row', top_row: 'Top row', bottom_row: 'Bottom row', words: 'Words', sentences: 'Sentences' }
function typingKey(content) {
  const keys = list(content.new_keys)
  const lines = list(content.lines)
  return {
    minutes: Math.max(3, Math.round(lines.join('').length / 25)),
    about: `${STAGE_NAMES[content.stage] || 'Typing'}. Goal: ${content.goal_accuracy ?? DEFAULT_GOAL} percent of keys right. Speed does not matter yet.`,
    blocks: [
      keys.length > 0 && block('defs', 'New keys', { items: keys.map(k => ({ term: k === ' ' ? 'space' : str(k).toUpperCase(), text: FINGERS[fingerFor(k)]?.name ? `the ${FINGERS[fingerFor(k)].name}` : 'with Shift from the other hand' })) }),
      block('list', 'Lines to type', { items: lines, ordered: true }),
      block('text', 'How to help', { text: ['Watch the hands, not the screen: pointer fingers on F and J, wrists up, eyes on the screen. Needs a real keyboard.'] }),
    ],
  }
}

// ---------- Check-ups ----------
function checkSection(s) {
  if (s.kind === 'facts') return `${s.questions} questions on ${phraseFor(s.skill)}: how many are right, and how quickly. Correct answers in about 4 seconds count as quick.`
  if (s.kind === 'skill_ladder') return `Finds the level for ${phraseFor(s.skill)}. Two right moves up a level, two wrong moves down, at most ${s.max_questions ?? 8} questions.`
  if (s.kind === 'reading_ladder') return `Up to ${s.max_passages ?? 3} passages, easier or harder depending on the last one. Passages ${join(list(s.rungs).map(r => String(r.lesson)), 'or')} of the Reading course. Finds where to start reading and how often the proof is found.`
  if (s.kind === 'survey') return `For you to read, never graded: ${list(s.questions).map(q => q.prompt).join(' ')}`
  return 'A new kind of part.'
}
function checkpointKey(content) {
  const sections = list(content.sections)
  const parts = checkpointParts(content)
  const byId = new Map(sections.map(s => [s.id, s]))
  return {
    minutes: Math.round(sections.reduce((n, s) => n + estimateMinutes(s), 0) / 5) * 5,
    about: `${sections.length} parts in ${parts.length} short sittings of about ${content.part_minutes || 10} minutes. Your child can stop after any sitting and is never told right or wrong. The results come to you under Check-up results.`,
    blocks: [
      ...parts.map((part, i) => block('defs', `Sitting ${i + 1}`, { items: part.sections.map(id => ({ term: byId.get(id).title, text: checkSection(byId.get(id)) })) })),
      block('text', 'How to help', { text: ['Sit nearby, but do not help with the answers: a miss is what puts the lessons in the right place. Problems are made fresh each time, so there is no fixed answer key.'] }),
    ],
  }
}

// ---------- One entry point ----------
const EXTRACT = {
  reading_passage: readingKey, quiz_game: quizKey, word_work: wordKey, writing_prompt: writingKey, visual: visualKey, skill_practice: skillPracticeKey,
  math_practice: factsKey, cog_practice: cogKey, typing_practice: typingKey, handwriting: handwritingKey, checkpoint: checkpointKey,
}
export function lessonKey(content, { seed = 1 } = {}) {
  const type = content?.type
  const make = EXTRACT[type]
  const key = make ? make(content, { seed }) : { minutes: typicalMinutes(type), about: '', blocks: [block('text', 'This lesson', { text: ['There is no parent view for this kind of lesson yet. Open it to see it.'] })] }
  return { type, kind: kindLabel(type), minutes: key.minutes, about: key.about.trim(), blocks: key.blocks.filter(Boolean) }
}
// Can the sample problems be made again with another seed?
export const hasSamples = type => ['skill_practice', 'math_practice', 'cog_practice'].includes(type)
