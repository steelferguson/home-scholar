// The Friday parent summary (src/components/family/summary). Pure functions,
// tested in tests/weekly-summary.test.js: they turn the weekly report
// (shapeReport() in report.js), the review queue, fluency checks, check-ups and
// the plan template into one page a parent reads, and the same page as plain
// text. Every sentence is a fixed template filled from the data; no AI call.
// Wording never assumes he or she: the child is named.
import { chicagoDate, addDays } from './skills.js'
import { weekStart, weekLabel, shortDate, pct, outOfTen, centsText, subjectName, subjectForCourse, shiftWeek } from './report.js'
import { minutesUsed } from './timeBudget.js'
import { DEFAULT_PLAN, WEEKDAY_NAMES, isGroup, entryCourses, rotationPick } from './dailyPlan.js'
import { planKey } from './planOrder.js'
import { sentenceText } from './reading.js'

const list = v => (Array.isArray(v) ? v : [])
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
export const isoWeekday = day => ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1
// "a, b and c"
export const joinList = items => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0] || '')
export const possessive = name => `${name}’s`

// Is this week's summary worth reading yet? Friday to Sunday, Chicago days
// (the day rule the SQL uses). Takes a Date, or a 'YYYY-MM-DD' school day.
export function summaryReady(date = new Date()) {
  const day = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : chicagoDate(new Date(date))
  return isoWeekday(day) >= 5
}

// ---- Where to help: one thing to do at home, five minutes, no screen ----
// Looked up by the longest matching skill id prefix, else by strand. {n} is
// the last part of the id (the table in facts.mult.7).
export const SKILL_ACTIVITIES = {
  'facts.sub.': 'Put out 10 to 20 beans, hide some under a cup, and ask how many are hidden. Say the take-away fact together.',
  'facts.strategy.plus0and1': 'Hold up some fingers and ask for one more, then for zero more. Go fast and make it silly.',
  'facts.strategy.doubles': 'Roll one die and double it out loud. Ten rolls.',
  'facts.strategy.near_doubles': 'Roll one die, say its double, then say the double plus one. Ten rolls.',
  'facts.strategy.make_ten': 'Fill an egg carton cut down to ten cups: put in 8 beans, add 5 more, and see the ten fill up with 3 left over.',
  'facts.strategy.plus9': 'Lay out 9 pennies and a pile of 6. Move one over to make ten, then say the total. Try other piles.',
  'facts.strategy.plus10': 'Lay down a dime and some pennies. Say the total without counting the dime by ones.',
  'facts.strategy.fact_family': 'Pick three numbers such as 6, 8 and 14. Write the two adding and two taking away facts on paper together.',
  'pv.compare': 'Each of you draws two playing cards and makes a two-digit number. Say whose is bigger and how you can tell.',
  'pv.order': 'Write five numbers on scraps of paper and put them in order on the table, smallest first.',
  'pv.more_less': 'Say a number and ask for 10 more, 10 less, then 100 more. Use dimes and dollar bills to check.',
  'pv.number_line': 'Lay a string on the floor, label the ends 0 and 100, and place a few numbers on paper scraps where they belong.',
  'add2.regroup': 'Add two piles of dimes and pennies, such as 27 and 15 cents. Trade ten pennies for a dime.',
  'add2.multi': 'Add three grocery prices in whole dollars. Look for two that make a ten first.',
  'sub2.no_regroup': 'Lay out 58 cents in dimes and pennies and take away 23 cents. Take the pennies, then the dimes.',
  'sub2.regroup': 'Lay out 42 cents in dimes and pennies and take away 17 cents. Trade a dime for ten pennies when the pennies run out.',
  'alg.even_odd': 'Grab a handful of beans and pair them up. A leftover means odd. Guess before you pair.',
  'alg.skip_count': 'Count by 2s, 5s or 10s while climbing stairs or bouncing a ball.',
  'wp.equal_groups': 'Tell a snack story: 3 plates with 4 crackers on each. Build it, then say how many in all.',
  'wp.two_step': 'Tell a two-part story with real things: you had 12 grapes, ate 5, then got 3 more. Act out each part.',
  'mult.concept.skip_count': 'Lay out pairs of socks or piles of 5 pennies and count by the group, not by ones.',
  'mult.concept.arrays': 'Line up pennies in 3 rows of 5. Say the rows, the columns and the total, then turn it and look again.',
  'facts.mult.': 'Count by {n}s while climbing stairs, then ask three facts, such as 4 times {n}.',
  'facts.div.': 'Make a pile of beans and split it into groups of {n}. Say how many groups there are.',
  'div.concept.inverse': 'Lay pennies in 3 rows of 4. Say 3 times 4 is 12, then 12 split into 3 rows is 4.',
  'money.notation': 'Read price tags on five things in the kitchen or a store flyer out loud, dollars first, then cents.',
  'fin.earn': 'Talk about one job at home and one job in town: what the work is, and what the pay is for.',
  'fin.save_spend': 'Pick something worth saving for. Work out how many weeks of 50 cents it would take.',
  'fin.bank': 'Play bank with a jar: put coins in, take some out, and write the new total each time.',
  'fin.borrow': 'Lend a toy or a quarter and agree on when it comes back. Talk about why keeping that promise matters.',
  'fin.producers': 'Pick three things on the table and ask who made each one and who bought it.',
  'meas.estimate': 'Guess how many hands long the table is, then measure and compare. Do two more things.',
  'meas.area': 'Cover a book with same-size sticky notes, no gaps, and count them.',
  'geo.solids': 'Hunt the kitchen for a cylinder, a sphere, a cone and a box. Count the flat faces on each.',
  'geo.compose': 'Cut a paper square into triangles and build a new shape from the pieces.',
  'frac.compare': 'Cut one sandwich in halves and another in fourths. Ask which piece is bigger, and why more pieces means smaller ones.',
  'comp.evidence': 'Read one page of any book together, ask a question about it, and have a finger put on the sentence that proves the answer.',
  'comp.inference': 'Look at a picture in a book and ask, how do you think this person feels? Then ask, what clue tells you?',
  'comp.predict': 'Stop halfway through a story, guess what comes next, and say which clue led to the guess.',
  'comp.retell': 'After a story, retell it on three fingers: beginning, middle, end.',
  'comp.connect': 'After a story, ask, when did something like this happen to us?',
  'comp.compare_texts': 'Pick two stories you both know. Name two things that are the same and two that are different.',
  'lit.setting': 'After a story, ask where and when it happened, and which words or pictures showed it.',
  'lit.plot': 'After a story or show, ask what the problem was and how it got fixed.',
  'lit.theme': 'After a story, ask what the character learned, and what in the story shows it.',
  'lit.poetry': 'Read a short poem aloud together and clap the beat. Listen for the words that rhyme.',
  'lit.drama': 'Act out one scene from a favorite story, with one person reading the stage directions.',
  'info.text_features': 'Open a nonfiction book and find a heading, a caption and the table of contents. Say what each one is for.',
  'info.order': 'Make a sandwich while your child tells you each step in order. Do only what is said.',
  'info.cause_effect': 'Name something that happened today and ask why it happened. Finish the sentence, it happened because...',
  'info.persuade': 'Ask for two good reasons to have pancakes for dinner. Talk about which reason is stronger.',
  'craft.point_of_view': 'Retell a story as if another character were telling it.',
  'craft.figurative': 'Finish these out loud together: as quiet as..., as fast as..., the moon looked like...',
  'vocab.abc_order': 'Write five family names on paper scraps and put them in ABC order.',
  'vocab.prefix': 'Say a word such as happy, tie or read, add un or re to the front, and ask what changed.',
  'vocab.suffix': 'Say a word such as help or care, add ful or less to the end, and ask what changed.',
  'vocab.synonym': 'Take turns saying another word for big, happy and fast until someone runs out.',
  'vocab.antonym': 'Play opposites at the table: one says a word, the other says its opposite.',
  'vocab.homograph': 'Talk about a word with two meanings, such as bat, ring or park. Draw both.',
  'vocab.idiom': 'Say a saying such as raining cats and dogs. Ask what the words say and what they really mean.',
  'phon.vowel_team': 'Write rain, boat and seed on paper. Underline the two vowels working together and read each word.',
  'phon.r_controlled': 'Write car, fork and bird on paper. Read them and listen for how the R changes the vowel.',
  'phon.silent_e': 'Write cap, kit and hop on paper. Add an e to each and read the new word.',
  'phon.syllables': 'Clap the beats in the names of family and friends, then in five foods.',
  'phon.multisyllable': 'Pick a long word from a cereal box. Cover part of it and read it one piece at a time.',
  'phon.compound': 'Write sun, rain, bow, coat and flower on scraps and join them to make real words.',
  'phon.contraction': 'Say can not, I am and we will. Ask for the short way to say each, then write it.',
  'phon.prefix': 'Write un and re on two scraps and tie, do and read on others. Join them and read the words.',
  'phon.suffix': 'Write jump, then add ed, ing and s. Read each word and use it in a sentence.',
  'gram.end_marks': 'Say a sentence in a flat, asking or excited voice. Your child draws the end mark in the air.',
  'gram.nouns': 'Name a person, a place and a thing you can see right now. Three rounds.',
  'gram.proper_nouns': 'Write the name of a friend, a town and a pet on paper. Talk about why each starts with a capital.',
  'gram.plurals': 'Point at things in the kitchen and say one and then many: one box, two boxes.',
  'gram.capitals': 'Write a sentence on paper with no capitals and let your child fix it.',
  'gram.verbs': 'Take turns acting out an action while the other says the verb.',
  'gram.tense': 'Say what you did yesterday, what you are doing now, and what you will do tomorrow, with the same verb.',
  'gram.agreement': 'Say the dog runs, then ask for the dogs. Try four more animals.',
  'gram.apostrophes': 'Label five things on paper with the owner: Mom’s cup, the dog’s bowl.',
  'gram.adjectives': 'Pick a snack and take turns giving one describing word each until you have six.',
  'gram.adverbs': 'Walk across the room quickly, slowly, quietly. Say the how word each time.',
  'gram.commas_': 'Write a short shopping list as a sentence, or today’s date, on paper. Put the commas in together.',
  'gram.pronouns': 'Say a sentence about someone by name, then say it again with he, she, they or it.',
  'gram.prepositions': 'Hide a toy and give clues with where words: under, behind, next to.',
  'gram.conjunctions': 'Say two short sentences and ask for one that joins them with and, but, so or because.',
  'write.sentences': 'Say one short sentence about today, then make it longer with where and when. Write the best one on paper.',
  'write.story': 'Fold a paper in three and draw the beginning, middle and end of a story. Tell it out loud.',
  'write.informational': 'Pick an animal. Say one main thing about it and two facts that go with it.',
  'write.opinion': 'Ask for a favorite food and two reasons. Write it as three sentences on paper.',
  'write.how_to': 'Tell each other how to brush teeth, using first, next, then and last.',
  'write.revise': 'Read an old piece aloud together and add one juicy detail with a pencil.',
  'write.poem': 'Pick something outside. Write one line each for how it looks, sounds and feels.',
  'write.letter': 'Write a three-line note to a grandparent: Dear, one piece of news, Love.',
  'write.thank_you': 'Write a two-sentence thank-you note to someone: what for, and why it was nice.',
  'write.research': 'Ask one question about an animal, look it up in a book, and write down one fact.',
  'write.reflection': 'Look at an old piece of writing together. Say one thing that got better since then.',
  'sci.matter.states': 'Pour water into three different cups, then move a block between them. Ask which one changed shape.',
  'sci.matter.heat_cool': 'Put one ice cube in a warm spot and one in a cool spot. Guess first, then watch which melts faster.',
  'sci.matter.shape_change': 'Fold, tear and crumple a sheet of paper. Ask what changed and what stayed the same.',
  'sci.matter.combine': 'Build a bridge between two books out of paper and tape. See how many pennies it holds.',
  'sci.force.motion': 'Roll a toy car down a book ramp onto carpet, then onto a bare floor. Compare how far it goes.',
  'sci.force.sound': 'Stretch a rubber band over a cup and pluck it. Watch it shake and listen.',
  'sci.force.pitch_volume': 'Tap glasses with different amounts of water. Put the sounds in order from low to high.',
  'sci.earth.sun': 'Stand outside and trace a shadow. Trace it again an hour later and talk about what moved.',
  'sci.earth.moon_stars': 'Look at the Moon together tonight and draw its shape. Look again in two days.',
  'sci.earth.weather': 'Step outside and describe the weather in four words: sky, wind, warm or cool, wet or dry.',
  'sci.earth.resources': 'Pick three things from the trash or recycling and think of a second use for each.',
  'sci.earth.water_land': 'Make a small hill of dirt or sand and pour water on it slowly. Talk about where the dirt went.',
  'sci.life.plant_parts': 'Find a plant and point to its stem, leaves and roots or flower. Say what each part does.',
  'sci.life.animal_parts': 'Watch a pet or a bird for two minutes. Name one body part and how it helps the animal.',
  'sci.life.food_chains': 'Start with the Sun, then a plant, then what eats it, then what eats that. Draw the arrows on paper.',
  'sci.life.life_cycles': 'Draw a circle with four stages of a butterfly, a frog or a bean, and tell it like a story.',
  'sci.life.seasons': 'Ask how a tree, a squirrel and your family each get ready for winter.',
  'soc.geo.directions': 'Work out which way is north from the front door, then walk three steps north, east, south and west.',
  'soc.geo.continents_oceans': 'Find our continent on a globe or map, then name an ocean on each side of it.',
  'soc.geo.landforms': 'Shape a mountain, a valley and a lake out of dough or a blanket and name each one.',
  'soc.geo.where_we_live': 'Say our address as a chain: house, town, state, country, continent.',
  'soc.civ.voting': 'Hold a family vote on dinner or a game. Count the votes and talk about why everyone goes along with it.',
  'soc.civ.symbols': 'Look for a flag or another symbol on your next drive, and say what it stands for.',
  'soc.civ.pledges': 'Say the pledge together slowly and stop to explain one hard word.',
  'soc.civ.community_helpers': 'Name three helpers you saw this week and what would happen if nobody did that job.',
  'soc.civ.leaders': 'Match each leader to a place: mayor to our town, governor to Texas, president to the country.',
  'soc.hist.then_now': 'Tell one thing that was different when you were seven, and one thing that was the same.',
  'soc.hist.figures': 'Pick a person from history and tell what that person changed. Ask what your child would like to change.',
  'soc.hist.holidays': 'Pick the next holiday on the calendar and talk about what it helps people remember.',
  'soc.econ.goods_services': 'On the way to the store, sort what you see: things people buy, and jobs people do for others.',
  'soc.econ.producers_consumers': 'Pick a food from dinner and trace it back: who grew it, who made it, who ate it.',
  'soc.econ.work_income': 'Talk about what a grown-up you know does for work and what the pay is used for.',
  'soc.econ.scarcity': 'Put out one cookie for two people. Talk about the choices you have when there is not enough.',
  'soc.econ.saving': 'Count the savings jar together and work out how much more is needed for one thing.',
}
export const STRAND_ACTIVITIES = {
  facts: 'Make two small piles of beans, add them, and say the fact out loud. Do ten quick ones.',
  'place value': 'Bundle straws or toothpicks in tens, then build a number such as 46 with bundles and singles.',
  'add and subtract': 'Add two piles of dimes and pennies, such as 24 and 13 cents. Count the pennies first, then the dimes.',
  algebra: 'Hide some pennies in your hand, show the rest, and say the total. Ask how many are hidden.',
  'word problems': 'Tell a short story problem about something on the table and act it out before writing the numbers.',
  multiplication: 'Set out 4 plates with 3 crackers each. Say 4 groups of 3 and count the total.',
  'multiplication facts': 'Count by the number while climbing stairs, then ask three facts.',
  division: 'Share 12 crackers fairly between 3 plates, then ask how many each plate got.',
  'division facts': 'Make a pile of beans, split it into equal groups, and say the fact.',
  time: 'Ask for the time on a clock with hands three times today: once on the hour, once at half past, once in between.',
  money: 'Empty the coin jar, make a pile, sort it by coin, and count it starting with the biggest coin.',
  'financial literacy': 'Talk through one thing you bought this week: what it cost, and whether it was a need or a want.',
  measurement: 'Measure a spoon, a book and a shoe with a ruler. Line up the zero end each time.',
  geometry: 'Hunt the room for shapes. For each one, count the sides and the corners.',
  fractions: 'Cut a tortilla or a paper circle into halves, fourths and eighths. Name each piece.',
  data: 'Ask everyone at home for a favorite fruit, draw a bar graph, and ask two questions about it.',
  comprehension: 'After reading a page, ask who, where and what happened, and look back at the page to check.',
  literary: 'After a story, ask what the main character is like and what the character did that shows it.',
  vocabulary: 'When a hard word comes up in a book, guess it from the words around it, then check together.',
  informational: 'Read one page of a nonfiction book and ask, what was that page mostly about?',
  'author craft': 'After a page of anything, ask, did the author want to teach us, make us laugh, or change our minds?',
  fluency: 'Pick one favorite page and take turns reading it aloud, three times, smoother each time.',
  phonics: 'Pick five words from a book page, cover each one, and sound it out a part at a time.',
  spelling: 'Pick three words from the week. Look, cover, write on paper, and check.',
  conventions: 'Write one sentence on paper with two mistakes in it and let your child be the teacher.',
  writing: 'Talk through an idea out loud first, then write just three sentences on paper.',
  matter: 'Pick three things in the kitchen and describe each by color, shape, size and how it feels.',
  'force and motion': 'Push a ball gently, then harder. Ask what changed, then try to change its direction.',
  'earth and space': 'Collect three rocks outside and sort them by size, color and feel.',
  organisms: 'Look at a plant or a pet and list what it needs to stay alive. Check that it has each one.',
  geography: 'Draw a map of the living room together with a title, a compass and a key, then use it to find a hidden toy.',
  government: 'Pick one house rule and one road rule. Talk about who made each one and what it protects.',
  citizenship: 'Do one small helpful job for a neighbor or the family, and talk about who it helped.',
  history: 'Draw a line on paper and put four family events on it in order.',
  economics: 'Look around the room and sort five things into needs and wants.',
}
export function homeActivity(skill) {
  const id = String(skill?.id || '')
  const key = Object.keys(SKILL_ACTIVITIES).filter(k => id === k || (/[._]$/.test(k) && id.startsWith(k))).sort((a, b) => b.length - a.length)[0]
  const text = SKILL_ACTIVITIES[key] || STRAND_ACTIVITIES[skill?.strand] || null
  return text ? text.replaceAll('{n}', id.split('.').pop()) : null
}
const DEFAULT_ACTIVITY = 'Do one together on paper and talk it through out loud.'

// The path names skills for a second grader ("Figure it out"). Where that says
// little to a parent, a few plain words follow the name.
export const PARENT_WORDS = {
  'comp.evidence': 'finding the proof in the text', 'comp.inference': 'reading between the lines', 'lit.plot': 'plot',
  'lit.theme': 'theme of a story', 'info.persuade': 'persuasive text', 'craft.purpose': 'author’s purpose', 'craft.point_of_view': 'point of view',
  'craft.figurative': 'figurative language', 'flu.rate': 'reading aloud smoothly', 'spell.hfw': 'common words to spell', 'phon.r_controlled': 'er, ir, ur, ar, or',
  'phon.prefix': 'prefixes', 'phon.suffix': 'suffixes', 'vocab.idiom': 'idioms', 'vocab.homograph': 'words with two meanings', 'vocab.context': 'word meaning from context',
  'gram.agreement': 'subject and verb', 'gram.prepositions': 'prepositions', 'gram.conjunctions': 'conjunctions', 'write.revise': 'revising', 'add2.regroup': 'regrouping', 'sub2.regroup': 'regrouping',
  'sci.matter.properties': 'properties of matter', 'soc.econ.scarcity': 'scarcity',
}
export const skillLabel = skill => (PARENT_WORDS[skill.id] ? `${skill.name} (${PARENT_WORDS[skill.id]})` : skill.name)

// ---- The week ----
// Days the plan could have been done: past school days and any day with a plan.
// A day where every step was skipped is a day off (sick day) and does not
// count. Today counts only once its plan is finished.
export function countDays(report) {
  let done = 0, school = 0, off = 0
  for (const d of list(report?.days)) {
    if (d.future) continue
    if (d.planned > 0 && !d.completed && d.skipped >= d.planned) { off++; continue }
    const isDone = d.status === 'done'
    if (isDone) done++
    if (isDone || (d.schoolDay && !d.isToday)) school++
  }
  const running = list(report?.days).some(d => d.schoolDay && (d.future || (d.isToday && d.status !== 'done')))
  return { done, school, off, running }
}

// Estimated app minutes for the week: the same rule as the daily app time card.
export const weekMinutes = report => list(report?.days).reduce((sum, d) => sum
  + minutesUsed(list(d.steps).filter(s => s.completed && s.completed_at && s.kind !== 'offline').map(s => s.completed_at)), 0)
export const minutesText = n => (n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`)

// Two or three plain sentences for the top of the page.
export function headline({ name, report, work = [], books = [] }) {
  const { done, school, off, running } = countDays(report)
  const t = report?.totals || { planned: 0, completed: 0, extra: 0 }
  const offText = off ? `${plural(off, 'day')} ${off === 1 ? 'was' : 'were'} skipped as ${off === 1 ? 'a day' : 'days'} off.` : ''
  if (!t.completed && !t.extra) {
    const other = [work.length && plural(work.length, 'piece of work', 'pieces of work'), books.length && plural(books.length, 'book')].filter(Boolean)
    const also = other.length ? ` There ${work.length + books.length === 1 ? 'is' : 'are'} ${joinList(other)} logged.` : ''
    if (off && !school) return `${name} had time off: ${offText}${also}`
    return running && !school ? `${possessive(name)} week has not started yet. This page fills in as the plan gets done.${also}`
      : `No lessons were finished in the app ${running ? 'so far ' : ''}this week, so there is not much to report.${off ? ` ${offText}` : ''}${also}`
  }
  const out = []
  const mastered = report.skills?.mastered.length || 0
  const learned = mastered ? ` and mastered ${plural(mastered, 'new skill')}` : ''
  const soFar = running ? ' so far' : ''
  if (done && done === school && school > 1) out.push(`${name} finished the plan on all ${school} school days${soFar}${learned}.`)
  else if (done) out.push(`${name} finished the plan on ${done} of ${plural(school, 'school day')}${soFar}${learned}.`)
  else if (t.completed) out.push(`${name} did ${t.completed} of ${t.planned} plan steps${soFar}, without finishing a whole day${mastered ? `, ${learned.trim()}` : ''}.`)
  else out.push(`${name} did ${plural(t.extra, 'extra lesson')} outside the plan${soFar}${learned}.`)
  if (offText) out.push(offText)
  const proof = report.reading?.evidence
  const stuck = report.skills?.stuck[0]
  const slipped = report.skills?.slipped[0]
  if (proof?.total >= 4 && proof.correct * 100 < 70 * proof.total) out.push(`Reading proof is the thing to watch: ${name} found the proof on the first try ${outOfTen(proof.correct, proof.total)}.`)
  else if (stuck) out.push(`${skillLabel(stuck)} is the thing to watch: ${stuck.correct} of ${stuck.attempts} right on the first try over two weeks.`)
  else if (slipped) out.push(`${skillLabel(slipped)} slipped back and will come up again for practice.`)
  else if (school >= 2 && done * 2 < school) out.push('Finishing the day is the thing to watch: more plans were left open than done.')
  else if (report.skills?.practiced) out.push('Nothing looks stuck.')
  return out.join(' ')
}

// By subject: what was finished, in lesson titles, with first-try accuracy.
// Repeats are counted ("Doubles, 2 times"); Math Facts sets are one item.
export function subjectLines(report) {
  const by = new Map()
  const line = id => { if (!by.has(id)) by.set(id, { subject: id, name: subjectName(id), done: 0, correct: 0, attempts: 0, items: new Map() }); return by.get(id) }
  for (const s of list(report?.subjects)) line(s.subject) // keeps the report's subject order
  for (const d of list(report?.days)) {
    for (const s of [...list(d.steps).filter(s => s.completed), ...list(d.extraLessons)]) {
      const l = line(s.subject)
      l.done++
      l.correct += Number(s.correct) || 0
      l.attempts += Number(s.attempts) || 0
      const facts = s.course_slug === 'math-facts'
      const title = facts ? 'Math Facts' : s.title || s.course_title || s.label || 'A lesson'
      const item = l.items.get(title) || { title, count: 0, facts }
      item.count++
      l.items.set(title, item)
    }
  }
  return [...by.values()].filter(l => l.done).map(({ items, ...l }) => ({ ...l, items: [...items.values()], accuracy: pct(l.correct, l.attempts) }))
}
export const itemText = item => (item.facts ? `Math Facts (${plural(item.count, 'set')})` : item.count > 1 ? `${item.title} (${item.count} times)` : item.title)
// "A, B, C and 4 more"
export function itemsText(items, max = Infinity) {
  if (items.length <= max) return items.map(itemText).join(', ')
  return `${items.slice(0, max).map(itemText).join(', ')} and ${items.length - max} more`
}

// ---- Reading ----
const inWeek = (iso, start) => {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return false
  const day = chicagoDate(d)
  return day >= start && day <= addDays(start, 6)
}
export function proofCompare(now, before) {
  if (!now?.total) return null
  const a = pct(now.correct, now.total)
  if (!before?.total) return { pct: a, before: null, text: 'No proof questions the week before to compare with.' }
  const b = pct(before.correct, before.total)
  const change = Math.abs(a - b) < 5 ? 'About the same as' : a > b ? 'Better than' : 'Lower than'
  return { pct: a, before: b, text: `${change} the week before (${a}% now, ${b}% then).` }
}
// Fluency as of the end of the week shown: the latest check and the change
// from the one before it.
export function fluencyLine(rows, weekEnd) {
  const past = list(rows).filter(r => r.school_day && r.school_day <= weekEnd)
    .sort((a, b) => a.school_day.localeCompare(b.school_day) || String(a.created_at).localeCompare(String(b.created_at)))
  const last = past.at(-1)
  if (!last) return null
  const prev = past.at(-2)
  const change = prev ? last.wcpm - prev.wcpm : null
  const trend = change == null ? 'the first check' : change === 0 ? `the same as ${shortDate(prev.school_day)}` : `${change > 0 ? 'up' : 'down'} ${Math.abs(change)} from ${shortDate(prev.school_day)}`
  return { wcpm: last.wcpm, accuracy: last.accuracy, day: last.school_day, change, history: past.slice(-5).map(r => r.wcpm),
    text: `${last.wcpm} words correct per minute on ${shortDate(last.school_day)}, ${trend}.` }
}
export function booksInWeek(items, start) {
  return list(items).filter(i => i.kind === 'reading_log' && inWeek(i.createdAt, start))
    .map(i => ({ title: i.title, minutes: Number(i.details?.minutes) || 0 })).reverse()
}

// ---- Work from the week ----
export function excerpt(text, max = 140) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[\s,;:.]+$/, '')}...`
}
const WORK_KINDS = { writing: 'Writing', investigation: 'Science log', paper: 'Paper work' }
export function workInWeek(items, start) {
  // Daily handwriting comes after the week's writing and science, so it never
  // crowds them off the printed page.
  const kept = list(items).filter(i => WORK_KINDS[i.kind] && inWeek(i.createdAt, start))
  return [...kept.filter(i => i.kind !== 'paper'), ...kept.filter(i => i.kind === 'paper')]
    .map(i => ({ key: i.key, kind: i.kind === 'paper' ? `${WORK_KINDS.paper}, ${shortDate(chicagoDate(new Date(i.createdAt)))}` : WORK_KINDS[i.kind], title: String(i.title || '').replace(/^Science log: /, ''),
      excerpt: excerpt(i.body), paper: i.mode === 'paper' || !i.body, photos: list(i.photos), reviewed: Boolean(i.reviewedAt), sticker: i.sticker || '', note: i.note || '' }))
}

// ---- Waiting on you (as of today, whatever week is shown) ----
export const FLUENCY_EVERY_DAYS = 14 // the parent page asks for one every week or two
// runs and fluency are null when they could not be read: then nothing is claimed.
export function waitingList({ items = [], runs = [], fluency = [], today }) {
  const out = []
  const open = list(items).filter(i => !i.reviewedAt)
  if (open.length) out.push({ id: 'review', text: `${plural(open.length, 'piece')} of work to look at: ${joinList([...new Set(open.map(i => i.title))].slice(0, 2))}${new Set(open.map(i => i.title)).size > 2 ? ', and more' : ''}` })
  const checkups = list(runs).filter(r => r.finished_at && r.outcome && !r.applied)
  if (checkups.length) out.push({ id: 'checkups', text: `Check-up results to apply: ${joinList(checkups.map(r => r.lesson_title || r.outcome?.title || 'Check-up'))}` })
  if (fluency) {
    const last = list(fluency).map(r => r.school_day).filter(Boolean).sort().at(-1)
    if (!last) out.push({ id: 'fluency', text: 'A first one-minute reading fluency check' })
    else if (addDays(last, FLUENCY_EVERY_DAYS) <= today) out.push({ id: 'fluency', text: `A one-minute reading fluency check (the last one was ${shortDate(last)})` })
  }
  return out
}

// ---- Next week: a preview of the plan ----
// Mirrors plan_build_steps(), plan_slot_lesson() (daily_plan_v2.sql) and
// plan_next_lesson() (setup_checkpoints.sql), assuming every step gets done.
// tests/weekly-summary-db.mjs checks this against the SQL.
//   slots       template slots { kind, config, label } (default: DEFAULT_PLAN)
//   courses     [{ slug, title, lessons: [{ id, lesson_number, title, lesson_type, plan_order }] }]
//   done        { [lessonId]: 'YYYY-MM-DD' } finished lessons and the last day each was done
//   planned     { [courseSlug]: 'YYYY-MM-DD' } the last day each course was in a plan
//   retired     lesson ids a "once" slot no longer plans (skipped on an earlier day)
//   reviews     [{ name, due }] mastered skills with a review date
// Returns [{ day, steps: [{ kind, label, course, courseTitle, lesson, title, subject, everyDay }] }].
export function previewDays({ slots = DEFAULT_PLAN, courses = [], done = {}, planned = {}, retired = [], reviews = [], readingStart = 0, days = [] }) {
  const bySlug = new Map(courses.filter(c => c.lessons?.length).map(c => [c.slug, c]))
  const finished = new Map(Object.entries(done)), lastPlanned = new Map(Object.entries(planned))
  const queue = list(reviews).filter(r => r.due).sort((a, b) => a.due.localeCompare(b.due))
  // A lesson row carries plan_order when it was read from the database (null
  // means its number); without the column, planOrder.js holds the same values.
  const place = (slug, l) => (l.plan_order === undefined ? planKey(slug, l.lesson_number) : Number(l.plan_order ?? l.lesson_number))
  const next = (course, type, used) => {
    const low = l => course.slug === 'reading-2' && !finished.has(l.id) && l.lesson_number < readingStart
    return course.lessons.filter(l => (!type || l.lesson_type === type) && !used.has(l.id))
      .sort((a, b) => (finished.has(a.id) - finished.has(b.id)) || (low(a) - low(b))
        || String(finished.get(a.id) || '').localeCompare(String(finished.get(b.id) || ''))
        || place(course.slug, a) - place(course.slug, b) || a.lesson_number - b.lesson_number)[0] || null
  }
  const lastOf = slugs => slugs.map(s => lastPlanned.get(s) || '').sort().at(-1) || ''
  const pickRotation = (c, day, used) => {
    const type = c.lesson_type || null
    const open = slug => { const l = next(bySlug.get(slug), type, used); return Boolean(l && !finished.has(l.id)) }
    let entries = list(c.courses).map(e => (isGroup(e) ? entryCourses(e).filter(s => bySlug.has(s)) : e)).filter(e => (isGroup(e) ? e.length : bySlug.has(e)))
    if (!entries.length) return null
    if (c.drop_finished === true) {
      const left = entries.filter(e => entryCourses(e).some(open))
      if (left.length) entries = left
    }
    const entry = c.mode === 'round_robin' ? entries.slice().sort((a, b) => lastOf(entryCourses(a)).localeCompare(lastOf(entryCourses(b))))[0]
      : rotationPick(entries, isoWeekday(day))
    let slug = entry
    if (isGroup(entry)) {
      const turn = entry.filter(open).length ? entry.filter(open) : entry
      slug = turn.slice().sort((a, b) => lastOf([a]).localeCompare(lastOf([b])))[0]
    }
    const course = bySlug.get(slug), lesson = next(course, type, used)
    const partner = slug !== c.pairs?.[slug] ? bySlug.get(c.pairs?.[slug]) : null
    if (partner) {
      const other = next(partner, type, used)
      const d1 = !lesson || finished.has(lesson.id), d2 = !other || finished.has(other.id)
      if (other && (!lesson || (d1 && !d2) || (!d1 && !d2 && place(partner.slug, other) < place(slug, lesson)))) return { course: partner, lesson: other }
    }
    return lesson && { course, lesson }
  }
  return days.map(day => {
    const used = new Set(), steps = []
    for (const slot of slots) {
      const c = slot.config || {}
      if (slot.kind === 'offline') {
        if (c.title?.trim()) steps.push({ kind: 'offline', label: slot.label || 'Off screen', course: null, title: c.title.trim(), subject: 'offline', everyDay: true })
        continue
      }
      if (slot.kind === 'review') {
        const i = queue.findIndex(r => r.due <= day)
        if (i >= 0) steps.push({ kind: 'review', label: slot.label || 'Review', course: null, title: queue.splice(i, 1)[0].name, subject: 'review', everyDay: false })
        continue
      }
      let picked = null
      if (slot.kind === 'rotate') picked = pickRotation(c, day, used)
      else if (bySlug.has(c.course)) {
        const course = bySlug.get(c.course)
        const lesson = slot.kind === 'course_lesson' ? course.lessons.find(l => l.lesson_number === Number(c.lesson_number)) : next(course, c.lesson_type || null, used)
        if (lesson) picked = { course, lesson }
      }
      if (!picked) continue
      const { course, lesson } = picked
      if (c.once === true && (finished.has(lesson.id) || retired.includes(lesson.id))) continue
      used.add(lesson.id)
      steps.push({ kind: slot.kind, label: slot.label || course.title, course: course.slug, courseTitle: course.title, lessonId: lesson.id, lesson: lesson.lesson_number,
        title: lesson.title, subject: subjectForCourse(course.slug), everyDay: slot.kind === 'course_lesson' && c.once !== true })
    }
    for (const s of steps) if (s.lessonId) { finished.set(s.lessonId, day); lastPlanned.set(s.course, day) }
    return { day, steps }
  })
}

// The preview for the week after `start`: from the first school day whose plan
// is not built yet, through that week. null when that week is already over.
//   current: the shaped report of the current week (today's plan, as built)
export function nextWeekPreview({ start, today, current, plan = {} }) {
  const target = shiftWeek(start, 1), friday = addDays(target, 4)
  if (friday < today) return null
  const done = { ...plan.done }, planned = { ...plan.planned }
  const built = list(current?.days).find(d => d.day === today && d.planned > 0)
  for (const s of list(built?.steps)) {
    if (s.lesson_id && !s.skipped) done[s.lesson_id] = today
    if (s.course_slug) planned[s.course_slug] = today
  }
  const days = []
  for (let day = built ? addDays(today, 1) : today; day <= friday; day = addDays(day, 1)) if (isoWeekday(day) <= 5) days.push(day)
  const all = previewDays({ ...plan, done, planned, days }).filter(d => d.day >= target)
  if (!all.some(d => d.steps.length)) return null
  const everyDay = new Map()
  for (const s of all[0].steps.filter(s => s.everyDay)) {
    const label = s.kind === 'offline' ? s.title : s.course === 'math-facts' ? 'Math Facts' : `${s.courseTitle}: ${s.title}`
    everyDay.set(label, (everyDay.get(label) || 0) + 1)
  }
  return {
    start: target, partial: all[0].day > target,
    days: all.map(d => ({ day: d.day, label: WEEKDAY_NAMES[isoWeekday(d.day) - 1], date: shortDate(d.day), steps: d.steps.filter(s => !s.everyDay)
      .map(s => ({ ...s, courseTitle: s.kind === 'review' ? s.label : s.courseTitle })) })),
    everyDay: [...everyDay].map(([label, n]) => (label === 'Math Facts' ? `${label} (${plural(n, 'set')})` : label)),
  }
}

// ---- A question to ask ----
// The best conversation question a passage has: a why or how question, not one
// that needs the choices or the screen. { question, answer } or null.
export function passageQuestion(content) {
  const usable = list(content?.questions).map(q => {
    const prompt = String(q?.prompt || '').replace(/\s*Tap [^.?!]*[.?!]/g, '').trim()
    if (!prompt.endsWith('?')) return null
    const why = /^why\b/i.test(prompt), how = /^how (did|do|does|can|could|was|were|might)\b/i.test(prompt)
    if (q.type === 'short_response') return { question: prompt, answer: null, rank: why || how ? 1 : 3 }
    if (!why && !how) return null
    if (q.type === 'choice') return { question: prompt, answer: list(q.choices)[q.answer] || null, rank: q.skill === 'comp.inference' ? 0 : 2 }
    if (q.type === 'find_evidence') return { question: prompt, answer: sentenceText(content.passage, [].concat(q.answer)[0]) || null, rank: 1 }
    return null
  }).filter(Boolean).sort((a, b) => a.rank - b.rank)
  if (!usable.length) return null
  const answer = String(usable[0].answer || '').replace(/\s+/g, ' ').replace(/^["“]([^"“”]*)["”]?$/, '$1').replace(/\.$/, '').trim()
  return { question: usable[0].question, answer: answer || null }
}
// passages: [{ title, content }] read this week, newest first.
export function conversationStarters({ name, report, passages = [], books = [], max = 2 }) {
  const out = []
  for (const p of passages) {
    const q = passageQuestion(p.content)
    if (q) out.push({ about: p.title, text: `Ask ${name} about “${p.title}”: ${q.question}`, answer: q.answer })
  }
  const lessons = [...list(report?.days)].reverse().flatMap(d => [...list(d.steps).filter(s => s.completed), ...list(d.extraLessons)])
  const concept = lessons.find(s => ['science', 'social'].includes(s.subject) && !/practice/.test(s.course_slug || ''))
  const more = []
  if (concept) more.push({ about: concept.title, text: `Ask ${name} to teach you “${concept.title}” from ${subjectName(concept.subject).toLowerCase()}. What was the most surprising part?`, answer: null })
  if (books.length) more.push({ about: books.at(-1).title, text: `Ask ${name} about “${books.at(-1).title}”: who was the best character, and why?`, answer: null })
  if (!out.length && passages.length) more.unshift({ about: passages[0].title, text: `Ask ${name} to tell you all about “${passages[0].title}”.`, answer: null })
  const picked = [...out.slice(0, more.length ? max - 1 : max), ...more, ...out.slice(max - 1)]
  return picked.filter((q, i) => picked.indexOf(q) === i).slice(0, max)
}

// ---- The whole page ----
// report, prev, current: shapeReport() results (prev and current may be null).
// items: review queue items of this child, newest first. runs, fluency: rows
// or null when they could not be read. plan: see nextWeekPreview().
export function buildSummary({ name, start, today = chicagoDate(), report, prev = null, current = null, items = [], runs = null, fluency = null, plan = null, passages = [], map = null }) {
  const monday = weekStart(start)
  const work = workInWeek(items, monday), books = booksInWeek(items, monday)
  const skills = new Map(list(map?.skills).map(s => [s.id, s]))
  const reading = report.reading
  const days = countDays(report)
  return {
    name, start: monday, week: weekLabel(monday), running: days.running, empty: report.empty && !work.length && !books.length,
    headline: headline({ name, report, work, books }),
    days, dayMarks: report.shownDays.map(d => ({ label: d.label, status: d.planned > 0 && !d.completed && d.skipped >= d.planned ? 'off' : d.status, completed: d.completed, planned: d.planned })),
    glance: { completed: report.totals.completed, planned: report.totals.planned, skipped: report.totals.skipped, extra: report.totals.extra, minutes: weekMinutes(report), streak: report.streak, cents: report.totals.cents },
    subjects: subjectLines(report),
    reading: {
      known: Boolean(reading), passages: reading?.passages || 0,
      proof: reading?.evidence.total ? { ...reading.evidence, text: `Found the proof on the first try ${outOfTen(reading.evidence.correct, reading.evidence.total)}.`, compare: proofCompare(reading.evidence, prev?.reading?.evidence) } : null,
      books, fluency: fluencyLine(fluency, addDays(monday, 6)),
    },
    skillsKnown: Boolean(report.skills),
    mastered: list(report.skills?.mastered).map(skillLabel), slipped: list(report.skills?.slipped).map(skillLabel),
    help: list(report.skills?.stuck).map(s => ({ id: s.id, name: skillLabel(s), correct: s.correct, attempts: s.attempts, activity: homeActivity(skills.get(s.id) || s) || DEFAULT_ACTIVITY })),
    work, waiting: waitingList({ items, runs, fluency, today }),
    next: plan ? nextWeekPreview({ start: monday, today, current: current || report, plan }) : null,
    ask: conversationStarters({ name, report, passages, books }),
  }
}

// ---- Plain text, for a message to the other parent ----
export function summaryText(s) {
  const out = [`${possessive(s.name)} week, ${s.week}`, '', s.headline]
  const block = (title, lines) => { if (lines.length) out.push('', title.toUpperCase(), ...lines.map(l => `- ${l}`)) }
  const g = s.glance
  if (g.planned || g.extra) block('At a glance', [
    `Days done: ${s.days.done} of ${s.days.school}${s.days.off ? ` (${plural(s.days.off, 'day')} off)` : ''}`,
    `Steps done: ${g.completed} of ${g.planned}${g.extra ? `, plus ${g.extra} extra` : ''}`,
    ...(g.minutes ? [`App time: about ${minutesText(g.minutes)}`] : []),
    `Streak: ${plural(g.streak, 'school day')}`, `Earned: ${centsText(g.cents)}`])
  block('By subject', s.subjects.map(l => `${l.name}: ${itemsText(l.items, 6)}${l.accuracy == null ? '' : ` (${l.accuracy}% right on the first try)`}`))
  block('Reading', readingLines(s.reading))
  block('Newly mastered', s.mastered)
  block('Slipped back', s.slipped)
  block('Where to help', s.help.map(h => `${h.name} (${h.correct} of ${h.attempts} first try). Try this: ${h.activity}`))
  block(`${possessive(s.name)} work`, s.work.map(w => `${w.kind}: ${w.title}${w.excerpt ? `. "${w.excerpt}"` : w.photos?.length ? ' (picture in the app)' : w.paper ? ' (on paper)' : ''}${w.reviewed ? [w.sticker && ` ${w.sticker}`, w.note && ` Your note: ${w.note}`].filter(Boolean).join('') : ' (not looked at yet)'}`))
  block('Waiting on you', s.waiting.map(w => w.text))
  if (s.next) {
    block(s.next.partial ? 'Still to come this week (a preview, it can change)' : 'Next week (a preview, it can change)',
      [...s.next.days.map(d => `${d.label}: ${d.steps.map(stepText).join('; ') || 'the everyday steps'}`), ...(s.next.everyDay.length ? [`Every day: ${s.next.everyDay.join(', ')}`] : [])])
  }
  block('Ask about it', s.ask.map(q => `${q.text}${q.answer ? ` (Answer: ${q.answer})` : ''}`))
  return `${out.join('\n')}\n`
}
export const stepText = s => `${s.courseTitle}: ${s.title}`
export function readingLines(r) {
  const minutes = r.books.reduce((n, b) => n + b.minutes, 0)
  return [
    ...(r.passages ? [`${plural(r.passages, 'passage')} read`] : []),
    ...(r.proof ? [`${r.proof.text} ${r.proof.compare.text}`] : []),
    ...(r.books.length ? [`${plural(r.books.length, 'book')} logged${minutes ? ` (${minutes} minutes)` : ''}: ${[...new Set(r.books.map(b => b.title))].join(', ')}`] : []),
    ...(r.fluency ? [`Fluency: ${r.fluency.text}`] : []),
  ]
}
