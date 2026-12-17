import { THINGS } from '../words.js'

// wp.equal_groups: multiplication and division as equal groups, small numbers.
// Tags: { operation: 'mul' | 'div', groups, each, total }.
// Level ladder:
//   from 1: a picture of 2 to 5 groups with 2 to 5 in each: how many in all?
//   from 2: sharing a total equally (picture of the total): how many in each group?
//   from 3: story only, groups of 2, 5 or 10; how many groups can be made?
//   from 4: mixed, up to 10 groups of up to 10 (total within 100), arrays in rows
export function generateWpEqualGroups({ level, rng }) {
  const thing = rng.pick(THINGS)
  const { place, places, at } = thing
  let groups, each, operation, ask
  if (level === 1) { groups = rng.int(2, 5); each = rng.int(2, 5); operation = 'mul'; ask = 'total' }
  else if (level === 2) {
    groups = rng.int(2, 5); each = rng.int(2, 5)
    ;[operation, ask] = rng.next() < 0.6 ? ['div', 'each'] : ['mul', 'total']
  } else if (level === 3) {
    each = rng.pick([2, 5, 10]); groups = rng.int(2, 6)
    ;[operation, ask] = rng.pick([['mul', 'total'], ['div', 'groups'], ['div', 'each']])
  } else {
    groups = rng.int(2, 10); each = rng.int(2, 10)
    ;[operation, ask] = rng.pick([['mul', 'total'], ['mul', 'array'], ['div', 'groups'], ['div', 'each']])
  }
  const total = groups * each
  let story, question, answer, display = null
  if (ask === 'total') {
    story = `There are ${groups} ${places}. Each ${place} has ${each} ${thing.many}.`
    question = `How many ${thing.many} are there in all?`
    answer = total
    if (level <= 2) display = { kind: 'groups', groups, each, emoji: thing.emoji }
  } else if (ask === 'array') {
    story = `${thing.many[0].toUpperCase()}${thing.many.slice(1)} are set out in ${groups} rows. Each row has ${each}.`
    question = `How many ${thing.many} is that?`
    answer = total
  } else if (ask === 'each') {
    story = `${total} ${thing.many} are shared equally among ${groups} ${places}.`
    question = `How many ${thing.many} go ${at} each ${place}?`
    answer = each
    if (level <= 2) display = { kind: 'groups', groups: 1, each: total, emoji: thing.emoji, share: groups }
  } else {
    story = `There are ${total} ${thing.many}. ${each} ${thing.many} fit ${at} each ${place}.`
    question = `How many ${places} are needed?`
    answer = groups
  }
  const explanation = operation === 'mul'
    ? `${groups} groups of ${each} is ${Array.from({ length: groups }, () => each).join(' + ')} = ${total}.`
    : `${total} split into ${ask === 'each' ? `${groups} equal groups` : `groups of ${each}`} gives ${answer}, because ${groups} groups of ${each} is ${total}.`
  return {
    prompt: `${story} ${question}`,
    display: display ? { ...display, story, question } : { kind: 'story', text: story, question, emoji: thing.emoji },
    answerType: 'number', answer, explanation,
    say: `${story} ${question}`,
    tags: { operation, ask, groups, each, total },
  }
}
