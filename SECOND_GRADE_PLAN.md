# Second Grade Homeschool Plan

_Written 2026-12-17. Status: approved by Steel 2026-12-17. Workstreams A to P are built on branch `claude/second-grade-plan` (see the Status column in section 9); nothing has been applied to the production database or deployed yet. SQL order: `scripts/README.md`._

A build plan for turning Home Scholar into the daily backbone of a Texas second
grader's homeschool, spring semester 2027 (January to May). Any session can pick
up a workstream from section 9. Read sections 1 to 4 first, then the workstream
you are taking.

## 1. Why, and what success looks like

One of the Ferguson kids is leaving second grade mid-year to be homeschooled.
Home Scholar already has short, Duolingo-style kid lessons, but for his age it
only drills addition and subtraction facts (plus Spanish Quest and sight words).
The app needs to grow from "math facts drill" into something that covers what a
Texas second grader should learn, in short lessons he can mostly do on his own.

Success by the end of May 2027:

- He opens the app each school day and finds a plan that is already laid out,
  takes 45 to 60 minutes, and touches math, reading and one other subject.
- Math facts stay a core daily habit: addition and subtraction within 20 are
  automatic, and he knows the 2, 5 and 10 times tables and has met the rest.
- He understands what the operations mean, because he has seen and moved
  pictures of them, not only memorized answers.
- He reads a passage a day and answers questions about it, across stories,
  nonfiction and poems.
- A parent can see in two minutes what he did this week, what he has mastered
  and where he is stuck.
- He is ready for third grade (the first STAAR year) in math and reading.

### Goals

- Cover the second grade Texas standards (TEKS) for math and reading/language
  arts in depth, and science and social studies in short units.
- Keep the Duolingo feel: bite-size lessons, a visible path, streaks, instant
  feedback, misses that come back later, rewards.
- Teach, do not just quiz. Every new idea gets a visual concept lesson before
  it gets practice sets.
- Make content cheap to add: a lesson is a JSON file and a seed row, never new
  code, once its lesson type exists.

### Non-goals

- Replacing books, paper, pencils or a parent. The app is the spine of the day,
  not the whole day (section 3).
- A general product for other families. This is built for one family.
- Grading handwriting or free writing automatically (a parent reviews it).

### Anti-goals (these would make it a failure even if it works)

- Screen time that grows past about an hour a day of app work.
- Guessing through multiple choice without reading. Question design and
  the mastery rules must make guessing slower than thinking.
- Punishing wrong answers. The existing kids rule stands: a miss shows the
  right answer and comes back later.
- Rewards that matter more than the learning (earning cents by replaying easy
  sets).

## 2. What exists today (December 2026)

| Piece | Where | Use for second grade |
|---|---|---|
| Math Facts: 20 typed answers on a keypad, misses return, misses weight the next set | `components/math/`, `lib/mathFacts.js`, course `math-facts` | Keep. Extend to facts within 20, strategies, multiplication, division |
| Counting dots on easy math | `dots: true` in `easy-math` content | The first "visual" for addition. Generalize |
| Quiz game question types: tap-picture, listen-choose, match-pairs, word-order, sight-word | `components/game/QuestionRound.jsx` | Reuse for vocabulary, grammar, sentence building |
| Visual lessons: JSON step arrays (text, image, math, quiz, widget, video) with a widget registry | `components/visual/`, `widgets/index.js` | The home for concept lessons. Needs a kid theme and kid math widgets |
| Daily plan: five fixed slots (four Math Facts sets, one Spanish Quest), in order, each pays the wallet | `scripts/daily_plan.sql`, `pages/ChildPlan.jsx` | Subjects are hard-coded in SQL and in the page. Must become configurable |
| Free choice mode (Jett) | `scripts/free_choice.sql` | Leave as is |
| Wallet: real cents, 10 for a new lesson, 5 for a replay, 50 a day | `scripts/setup_wallet.sql`, `lib/wallet.js` | Keep. Daily cap needs a decision once the plan has more slots (section 12) |
| Coins and arcade platformer | `components/game/` | Keep as the fun reward |
| Mind Quest reasoning engine: seeded item generators with levels, session and progress logic | `lib/cog/` (preview only, PR #11 open) | The pattern to copy for generated math problems. Also a ready enrichment subject |
| Per-child course assignments, parent page | `course_assignments`, `components/family/` | Extend the parent page with reports and review |
| Per-fact stats | `flashcard_progress`, `hooks/useFactStats.js` | Basis for mastery tracking |
| Browser text to speech | `lib/speech.js` | Tap-to-hear for passages and instructions |
| Content preview without Supabase | `/preview.html` | Every new lesson type must render here |

Gaps: no reading passages, no math beyond single-digit facts, no concept
teaching for kids, no writing or spelling, no science or social studies, no
notion of a skill or mastery beyond single facts, no parent reporting, and the
daily plan cannot be changed without editing SQL.

## 3. How the app fits the homeschool day

Texas asks homeschools for a real, written (visual) curriculum covering reading,
spelling, grammar, mathematics and good citizenship. There is no required
testing or reporting, and STAAR starts in third grade. Home Scholar plus the
offline list below covers all five, and this document plus the app's records
serve as the written curriculum.

A second grade homeschool day is about two to three hours of focused work.
Proposed shape:

| Block | Minutes | Where |
|---|---|---|
| Math facts warm-up | 5 | App |
| Math lesson (concept or practice) | 10 to 15 | App, sometimes with paper |
| Reading passage and questions | 10 | App |
| Word work (spelling, phonics, grammar) | 5 to 10 | App |
| Rotating: science, social studies, Spanish, Mind Quest | 10 | App |
| Mixed review (old skills coming back) | 5 | App |
| Independent or shared reading of real books | 20 to 30 | Offline, logged in app |
| Writing and handwriting (cursive starts in grade 2) | 15 | Paper, prompt from app |
| Hands-on: science activity, math with real objects, art, outside | 30+ | Offline, idea cards from app |

What the app should not try to own: handwriting, long-form reading, read-alouds
with a parent, experiments, and conversation. For those it gives prompts, logs
and printables.

## 4. What a Texas second grader learns (TEKS summary)

Summaries from memory of the TEKS, for planning. Before authoring a unit, check
the strand against the TEA text (math chapter 111.4, language arts 110.4,
science 112, social studies 113.13). Skill ids in parentheses are the ones the
skill map in section 6.1 will use.

### 4.1 Math

| Strand | Second grade expectation | Skill ids |
|---|---|---|
| Place value | Numbers to 1,200: standard, word and expanded form; compose and decompose with hundreds, tens, ones; compare and order with >, <, =; place on an open number line | `pv.*` |
| Fractions | Split shapes into 2, 4, 8 equal parts; halves, fourths, eighths; more parts means smaller parts; count parts past one whole | `frac.*` |
| Add and subtract | Facts within 20 with automaticity; add up to four two-digit numbers and subtract two-digit numbers with mental strategies and place-value algorithms; one-step and multi-step word problems within 1,000 | `facts.add.*`, `facts.sub.*`, `add2.*`, `sub2.*`, `wp.*` |
| Money | Value of a set of coins up to one dollar; cent sign, dollar sign and decimal point | `money.*` |
| Multiplication and division ideas | Model and describe equal groups joined (multiplication) and a set split into equal groups (division). Fact recall is a third grade standard | `mult.concept.*`, `div.concept.*`, stretch: `facts.mult.*` |
| Algebraic reasoning | Even and odd (pairing up to 40); 10 more, 10 less, 100 more, 100 less; unknown in any position of an addition or subtraction sentence | `alg.*` |
| Geometry | 2D shapes by sides and vertices (polygons to 12 sides); sort 3D solids (sphere, cone, cylinder, rectangular prism, cube, triangular prism); compose and decompose shapes | `geo.*` |
| Measurement | Length in standard units with rulers, yardsticks, meter sticks; estimate length; bigger unit means fewer units; area by covering a rectangle with squares; time to the minute on analog and digital clocks, a.m. and p.m. | `meas.*`, `time.*` |
| Data | Pictographs and bar graphs with intervals of one, up to four categories; answer questions and draw conclusions from them | `data.*` |
| Financial literacy | Saving and spending, deposits and withdrawals, borrowing and lending, producers and consumers | `fin.*` (the wallet is a natural teaching tool) |

Steel's ask goes past grade level in one place: multiplication facts. Plan:
equal groups and arrays first (grade 2 standard), then skip counting, then
facts for 2, 5 and 10, then 3, 4 and the rest as a stretch into third grade.
Division is taught as the inverse through fact families, concept first.

### 4.2 Reading and language arts

| Strand | Second grade expectation | Skill ids |
|---|---|---|
| Phonics and decoding | Multisyllable words; vowel teams; r-controlled vowels; silent e; open, closed and final stable syllables; compound words, contractions, abbreviations; prefixes un-, re-, dis-; endings -s, -es, -ed, -ing, -er, -est | `phon.*` |
| Spelling | Spell words with the patterns above; high-frequency words | `spell.*` |
| Vocabulary | Meaning from context; prefixes and suffixes; synonyms, antonyms, idioms, homographs; alphabetical order and dictionary use | `vocab.*` |
| Fluency | Read grade-level text with accuracy, a good pace and expression. A common end-of-year benchmark is about 90 to 100 words correct per minute | `flu.*` |
| Comprehension | Predict, ask questions, make inferences with evidence, find key ideas, picture the text, connect, retell and paraphrase in order, notice when meaning breaks | `comp.*` |
| Literary texts | Theme; characters' traits inside and out; plot with problem and resolution; setting; fables, folktales, fairy tales; poetry (rhyme, rhythm, repetition); drama | `lit.*` |
| Informational texts | Central idea and supporting details; text features (headings, captions, diagrams); order and cause and effect; persuasive text (what the author wants you to think or do) | `info.*` |
| Author's purpose and craft | Why the author wrote it; first and third person; descriptive and figurative language | `craft.*` |
| Writing | Plan, draft, revise, edit, publish; stories, informational pieces, letters and thank-you notes | `write.*` |
| Conventions | Complete sentences with subject-verb agreement; past, present, future tense; nouns (singular, plural, common, proper), adjectives, adverbs, prepositions, pronouns, conjunctions; capitals for months, days, letter greetings; end marks, apostrophes in contractions, commas in a series and in dates | `gram.*` |
| Handwriting | Form all cursive letters | offline |
| Research | Ask questions, gather from sources, present | project cards |

### 4.3 Science (short units)

- Matter: classify by physical properties; changes from heating, cooling,
  cutting, folding; combining materials to build something.
- Force, motion and energy: pushes and pulls of different strength; sound comes
  from vibration.
- Earth and space: the Sun, Moon and stars; rocks by size, texture and color;
  bodies of water; wind and water shape the land; measuring weather; severe
  weather; natural resources and conservation.
- Organisms and environments: how weather and seasons affect living things;
  food chains; plant and animal body parts that help them survive; life cycles.

### 4.4 Social studies (short units, includes "good citizenship")

- History: historical figures and holidays; timelines; past, present, future.
- Geography: map parts (title, compass rose, legend); continents and oceans;
  landforms; locating Texas, the United States, Canada, Mexico.
- Economics: producers and consumers, goods and services, scarcity, earning,
  saving and spending.
- Government and citizenship: what government does; mayor, governor, president;
  traits of good citizens; symbols and pledges (United States and Texas flags,
  the Alamo, the Liberty Bell, the Statue of Liberty).

### 4.5 Already in the app or optional

Spanish (Spanish Quest, Easy Spanish), reasoning (Mind Quest), typing practice
(new, optional, pairs with spelling), music (Harmony audio is adult level).

## 5. Semester scope and sequence (18 weeks)

Assumes a January start mid-way through second grade. Week 1 includes placement
checks (section 7.9) so the starting point can move. Math facts run daily all
semester. Reading passages run daily and rotate genre.

The week that carries it (the default plan, `scripts/daily_plan_v2.sql`, about
40 to 50 minutes a day in the app):

| | Mon | Tue | Wed | Thu | Fri |
|---|---|---|---|---|---|
| Math Facts | 4 sets | 4 sets | 4 sets | 4 sets | 4 sets |
| Math idea lesson | yes | | yes | yes | yes |
| Math Practice | yes | yes | yes | yes | yes |
| Reading | Detective | passage | Detective | passage | Detective |
| Words | Word Work | Grammar | Word Work | | Grammar |
| Writing | | yes | | yes | |
| Explore | Science | Science | Social Studies | Social Studies | enrichment |

Reading Detective ends after about five weeks; then a passage every day, with a
five day chapter story after every fifth passage. The lesson order inside each
course (`src/lib/planOrder.js`) follows the table below; idea lessons run up to
four weeks ahead of it in the second half, so there is time to practice. In
December 2026 the first version of the week (Math Practice twice, Writing once)
left area, fractions, solid shapes, opinion writing, poems and letters out;
`tests/plan-pace.test.js` now walks the semester and fails if any skill is
missed. Times tables facts are the exception: a parent adds them when he is
ready (6.3).

| Weeks | Math focus | Reading and language focus | Rotating units |
|---|---|---|---|
| 1 to 2 | Placement. Add and subtract strategies within 20 with visuals (make ten, doubles, fact families). Place value to 200 | Placement. Stories: characters, setting, problem and solution. Vowel teams. Complete sentences | Science: matter |
| 3 to 4 | Place value to 1,200, expanded form, compare and order, 10 and 100 more or less | Retelling in order, key details. R-controlled vowels. Nouns, capitals | Social studies: maps and geography |
| 5 to 6 | Two-digit addition with regrouping (blocks, then number line, then written) | Informational text: central idea, text features. Silent e and syllables. Verbs and tense | Science: force, motion, sound |
| 7 to 8 | Two-digit subtraction with regrouping. Word problems, one step, unknown in any place | Inference with evidence. Compound words, contractions. End marks, apostrophes | Social studies: citizens and government |
| 9 to 10 | Multiplication ideas: equal groups, arrays, repeated addition, skip counting by 2, 5, 10. Even and odd | Fables and folktales: theme and lesson. Prefixes and endings. Adjectives and adverbs | Science: Earth and space, weather |
| 11 to 12 | Facts for 2, 5, 10. Division ideas: sharing and grouping. Multi-step word problems | Poetry and drama. Synonyms, antonyms, context clues. Commas | Social studies: history, timelines |
| 13 to 14 | Time to the minute. Money to one dollar | Persuasive text, author's purpose. Multisyllable words. Letters and thank-you notes | Science: organisms, food chains |
| 15 to 16 | Length and measurement, area with squares. Geometry: 2D and 3D shapes | Compare two texts on a topic. Homographs, idioms. Informational writing | Social studies: economics (ties to the wallet) |
| 17 to 18 | Fractions: halves, fourths, eighths. Graphs and data. Three- and four-addend sums. Review, then third grade preview (more multiplication facts) | Research mini project. Review. Fluency check | Science: life cycles. Year-end showcase |

## 6. Platform pieces to build

### 6.1 Skill map and mastery

Today the app knows lessons and single facts. It needs to know skills.

- `public/content/skills/grade2.json`: a list of skills, each with an id (as in
  section 4), a kid-facing name, subject, strand, TEKS reference, prerequisite
  ids, and the lessons or generators that teach and practice it.
- `skill_progress` table per child profile: skill id, state (`locked`,
  `learning`, `practicing`, `mastered`), correct and attempt counts, last
  practiced, next review date.
- Mastery rule (starting proposal, a pure function in `src/lib/` with tests):
  a skill is mastered after three sessions on different days at 85 percent or
  better first-try accuracy. It comes back for review after 3, 7, 21 and 60
  days. Missing a review moves it back to practicing.
- Facts keep their per-fact stats in `flashcard_progress`. A fact is "fast"
  when answered right in under about 4 seconds on three different days. The
  fact grid (6.2) shows this.

### 6.2 The path (the Duolingo feel)

- A kid home screen that shows a path per subject: a winding row of skill
  nodes, each locked, open, in practice or mastered (with a crown or star).
  The next node is big and obvious.
- Day streak with a "school days only" rule so weekends do not break it.
- A math fact grid (the addition table, later the times table) where each
  square fills in as that fact becomes fast. Kids like filling a grid.
- Weekly quest: for example "read 5 passages and master 2 skills".
- Existing rewards stay: wallet cents, coins, arcade. No hearts or lives, since
  those punish misses.

### 6.3 Configurable daily plan

Replace the hard-coded "four Math Facts and one Spanish" plan.

- `daily_plan_templates`: per child, an ordered list of slots. Each slot names
  a subject and a rule: `fact_warmup`, `next_lesson` in a course or path,
  `review` (skills due for review), `rotate` among listed courses by weekday,
  or `offline` (a card the parent ticks off: reading log, writing, hands-on).
- `daily_plan()` builds the day from the template and the child's progress
  instead of naming courses in SQL. `ChildPlan.jsx` reads subjects and titles
  from the returned rows instead of the `subjects` array and slot numbers.
- Keep what works: the plan is fixed when first opened that day, slots unlock
  in order (parent setting to allow any order), each finished slot pays once.
- Parent page gets a simple template editor and a "today only" override
  (skip a slot, swap a lesson, mark a sick day).
- A slot can be marked "free" (any time today; later steps do not wait), and a
  "once" slot stays until its lesson is finished. The placement check is both.
- Times Tables is never planned by default: when adding and taking away to 20
  are mastered, the parent page offers to swap one Math Facts set for it.
- Wallet: the 50 cent cap and 10 cent award assume five slots. Do not change
  award rules without Steel's decision (section 12).

### 6.4 Kid lesson shell

One full-screen, kid-themed frame shared by all kid lesson types: progress bar,
big tap targets, tap-to-hear on any instruction, a consistent "check" and
"next" rhythm, the celebration and wallet banner at the end. `QuizGame` and
`MathPractice` already have most of this; pull it into one shell so new types
get it for free.

## 7. Learning features to build

### 7.1 Math facts (extend the existing core)

- Facts within 20 (TEKS asks for 20, the app stops at 9 + 9, which already
  reaches sums to 18; add the teen-plus-one-digit facts and their subtractions).
- Strategy sets instead of only random sets: plus 0 and 1, doubles, near
  doubles, make ten, plus 9, plus 10, fact families. Each strategy has a short
  visual intro (7.2), then its own practice set.
- Multiplication and division in `lib/mathFacts.js`: `operation:
  "multiplication"` with a `tables: [2, 5, 10]` option, and division as the
  inverse. Same session rules.
- Optional gentle timing: a quiet per-fact timer feeds the "fast" measure. No
  countdown clock on screen by default (parent setting), since timers stress
  some kids.
- Fact family triangles and missing-number facts (`7 + _ = 12`) as question
  forms, which covers the algebraic reasoning standard.

### 7.2 Math visuals and manipulatives

Kid widgets registered in the widget registry, usable inside concept lessons
and as hints inside practice. Each is driven only by JSON props. Build them as
SVG so they scale and print.

Addition:
- Ten frames with two colors of counters; drag counters to "make ten".
- Number line with hops: jump forward by tens, then ones.
- Base-ten blocks: combine ones, and when there are ten, they snap into a rod
  (regrouping you can watch). Same for ten rods into a hundred flat.
- Number bonds (part, part, whole).

Subtraction:
- Take away: counters crossed out or dragged off.
- Hop back on the number line, and "count up" from the smaller number to show
  subtraction as difference.
- Comparison bars: two bars side by side, the gap is the answer.
- Base-ten blocks with unbundling: break a rod into ten ones to subtract.

Multiplication:
- Equal groups: plates with the same number of objects; tap to add a group.
- Arrays: rows and columns with sliders; turning the array shows 3 x 4 and
  4 x 3 are the same.
- Repeated addition written under the groups (4 + 4 + 4).
- Skip counting hops on a number line and on a hundred chart.
- The times table grid that lights up as an array grows.

Division:
- Fair sharing: deal objects one at a time onto plates.
- Grouping: circle groups of a given size and count the groups.
- Arrays read backward: 12 in 3 rows, how many in each row.
- Fact family triangle linking the multiplication and division facts.

Other strands (later phases): place value chart, hundred and thousand chart,
open number line for ordering, analog clock with draggable hands plus a digital
readout, coin tray with real-looking generic coins, ruler that measures
on-screen objects, square tiles for area, shape builder and sorter, fraction
circles and bars that cut into 2, 4, 8, pictograph and bar graph builder.

Each concept lesson follows concrete, then picture, then symbols: watch it,
do it with the widget, then answer with numbers only.

### 7.3 Generated math practice (beyond facts)

Copy the Mind Quest pattern (`lib/cog/`): an item is a pure function of skill,
level and seed, with unit tests. New folder `src/lib/mathgen/` with a generator
per skill: place value, compare, two-digit add and subtract with and without
regrouping, missing numbers, skip counting, even and odd, time, money, word
problems from templates (names, objects and numbers vary; the structure tags
which operation and where the unknown sits).

New lesson type `skill_practice`: `{ "type": "skill_practice", "skill":
"add2.regroup", "level": 2, "questions": 10 }`. Answer by keypad, by choice or
by widget (set the clock, drop the coins). Misses return, as in Math Facts. A
wrong answer can open the matching visual as a hint.

Word problems are read on screen with tap-to-hear, so weak reading does not
block math.

### 7.4 Reading comprehension

New lesson type `reading_passage`.

```json
{
  "type": "reading_passage",
  "title": "The Fox and the Crow",
  "genre": "fable",
  "lexile_estimate": 480,
  "word_count": 180,
  "skills": ["lit.theme", "comp.inference"],
  "passage": [{ "id": "p1", "text": "..." }, { "id": "p2", "text": "..." }],
  "glossary": { "flattered": "said nice things to get something" },
  "questions": [
    { "type": "choice", "skill": "comp.key_details", "prompt": "...", "choices": ["..."], "answer": 1, "evidence": "p2" },
    { "type": "find_evidence", "skill": "comp.inference", "prompt": "Tap the sentence that shows the crow was proud." , "answer": "p2.s3" },
    { "type": "sequence", "skill": "comp.retell", "items": ["..."] },
    { "type": "vocab_context", "skill": "vocab.context", "word": "flattered", "choices": ["..."], "answer": 0 },
    { "type": "short_response", "skill": "lit.theme", "prompt": "What lesson does this story teach?" }
  ]
}
```

Behavior:
- Passage first, on its own screen, with a "I finished reading" button that is
  disabled for a few seconds so it cannot be skipped. The passage stays one tap
  away during questions (the standard asks kids to look back for evidence).
- No read-aloud. Only glossary (hard) words are underlined and tappable; a tap
  plays that word and shows its short meaning.
- Because he tends to imagine facts, every passage has at least one
  `find_evidence` question and one `in_text` question ("Does the text say
  this? Yes / No / It does not say"), and wrong choices include things that
  sound true but are not in the passage.
- A wrong choice does not just reveal the answer: it highlights the paragraph
  holding the evidence and lets him try again once.
- `short_response` is typed or spoken, saved, and sent to the parent review
  queue (8.2). It never blocks finishing.
- Genres rotate: realistic stories, fables and folktales, informational
  (science and social studies topics, which doubles as content teaching),
  poems, short plays, persuasive pieces, how-to texts, paired passages.
- Level: start around 400L to 550L and 120 to 200 words, rising to 550L to
  650L and 250 to 350 words by May. Passages are original, written for this
  app (no copyrighted text).
- Target library: 90 passages for the semester (one per school day), built in
  batches of 10.

Fluency (later): a one-minute read-aloud of a passage with a parent tapping
missed words, giving words correct per minute, charted over time.

Reading log: a quick form for real books read offline (title, minutes, a star
rating, one sentence about it). Counts toward the weekly quest.

### 7.5 Word work: phonics, spelling, vocabulary

- Spelling: hear a word (and a sentence using it), type it on an on-screen
  keyboard. Lists follow the phonics pattern of the week plus high-frequency
  words. Misses return. Reuses the Math Facts session logic with words as cards.
- Word building: letter and syllable tiles to assemble words; sort words by
  pattern (ai / ay, ar / or / er).
- Word parts: add un-, re-, dis-, -ed, -ing, -er, -est and pick the meaning.
- Vocabulary: synonyms and antonyms match-pairs (existing question type),
  context clue questions, homographs, alphabetical order.
- Sight words: the existing course already covers the Dolch second grade list.

### 7.6 Grammar and writing

- Grammar rounds using existing question types plus two new ones: "fix the
  sentence" (tap what is wrong: capital, end mark, verb) and "sort the words"
  (nouns, verbs, adjectives). `word-order` already builds sentences.
- Writing prompts: a daily or weekly prompt with a picture or story starter
  and a simple planner (first, next, last). He writes on paper or types; either
  way he marks it done and a parent reviews it. A short checklist he ticks
  himself (capitals, end marks, makes sense).
- Letters and thank-you notes as real tasks (grandparents get mail).
- Printable handwriting and cursive sheets generated from the week's spelling
  words (9, workstream K).

### 7.7 Science and social studies

Short units of four to six kid visual lessons each: a few screens of pictures
and simple text with tap-to-hear, a widget or two (food chain builder, map with
compass rose, timeline, weather chart, sort by property), a five-question quiz,
and one hands-on activity card for a parent (materials from around the house,
ten-minute setup). Informational reading passages on the same topic are
scheduled in the same weeks, so reading time reinforces the unit.

### 7.8 Enrichment

- Spanish: keep Spanish Quest in the rotation; more lessons as time allows.
- Mind Quest: finish wiring it as a lesson type; the foundation band fits.
- Typing: home row drills, later typing the spelling words.
- Financial literacy: short lessons that use his real wallet (save toward a
  goal, deposit and withdrawal vocabulary).
- Audio stories: the family already has a text-to-speech audio pipeline;
  listening comprehension stories with questions are a cheap addition.

### 7.9 Placement and checkpoints

- Week 1 placement: short adaptive checks for facts, place value, two-digit
  add and subtract, a reading passage ladder (find the level where he answers
  about 80 percent), and a spelling inventory. Results set skill states and the
  starting reading level.
- A checkpoint every six weeks reusing the same generators, with a simple
  one-page parent summary.

## 8. Parent tools

### 8.1 Dashboard and reports

- Today: which slots are done, minutes spent, anything he struggled with.
- Week: lessons finished per subject, skills mastered, fact grid, reading
  level, streak. One screen, printable.
- By standard: the skill map as a checklist with mastered, in progress, not
  started. This is the "are we covering second grade" view.
- A records export (dates, subjects, lessons, a few work samples). Texas does
  not require it, but it is useful if he returns to school.

### 8.2 Review queue

Short responses, writing pieces and reading-log entries land in a queue. A
parent reads, leaves a sticker or a note, optionally marks a skill as shown.
Later option: an AI first-pass comment the parent can accept or edit.

### 8.3 Control

- Plan template editor and per-day overrides (6.3).
- Settings per child: read-aloud on or off, timer on or off, daily app time
  budget with a friendly stop screen, any-order plan.
- Teaching notes: each concept lesson has a short "how to help" note for the
  parent (what the idea is, a way to show it with real objects, common slips).

## 9. Workstreams and order

Phases are ordered by what he needs first in January. Each workstream gets its
own short spec and plan when a session picks it up, and follows the repo rules
in `CLAUDE.md` (build and lint pass, renders in `/preview.html`, unknown types
degrade gracefully, README status updated). Open a PR per workstream; check
open PRs and branches first so two sessions do not take the same one.

| Phase | Id | Workstream | Depends on | Size | Status |
|---|---|---|---|---|---|
| 1 (before January start) | A | `reading_passage` lesson type, preview support, first 10 passages, content validator test | none | L | built, 90 passages (course `reading-2`) |
| 1 | B | Math facts: within 20, strategy sets, fact grid, missing-number form | none | M | built (`math-strategies`, `times-tables`, fact grid) |
| 1 | C | Kid visual lessons: kid theme for the visual player, widgets for ten frame, number line, base-ten blocks, number bonds; concept lessons for addition and subtraction | none | L | built (`math-ideas` 1 to 17, `docs/KID_WIDGETS.md`) |
| 1 | D | Configurable daily plan and updated `ChildPlan` | none (wallet decision in section 12) | M | built (`scripts/daily_plan_v2.sql`) |
| 2 | E | Skill map file, `skill_progress`, mastery function, path screen | D | L | built (`docs/SKILLS.md`, `/path`) |
| 2 | F | `mathgen` engine and `skill_practice` type: place value, two-digit add and subtract, word problems | C for hints | L | built (`math-practice`, 50 sets) |
| 2 | G | Multiplication and division: equal groups, array, sharing widgets; concept lessons; facts for 2, 5, 10, then the rest | B, C | L | built inside B and C (widgets, concept lessons, `times-tables`) |
| 2 | H | Spelling and word work | A's shell work | M | built (`word-work-2`, 36 lessons) |
| 3 | I | Grammar rounds and writing prompts with the review queue | none | M | built (`grammar-2`, `writing-2`, review queue) |
| 3 | J | Time, money, measurement, geometry, fractions, data: widgets, generators, lessons | C, F | XL (split by strand) | built (`math-ideas` 18 to 52, ten widgets) |
| 3 | K | Parent dashboard, reports, settings, printables | E | L | built (`docs/PARENT_GUIDE.md`); printables not built |
| 4 | L | Science units (four) and social studies units (four) | C | L, mostly content | built (`science-2`, `social-2`, 20 lessons each) |
| 4 | M | Placement checks and six-week checkpoints | E, F, A | M | built (course `checkups`) |
| 4 | N | Reading log, fluency check, streaks and weekly quests | E | M | built (streak, quest, badges, reading log, fluency check) |
| 5 | O | Enrichment: Mind Quest wiring, typing, financial literacy, audio stories | varies | M each | built (`mind-quest`, `typing-1`, `money-smart`); audio stories not built |
| ongoing | P | Content: 10 passages every two weeks, concept lessons ahead of the scope and sequence | A, C | steady | passages 1 to 90 written; ongoing |

Minimum to start school in January: A, B, C and D. Until E lands, courses and
the daily plan template stand in for the path.

## 10. Content authoring rules

- Passages and lessons are original. No copyrighted text, characters or art.
- Every question carries a `skill` id from the skill map, so reports work.
- Reading questions: at most half are plain recall. Each passage has at least
  one inference or evidence question and one vocabulary question. Wrong choices
  are plausible and about the same length as the right one. The right answer's
  position varies.
- Second grade voice: short sentences, concrete nouns, a little humor. Topics
  he cares about (ask him: animals, space, sports, building, whatever it is).
- Tap-to-hear on every instruction. Reading is required only where reading is
  the skill being practiced.
- One idea per screen in concept lessons. Show, then let him do, then ask.
- No em dashes anywhere (house rule).
- A content test (like `tests/jett-content.test.js`) validates every JSON:
  schema, skill ids exist, answers in range, evidence ids exist, word counts
  and level in the declared band.
- Family values check: a parent skims each batch of passages before it ships.

## 11. Approaches considered

1. **Authored JSON content plus seeded generators, all inside Home Scholar
   (chosen).** Reading passages, concept lessons and units are JSON files
   written by Claude sessions and reviewed by a parent; number practice comes
   from generators. Fits how the app already works (git push publishes), works
   offline in the fixture, costs nothing to run, and a parent can read every
   word before he sees it. Cost: content takes steady authoring effort.
2. **Generate lessons live with an AI model.** Endless fresh passages and
   problems matched to his level and interests. Costs money per use, needs a
   server function and safety review of what a child sees unsupervised, and
   quality varies. Better as a later add-on in narrow places: a first-pass
   comment on his writing, or a parent-triggered "make me five more passages
   about sharks" that lands in the repo for review like any other content.
3. **Use an outside curriculum for teaching and Home Scholar only for drills.**
   Least building, and a good fallback for any subject this plan is slow to
   reach. But it splits the day across tools, loses the single plan, wallet
   and reports, and does not give the visuals Steel asked for. A printed math
   or phonics workbook alongside the app is still a fine idea.

## 12. Decisions

Steel's answers (2026-12-17):

1. **Wallet.** No change to the rules (10 cents new, 5 replay, 50 a day). For
   now only the Math Facts slots of the daily plan pay. Every other slot is
   unpaid. The plan template carries a `paid` flag per slot so this can change.
   (Round 4: a Times Tables slot a parent swaps in for a Math Facts set may
   pay too, since times tables are math facts. Steel to confirm.)
2. **Reading starting point.** About on grade level. His known weak spot: he
   sometimes imagines facts instead of finding them in the text. So passages
   lean hard on evidence: "tap the sentence that proves it", "is this in the
   text, or not in the text?", and wrong choices that sound sensible but are
   not in the passage. A wrong answer sends him back to the text.
3. **No read-aloud, ever.** He does the reading. Only words marked as hard in a
   passage's glossary are tappable, and tapping one plays the word and shows a
   short meaning. Nothing else in a passage speaks. (Instructions in non-reading
   subjects, such as math word problems, may still have tap-to-hear.)
4. **Build all of it.** Every workstream in section 9.

Defaults in use until Steel says otherwise:

- App time target 45 to 60 minutes a day.
- Hidden timing on facts, no visible countdown.
- Multiplication: concepts in weeks 9 to 10, facts for 2, 5, 10 by week 12,
  the rest introduced but not expected to be fast by May.
- Writing is on paper first, marked done in the app.
- A parent skims each content batch before it ships.
- The daily plan keeps its four paid Math Facts sets, then adds unpaid slots.

## 13. For sessions building from this plan

- Read `CLAUDE.md` first. Its rules for kids UI and lesson types apply.
- Take one workstream from section 9. Check open PRs and branches. Write a
  short spec for it, get Steel's yes, then build test-first where there is
  logic (generators, mastery, plan building).
- When a workstream ships, tick it here (add a Status column value) and update
  the README Status section.
- If the plan turns out wrong somewhere, change this file in the same PR and
  say why.
