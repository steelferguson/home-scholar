import { cents, fixedChoices, pickChoices } from '../item.js'
import { NAMES, twoNames } from '../words.js'

// Financial literacy (TEKS 2.11), asked as questions. One generator per skill
// on the map; whole dollars are typed with "dollars" beside the box, cents
// use the money answer. Every number item carries tags.calc: the numbers and
// operation the answer comes from, which the tests redo on their own.
// Stories use names only (never he or she), so any name fits any slot.
// Pictures never give the answer away: the same emoji whichever way it goes.

const usd = (n) => `$${n}`
const story = (emoji, text, question, rest) => ({
  prompt: `${text} ${question}`, say: `${text} ${question}`,
  display: { kind: 'story', emoji, text, question }, ...rest,
})
const dollarsAnswer = (answer, explanation, calc) => ({ answerType: 'number', answer, unit: 'dollars', explanation, tags: { calc } })

// ---------- fin.earn: earning money (income from work) ----------
// Level ladder:
//   from 1: which one is earning money?
//   from 2: $2 for each job, 4 jobs: how much? (repeated addition)
//   from 3: earn some, then spend some: how much is left?
//   from 4: which job pays more? (two pay plans)
const EARN = ['Selling lemonade', 'Walking a dog for a neighbor', 'Raking leaves for pay', 'Selling drawings at a craft fair', 'Washing a car for pay']
const NOT_EARN = ['Buying a snack', 'Finding a toy', 'Borrowing a book', 'Losing a coin', 'Spending at the store', 'Eating lunch']
// `did(n)` says the work done n times (n is always 2 or more).
const JOBS = [
  { each: 'dog walk', emoji: '🐕', did: (n) => `goes on ${n} dog walks` },
  { each: 'yard', emoji: '🍂', did: (n) => `rakes ${n} yards` },
  { each: 'car', emoji: '🚗', did: (n) => `washes ${n} cars` },
  { each: 'day', emoji: '🪴', did: (n) => `waters a neighbor's plants for ${n} days` },
  { each: 'bracelet', emoji: '📿', did: (n) => `sells ${n} bracelets` },
  { each: 'cup of lemonade', emoji: '🍋', did: (n) => `sells ${n} cups of lemonade` },
]

export function generateFinEarn({ level, rng }) {
  if (level === 1) {
    const right = rng.pick(EARN)
    const picked = pickChoices(rng, { text: right }, rng.sample(NOT_EARN, 3).map((text) => ({ text })), 3)
    if (!picked) return null
    return {
      prompt: 'Which one is earning money?', display: { kind: 'scene', emoji: '💼', text: 'Earning money' },
      answerType: 'choice', ...picked,
      explanation: `Earning means getting paid for work you do. ${right} is work, so it earns money.`,
      tags: { ask: 'which' },
    }
  }
  const name = rng.pick(NAMES)
  const j = rng.pick(JOBS)
  const pay = rng.int(1, 5)
  const times = rng.int(2, level === 2 ? 5 : 6)
  const earned = pay * times
  if (level === 2) {
    return story(j.emoji, `${name} earns ${usd(pay)} for each ${j.each}. ${name} ${j.did(times)}.`, `How many dollars does ${name} earn?`,
      dollarsAnswer(earned, `${Array.from({ length: times }, () => usd(pay)).join(' + ')} = ${usd(earned)}.`, { op: 'times', nums: [pay, times] }))
  }
  if (level === 3) {
    const spent = rng.int(1, earned - 1)
    return story(j.emoji, `${name} earns ${usd(pay)} for each ${j.each} and ${j.did(times)}. Then ${name} spends ${usd(spent)} on a book.`,
      `How many dollars does ${name} have left?`,
      dollarsAnswer(earned - spent, `${name} earns ${times} x ${usd(pay)} = ${usd(earned)}. Then ${usd(earned)} - ${usd(spent)} = ${usd(earned - spent)}.`, { op: 'times_minus', nums: [pay, times, spent] }))
  }
  const [p, q] = twoNames(rng)
  const payB = rng.int(1, 5)
  const timesB = rng.int(2, 6)
  const earnedB = payB * timesB
  if (earned === earnedB) return null
  const winner = earned > earnedB ? p : q
  return story(j.emoji, `${p} earns ${usd(pay)} for each ${j.each} and ${j.did(times)}. ${q} earns ${usd(payB)} for each ${j.each} and ${j.did(timesB)}.`,
    'Who earns more?', {
      answerType: 'choice', ...fixedChoices([p, q], winner),
      explanation: `${p}: ${times} x ${usd(pay)} = ${usd(earned)}. ${q}: ${timesB} x ${usd(payB)} = ${usd(earnedB)}. ${winner} earns more.`,
      tags: { ask: 'compare', a: [pay, times], b: [payB, timesB] },
    })
}

// ---------- fin.save_spend: saving adds up; saving instead of spending (2.11A, 2.11B) ----------
// Level ladder:
//   from 1: saving or spending?
//   from 2: save $3 each week for 4 weeks: how much?
//   from 3: spend some and save the rest; how much more to save for a toy?
//   from 4: how many weeks to save for it?
const SAVE = ['puts {m} in a piggy bank', 'keeps {m} to buy a bike later', 'puts {m} in a savings jar']
const SPEND = ['buys a toy car for {m}', 'pays {m} for a snack', 'buys stickers for {m}']
const GOALS = [['a kite', '🪁'], ['a ball', '⚽'], ['a puzzle', '🧩'], ['a book', '📘'], ['a paint set', '🎨'], ['a game', '🎲']]

export function generateFinSaveSpend({ level, rng }) {
  const name = rng.pick(NAMES)
  if (level === 1) {
    const saving = rng.next() < 0.5
    const m = usd(rng.int(1, 9))
    const act = rng.pick(saving ? SAVE : SPEND).replace('{m}', m)
    return {
      prompt: `${name} ${act}. Is ${name} saving or spending?`,
      display: { kind: 'scene', emoji: '💵', text: `${name} ${act}.` },
      answerType: 'choice', ...fixedChoices(['Saving', 'Spending'], saving ? 'Saving' : 'Spending'),
      explanation: saving ? 'Keeping money to use later is saving.' : 'Using money to buy something is spending.',
      tags: { ask: 'which', saving },
    }
  }
  const [goal, emoji] = rng.pick(GOALS)
  if (level === 2) {
    const each = rng.int(1, 5), weeks = rng.int(2, 5)
    return story('🐷', `${name} saves ${usd(each)} every week.`, `How many dollars has ${name} saved after ${weeks} weeks?`,
      dollarsAnswer(each * weeks, `${Array.from({ length: weeks }, () => usd(each)).join(' + ')} = ${usd(each * weeks)}. Saving a little each week adds up.`, { op: 'times', nums: [each, weeks] }))
  }
  if (level === 3) {
    if (rng.next() < 0.5) {
      const has = rng.int(8, 20), spends = rng.int(1, has - 2)
      return story('🐷', `${name} has ${usd(has)}. ${name} spends ${usd(spends)} and saves the rest.`, `How many dollars does ${name} save?`,
        dollarsAnswer(has - spends, `${usd(has)} - ${usd(spends)} = ${usd(has - spends)}.`, { op: 'minus', nums: [has, spends] }))
    }
    const price = rng.int(10, 30), saved = rng.int(2, price - 1)
    return story(emoji, `${name} wants ${goal} that costs ${usd(price)}. ${name} has saved ${usd(saved)}.`, `How many more dollars does ${name} need to save?`,
      dollarsAnswer(price - saved, `${usd(saved)} + ? = ${usd(price)}. ${usd(price)} - ${usd(saved)} = ${usd(price - saved)}.`, { op: 'minus', nums: [price, saved] }))
  }
  const each = rng.int(2, 5), weeks = rng.int(2, 6)
  const price = each * weeks
  return story(emoji, `${name} wants ${goal} that costs ${usd(price)}. ${name} saves ${usd(each)} every week.`, 'How many weeks will it take?', {
    answerType: 'number', answer: weeks, unit: 'weeks',
    explanation: `Count by ${each}s to ${price}: ${Array.from({ length: weeks }, (_, i) => each * (i + 1)).join(', ')}. That is ${weeks} weeks.`,
    tags: { calc: { op: 'divide', nums: [price, each] } },
  })
}

// ---------- fin.bank: deposits and withdrawals (2.11C) ----------
// Level ladder:
//   from 1: deposit or withdrawal?
//   from 2: the account after one deposit
//   from 3: the account after a withdrawal, or a deposit then a withdrawal
//   from 4: three deposits and withdrawals in a row, within $100
export function generateFinBank({ level, rng }) {
  const name = rng.pick(NAMES)
  if (level === 1) {
    const deposit = rng.next() < 0.5
    const m = usd(rng.int(1, 20))
    const act = deposit ? rng.pick([`puts ${m} into the bank`, `adds ${m} to a bank account`, `takes ${m} to the bank to keep it safe`])
      : rng.pick([`takes ${m} out of the bank`, `gets ${m} out of a bank account`, `takes ${m} from the bank to buy shoes`])
    return {
      prompt: `${name} ${act}. Is that a deposit or a withdrawal?`,
      display: { kind: 'scene', emoji: '🏦', text: `${name} ${act}.` },
      answerType: 'choice', ...fixedChoices(['Deposit', 'Withdrawal'], deposit ? 'Deposit' : 'Withdrawal'),
      explanation: deposit ? 'Putting money into the bank is a deposit.' : 'Taking money out of the bank is a withdrawal.',
      tags: { ask: 'which', deposit },
    }
  }
  const start = rng.int(5, level === 4 ? 40 : 30)
  if (level === 2) {
    const d = rng.int(2, 20)
    return story('🏦', `${name} has ${usd(start)} in the bank. ${name} makes a deposit of ${usd(d)}.`, `How many dollars are in the bank now?`,
      dollarsAnswer(start + d, `A deposit adds money: ${usd(start)} + ${usd(d)} = ${usd(start + d)}.`, { op: 'steps', start, steps: [d] }))
  }
  const steps = level === 3 ? (rng.next() < 0.5 ? [-rng.int(1, start - 1)] : [rng.int(2, 15), 0]) : [rng.int(2, 20), 0, rng.int(2, 20)]
  // Fill withdrawals (0 = a withdrawal still to pick) so the account never goes below $1.
  let bal = start
  for (let i = 0; i < steps.length; i++) {
    if (steps[i] === 0) steps[i] = -rng.int(1, bal - 1)
    bal += steps[i]
    if (bal < 1 || bal > 100) return null
  }
  const said = steps.map((s) => (s > 0 ? `deposits ${usd(s)}` : `withdraws ${usd(-s)}`))
  const text = `${name} has ${usd(start)} in the bank. ${name} ${said.length === 1 ? said[0] : `${said.slice(0, -1).join(', then ')}, then ${said[said.length - 1]}`}.`
  return story('🏦', text, 'How many dollars are in the bank now?',
    dollarsAnswer(bal, `Deposits add and withdrawals take away: ${usd(start)}${steps.map((s) => (s > 0 ? ` + ${usd(s)}` : ` - ${usd(-s)}`)).join('')} = ${usd(bal)}.`, { op: 'steps', start, steps }))
}

// ---------- fin.borrow: borrowing and lending (2.11D, 2.11E) ----------
// Level ladder:
//   from 1: who is the borrower? who is the lender?
//   from 2: responsible or not responsible borrowing?
//   from 3: borrow some, pay some back: how much is still owed?
//   from 4: the cost of borrowing: pay back a little extra; pay back a bit each week
const LOAN_THINGS = ['a book', 'a pencil', 'a scooter', 'a jump rope', 'a puzzle', 'a soccer ball']
const GOOD = ['gives it back on time', 'takes good care of it and returns it']
const BAD = ['loses it and never says so', 'breaks it and hides it', 'never gives it back']
const GOOD_MONEY = ['pays it back when promised', 'pays it all back on time']
const BAD_MONEY = ['forgets to pay it back for months', 'never pays it back', 'spends it and says it was a gift']

export function generateFinBorrow({ level, rng }) {
  const [p, q] = twoNames(rng)
  if (level === 1) {
    const thing = rng.pick(LOAN_THINGS)
    const role = rng.pick(['borrower', 'lender'])
    const winner = role === 'borrower' ? q : p
    return {
      prompt: `${p} lets ${q} use ${thing}. ${q} will give it back. Who is the ${role}?`,
      display: { kind: 'scene', emoji: '🤝', text: `${p} and ${q}` },
      answerType: 'choice', ...fixedChoices([p, q], winner),
      explanation: `${q} borrows ${thing}, so ${q} is the borrower. ${p} lends it, so ${p} is the lender.`,
      tags: { ask: role, winner },
    }
  }
  if (level === 2) {
    const good = rng.next() < 0.5
    const money = rng.next() < 0.3
    const thing = money ? usd(rng.int(2, 9)) : rng.pick(LOAN_THINGS)
    const act = rng.pick(money ? (good ? GOOD_MONEY : BAD_MONEY) : (good ? GOOD : BAD))
    return {
      prompt: `${q} borrows ${thing} from ${p} and ${act}. Is that responsible borrowing?`,
      display: { kind: 'scene', emoji: '🤝', text: `${q} ${act}.` },
      answerType: 'choice', ...fixedChoices(['Responsible', 'Not responsible'], good ? 'Responsible' : 'Not responsible'),
      explanation: good ? 'Responsible borrowers take care of what they borrow and give it back on time.' : 'A responsible borrower gives back what they borrow, on time and in good shape.',
      tags: { ask: 'responsible', good },
    }
  }
  if (level === 3) {
    const owed = rng.int(5, 20), back = rng.int(1, owed - 1)
    return story('🤝', `${q} borrows ${usd(owed)} from ${p}. ${q} has paid back ${usd(back)}.`, `How many dollars does ${q} still owe?`,
      dollarsAnswer(owed - back, `${usd(owed)} - ${usd(back)} = ${usd(owed - back)} still to pay.`, { op: 'minus', nums: [owed, back] }))
  }
  if (rng.next() < 0.5) {
    const owed = rng.int(5, 20), extra = rng.int(1, 3)
    return story('🏦', `${q} borrows ${usd(owed)} from a bank. The bank says to pay back ${usd(extra)} extra for lending it.`, `How many dollars does ${q} pay back in all?`,
      dollarsAnswer(owed + extra, `Borrowing can cost money: ${usd(owed)} + ${usd(extra)} = ${usd(owed + extra)}.`, { op: 'plus', nums: [owed, extra] }))
  }
  const each = rng.int(1, 5), weeks = rng.int(2, 6)
  return story('🤝', `${q} borrows ${usd(each * weeks)} from ${p} and pays back ${usd(each)} every week.`, 'How many weeks until it is all paid back?', {
    answerType: 'number', answer: weeks, unit: 'weeks',
    explanation: `Count by ${each}s to ${each * weeks}: ${Array.from({ length: weeks }, (_, i) => each * (i + 1)).join(', ')}. That is ${weeks} weeks.`,
    tags: { calc: { op: 'divide', nums: [each * weeks, each] } },
  })
}

// ---------- fin.producers: producers and consumers; the cost to make something (2.11F) ----------
// Level ladder:
//   from 1: producer or consumer?
//   from 2: which person is a producer (or consumer)?
//   from 3: the cost to make something from two supplies, in cents
//   from 4: three supplies, or the cost to make several
const PRODUCERS = ['A baker makes bread to sell', 'A farmer grows corn to sell', 'A potter makes bowls to sell', 'A tailor sews shirts to sell',
  'A beekeeper sells honey from the bees', 'A rancher raises cows to sell', 'A carpenter builds tables to sell', 'A fisher catches fish to sell']
const CONSUMERS = ['A family buys bread at the store', 'A boy buys a bowl of soup', 'A girl buys a new shirt', 'A teacher buys pencils for the class',
  'A man buys honey at the market', 'A grandma buys a new chair', 'A coach buys soccer balls for the team', 'A woman buys fish for dinner']
const PROD_SHORT = ['A baker who makes bread to sell', 'A farmer who grows corn to sell', 'A potter who makes bowls to sell', 'A painter who sells paintings']
const CONS_SHORT = ['A shopper who buys bread', 'A kid who buys a juice box', 'A dad who buys a bowl', 'A girl who buys a painting']
const MAKE = [
  { item: 'a bracelet', emoji: '📿', supplies: ['beads', 'string', 'a clasp'] },
  { item: 'a cup of lemonade', emoji: '🍋', supplies: ['lemons', 'sugar', 'a cup'] },
  { item: 'a birdhouse', emoji: '🐦', supplies: ['wood', 'nails', 'paint'] },
  { item: 'a card', emoji: '💌', supplies: ['paper', 'stickers', 'an envelope'] },
  { item: 'a kite', emoji: '🪁', supplies: ['paper', 'sticks', 'string'] },
]

export function generateFinProducers({ level, rng }) {
  if (level === 1) {
    const prod = rng.next() < 0.5
    const text = rng.pick(prod ? PRODUCERS : CONSUMERS)
    const who = text.split(' ')[1]
    return {
      prompt: `${text}. Is the ${who} a producer or a consumer?`,
      display: { kind: 'scene', emoji: '🏪', text: `${text}.` },
      answerType: 'choice', ...fixedChoices(['Producer', 'Consumer'], prod ? 'Producer' : 'Consumer'),
      explanation: prod ? 'A producer makes or grows things for others to buy.' : 'A consumer buys and uses things that others make.',
      tags: { ask: 'which', producer: prod },
    }
  }
  if (level === 2) {
    const wantProd = rng.next() < 0.5
    const right = rng.pick(wantProd ? PROD_SHORT : CONS_SHORT)
    const picked = pickChoices(rng, { text: right }, rng.sample(wantProd ? CONS_SHORT : PROD_SHORT, 2).map((text) => ({ text })), 3)
    if (!picked) return null
    return {
      prompt: `Which one is a ${wantProd ? 'producer' : 'consumer'}?`,
      display: { kind: 'scene', emoji: '🏪', text: wantProd ? 'Producer' : 'Consumer' },
      answerType: 'choice', ...picked,
      explanation: wantProd ? 'Producers make or grow things to sell.' : 'Consumers buy things to use.',
      tags: { ask: wantProd ? 'producer' : 'consumer' },
    }
  }
  const m = rng.pick(MAKE)
  const name = rng.pick(NAMES)
  if (level === 3 || rng.next() < 0.5) {
    const n = level === 3 ? 2 : 3
    const prices = Array.from({ length: n }, () => rng.int(1, 9) * 5)
    const total = prices.reduce((s, c) => s + c, 0)
    if (total > 100) return null
    const list = prices.map((c, i) => `${m.supplies[i]} for ${cents(c)}`)
    return story(m.emoji, `To make ${m.item}, ${name} buys ${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}.`, `How much does it cost to make ${m.item}?`, {
      answerType: 'money', answer: total,
      explanation: `Add the cost of each supply: ${prices.map(cents).join(' + ')} = ${cents(total)}.`,
      tags: { calc: { op: 'sum', nums: prices } },
    })
  }
  const each = rng.int(1, 4) * 5, count = rng.int(2, 5)
  const things = m.item.replace(/^an? /, '').replace(/^cup of lemonade$/, 'cups of lemonade')
  const plural = things.endsWith('lemonade') ? things : `${things}s`
  return story(m.emoji, `It costs ${cents(each)} to make ${m.item}. ${name} makes ${count} ${plural}.`, `How much does it cost to make them all?`, {
    answerType: 'money', answer: each * count,
    explanation: `${Array.from({ length: count }, () => cents(each)).join(' + ')} = ${cents(each * count)}.`,
    tags: { calc: { op: 'times', nums: [each, count] } },
  })
}
