import { pickChoices } from '../item.js'

// data.graph: read a pictograph or bar graph (intervals of one, up to four categories).
// display.ask says what is asked: { type: 'count' | 'most' | 'least' | 'more' | 'fewer' | 'total', a?, b? }
// Level ladder:
//   from 1: pictograph, 3 categories up to 8: how many of one?
//   from 2: bar graph or pictograph, 3 or 4 categories up to 10: how many, which is most or least?
//   from 3: how many more or fewer than another?
//   from 4: up to 12, how many in all for two or three categories
// `pre` and `post` turn category labels into a question phrase:
// votes: "votes for Apples and Pears"; things: "Dogs"; days: "Sunny days".
const VOTES = { pre: 'votes for ', post: '' }
const THINGS = { pre: '', post: '' }
const TOPICS = [
  { title: 'Favorite fruit', say: VOTES, items: [['Apples', '🍎'], ['Bananas', '🍌'], ['Grapes', '🍇'], ['Pears', '🍐']] },
  { title: 'Pets on our street', say: THINGS, items: [['Dogs', '🐶'], ['Cats', '🐱'], ['Fish', '🐟'], ['Birds', '🐦']] },
  { title: 'Bugs we found', say: THINGS, items: [['Ants', '🐜'], ['Bees', '🐝'], ['Beetles', '🪲'], ['Snails', '🐌']] },
  { title: 'Weather this month', say: { pre: '', post: ' days' }, items: [['Sunny', '☀️'], ['Cloudy', '☁️'], ['Rainy', '🌧️'], ['Windy', '🌬️']] },
  { title: 'How we get to the park', say: VOTES, items: [['Walk', '🚶'], ['Bike', '🚲'], ['Car', '🚗'], ['Bus', '🚌']] },
  { title: 'Favorite sport', say: VOTES, items: [['Soccer', '⚽'], ['Baseball', '⚾'], ['Swim', '🏊'], ['Tennis', '🎾']] },
  { title: 'Trees in the park', say: { pre: '', post: ' trees' }, items: [['Oak', '🌳'], ['Pine', '🌲'], ['Palm', '🌴'], ['Pecan', '🥜']] },
]

export function generateDataGraph({ level, rng }) {
  const topic = rng.pick(TOPICS)
  const n = level === 1 ? 3 : rng.int(3, 4)
  const top = [8, 10, 10, 12][level - 1]
  const cats = rng.sample(topic.items, n).map(([label, emoji]) => ({ label, emoji, value: rng.int(1, top) }))
  const values = cats.map((c) => c.value)
  if (new Set(values).size < values.length - (level >= 3 ? 1 : 0)) return null // mostly different heights
  const kind = level === 1 ? 'pictograph' : rng.pick(['pictograph', 'bar_graph'])
  const asks = level === 1 ? ['count'] : level === 2 ? ['count', 'most', 'least'] : level === 3 ? ['more', 'fewer', 'count'] : ['total', 'more', 'fewer', 'total']
  const askType = rng.pick(asks)
  const [A, B, C] = rng.sample(cats, 3)
  const display = { kind, title: topic.title, categories: cats, max: top }
  const phrase = (labels) => `${topic.say.pre}${labels.length === 1 ? labels[0] : labels.length === 2 ? labels.join(' and ') : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`}${topic.say.post}`
  switch (askType) {
    case 'count':
      return {
        prompt: `How many ${phrase([A.label])}?`, say: `Look at the graph. How many ${phrase([A.label])}?`,
        display: { ...display, ask: { type: 'count', a: A.label } },
        answerType: 'number', answer: A.value,
        explanation: kind === 'pictograph' ? `Count the pictures next to ${A.label}: ${A.value}.` : `The ${A.label} bar ends at ${A.value}.`,
      }
    case 'most':
    case 'least': {
      const best = askType === 'most' ? Math.max(...values) : Math.min(...values)
      const winners = cats.filter((c) => c.value === best)
      if (winners.length !== 1) return null
      const picked = pickChoices(rng, { text: winners[0].label }, cats.filter((c) => c !== winners[0]).map((c) => ({ text: c.label })), cats.length)
      if (!picked) return null
      return {
        prompt: `Which has the ${askType}?`, say: `Look at the graph. Which has the ${askType}?`,
        display: { ...display, ask: { type: askType } },
        answerType: 'choice', ...picked,
        explanation: `${winners[0].label} shows ${best}. That is the ${askType === 'most' ? 'biggest' : 'smallest'} number on the graph.`,
      }
    }
    case 'more':
    case 'fewer': {
      const [hi, lo] = A.value >= B.value ? [A, B] : [B, A]
      if (hi.value === lo.value) return null
      const [first, second] = askType === 'more' ? [hi, lo] : [lo, hi]
      return {
        prompt: `How many ${askType} ${phrase([first.label])} than ${phrase([second.label])}?`,
        say: `Look at the graph. How many ${askType} ${phrase([first.label])} than ${phrase([second.label])}?`,
        display: { ...display, ask: { type: askType, a: first.label, b: second.label } },
        answerType: 'number', answer: hi.value - lo.value,
        explanation: `${hi.label}: ${hi.value}. ${lo.label}: ${lo.value}. ${hi.value} - ${lo.value} = ${hi.value - lo.value}.`,
      }
    }
    case 'total': {
      const parts = n >= 3 && rng.next() < 0.4 ? [A, B, C] : [A, B]
      const sum = parts.reduce((s, c) => s + c.value, 0)
      const names = parts.map((c) => c.label)
      const list = phrase(names)
      return {
        prompt: `How many ${list} in all?`, say: `Look at the graph. How many ${list} in all?`,
        display: { ...display, ask: { type: 'total', labels: names } },
        answerType: 'number', answer: sum,
        explanation: `${parts.map((c) => c.value).join(' + ')} = ${sum}.`,
      }
    }
  }
  return null
}
