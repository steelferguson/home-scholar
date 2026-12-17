// Names and things for word problems. Names are varied and short; the
// stories never use he or she, so any name works in any slot.
export const NAMES = [
  'Ava', 'Ben', 'Mia', 'Leo', 'Zoe', 'Sam', 'Nora', 'Eli', 'Maya', 'Omar',
  'Lily', 'Jack', 'Rosa', 'Kai', 'Priya', 'Diego', 'Hana', 'Theo', 'Grace',
  'Malik', 'June', 'Arlo', 'Ines', 'Felix', 'Tess', 'Ravi', 'Lucy', 'Nico',
]

// Countable things a second grader would collect or share. `get`/`lose` are
// verb phrases that read right for this object; `place` is where a group sits
// and `at` is the word before it (in a bag, on a plate).
export const THINGS = [
  { one: 'sticker', many: 'stickers', emoji: '⭐', get: 'gets', lose: 'gives away', place: 'page', places: 'pages', at: 'on' },
  { one: 'marble', many: 'marbles', emoji: '🔵', get: 'finds', lose: 'loses', place: 'bag', places: 'bags', at: 'in' },
  { one: 'shell', many: 'shells', emoji: '🐚', get: 'finds', lose: 'gives away', place: 'bucket', places: 'buckets', at: 'in' },
  { one: 'crayon', many: 'crayons', emoji: '🖍️', get: 'gets', lose: 'gives away', place: 'box', places: 'boxes', at: 'in' },
  { one: 'apple', many: 'apples', emoji: '🍎', get: 'picks', lose: 'eats', place: 'basket', places: 'baskets', at: 'in' },
  { one: 'cookie', many: 'cookies', emoji: '🍪', get: 'bakes', lose: 'shares', place: 'plate', places: 'plates', at: 'on' },
  { one: 'toy car', many: 'toy cars', emoji: '🚗', get: 'gets', lose: 'gives away', place: 'shelf', places: 'shelves', at: 'on' },
  { one: 'book', many: 'books', emoji: '📘', get: 'gets', lose: 'returns', place: 'shelf', places: 'shelves', at: 'on' },
  { one: 'rock', many: 'rocks', emoji: '🪨', get: 'finds', lose: 'gives away', place: 'jar', places: 'jars', at: 'in' },
  { one: 'block', many: 'blocks', emoji: '🧱', get: 'gets', lose: 'puts away', place: 'tower', places: 'towers', at: 'on' },
  { one: 'acorn', many: 'acorns', emoji: '🌰', get: 'finds', lose: 'drops', place: 'pile', places: 'piles', at: 'on' },
  { one: 'balloon', many: 'balloons', emoji: '🎈', get: 'gets', lose: 'pops', place: 'bunch', places: 'bunches', at: 'in' },
  { one: 'pencil', many: 'pencils', emoji: '✏️', get: 'gets', lose: 'gives away', place: 'cup', places: 'cups', at: 'in' },
  { one: 'feather', many: 'feathers', emoji: '🪶', get: 'finds', lose: 'gives away', place: 'box', places: 'boxes', at: 'in' },
  { one: 'egg', many: 'eggs', emoji: '🥚', get: 'collects', lose: 'uses', place: 'carton', places: 'cartons', at: 'in' },
  { one: 'leaf', many: 'leaves', emoji: '🍂', get: 'picks up', lose: 'gives away', place: 'pile', places: 'piles', at: 'on' },
]

// Two different names.
export function twoNames(rng) {
  const [a, b] = rng.sample(NAMES, 2)
  return [a, b]
}

export const plural = (n, thing) => `${n} ${n === 1 ? thing.one : thing.many}`
