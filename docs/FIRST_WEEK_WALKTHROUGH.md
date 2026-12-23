# The first ten school days, played before Rush plays them

December 2026. Every step the default plan serves in the first two school
weeks was played start to finish by touch in a real browser: iPad on its side
(1024x768), iPad upright (768x1024), and a phone (390x844), with wrong answers
on purpose, Next tapped too early, the look-back opened, the iPad turned in
the middle, and three lessons left part way and reopened. Every screen was
photographed and looked at, and the content files were read line by line.
No child was involved: the times below are estimates.

## Play it again

```
PORT=5205 node tests/profiles-serve.mjs &
node scripts/first_weeks.mjs 10                                             # what the plan serves, day by day
BASE_URL=http://127.0.0.1:5205 node tests/walkthrough-lesson.mjs            # every lesson of the ten days, one by one
BASE_URL=http://127.0.0.1:5205 node tests/walkthrough-lesson.mjs math-ideas/lesson_07
SIZE=portrait BASE_URL=http://127.0.0.1:5205 node tests/walkthrough-lesson.mjs
BASE_URL=http://127.0.0.1:5205 node tests/walkthrough-weeks.mjs 10          # the whole plan in the real app
```

`SCREENSHOT_DIR` keeps the pictures. The lesson script plays any lesson of
these types (one player per type in `tests/walkthrough-lib.mjs`) and lists
small buttons, low contrast, text off the side, hidden buttons, missing help
and page errors. Both scripts exit 1 when something cannot be finished.

## What the ten days held

This is the plan as it was played. Round 4 (December 23) changed the week: Math
Practice every day, Writing twice, and the lesson order (`src/lib/planOrder.js`).
`node scripts/first_weeks.mjs 10` prints the current ten days; the lessons they
bring in new were played the same way (Math Ideas 10 and 18 to 21, Math
Practice 2, 3 and 18, Math Strategies, Writing 38, a science and a social
studies round).

| Day | Math | Reading | Words | Explore |
|---|---|---|---|---|
| 1 Mon | Math Ideas 1 | Reading Detective 1 | Word Work 1 | Science 1 |
| 2 Tue | Math Practice 1 | Reading 1 | Grammar Ideas 1 | Science 2 |
| 3 Wed | Math Ideas 2 | Reading Detective 2 | Word Work 2 | Social Studies 1 |
| 4 Thu | Math Practice 2 | Reading 2 | Writing 37 | Social Studies 2 |
| 5 Fri | Math Ideas 3 | Reading Detective 3 | Grammar Ideas 2 | Mind Quest 1 |
| 6 Mon | Math Ideas 4 | Reading Detective 4 | Word Work 3 | Science practice 1 |
| 7 Tue | Math Practice 3 | Reading 3 | Grammar Ideas 6 | Science 3 |
| 8 Wed | Math Ideas 5 | Reading Detective 5 | Word Work 4 | Social practice 1 |
| 9 Thu | Math Practice 4 | Reading 4 | Writing 1 | Social Studies 3 |
| 10 Fri | Math Ideas 6 | Reading Detective 6 | Grammar 1 | Typing 1 |

Day 1 starts with the Getting Started Check-up. Every day also has Math Facts
1, 2, 3, 3, the book log and the handwriting card. A review step joins once a
skill is due; the offline fixture never has one, so it was not played.

## Defects found

Blocks: he could not go on, or could not see how. Wrong: untrue, unfair or
lost work. Rough: he would get through, annoyed.

| Where | What was wrong | Severity | Fixed in |
|---|---|---|---|
| Every kid lesson with a typed number, iPad on its side (Math Ideas 1 to 6, Social Studies 3) | The ✓ key sat under the Next bar | Blocks | `KidStep.jsx`, `KidLessonPlayer.jsx`: question and keypad side by side |
| Math Practice 1, 2, 4 and the check-up's adding and taking away, iPad on its side | Bottom row of the keypad (⌫ 0 ✓) cut off by the screen edge | Blocks | `skill/Inputs.jsx`, `SkillPractice.jsx` |
| Math Ideas 4 and 5, iPad on its side | "Trade 10 ones for 1 ten" and "+ ten" hidden under the Next bar | Blocks | `BaseTenBlocks.jsx` |
| Typing 1 | Start focused the text box after the tap, which an iPad ignores, so its keyboard would not open | Blocks (without a real keyboard) | `TypingPractice.jsx`; needs one try on the real iPad |
| Typed clock times (check-up, later practice) | "1 0 5" for 1:05 became 10:5_ with a dead ✓ (also 1:00 to 1:29) | Blocks | `skill/Inputs.jsx` |
| Check-up reading part | Questions opened scrolled down from the passage, with the question off the screen | Blocks | `Checkpoint.jsx` |
| Kid lessons | A step opened scrolled to where the last one was, cutting off its question | Rough | `KidLessonPlayer.jsx` |
| Kid lessons | A lesson counted only after All done; closing the app on "You did it!" lost it. A failed save was hidden and the lesson closed as if done | Wrong | `KidLessonPlayer.jsx`, `Lesson.jsx`: saves at Finish, says so when it fails |
| Kid lessons | Leaving part way kept the step but forgot his answers, so mastery was reported from the last few questions only, and finished steps locked again | Wrong | `KidLessonPlayer.jsx` |
| Writing | Leaving or closing the app lost the plan and everything typed | Wrong | `WritingPrompt.jsx`: kept on the device until he finishes |
| 70 quiz steps, 15 number steps | A wrong answer said only "Not quite. Try again!" | Wrong | A hint on each, `KidStep.jsx` |
| Reading 1 to 4, "Does the text say this?" | After a miss it said "The answer is in the yellow part" even when the answer is that the text does not say it, which teaches the opposite | Wrong | `ReadingPassage.jsx` |
| Reading 1 and 3, put in order | After a miss the order just vanished; the message was below the screen | Wrong | `ReadingPassage.jsx` |
| Reading Detective 1, 4, 5 | Five questions about a text that was not on the screen | Wrong | Text added to each |
| Social Studies 2 | Two questions about a map that was not on the screen | Wrong | Reworded to stand alone |
| Reading 2, question 3 | "How does an armadillo find its food?" also fits "They also dig for food" | Wrong | Reworded |
| Reading 3, question 2 | "The lion laughed so hard..." also proves it, but was marked wrong | Wrong | Both accepted |
| Reading 4, question 2 | "Nora made a shadow cat": No and It does not say were both fair | Wrong | Reworded (the wobbly animal was a dog) |
| Reading 40 (check-up), question 1 | "A bandit is stealing our marshmallows!" also gives the clue | Wrong | Both accepted |
| Reading Detective | Tapping Next too early read the hint out loud | Wrong (rule) | `KidLessonPlayer.jsx` |
| Grammar Ideas | The speaker read the question and choices to him | Wrong (rule) | Speaker left off grammar questions |
| Quiz game intro | An em dash | Wrong (rule) | `QuizGame.jsx` |
| Map lessons | "That is the title. Try again!" hidden under the Next bar; after tapping the legend it said ". Yes!" | Wrong | `MapExplorer.jsx`, `mapExplorer.js` |
| Proof finder | Feedback hidden under the Next bar; a wrong sentence jumped onto its own line and moved the text | Wrong | `ProofFinder.jsx`, `ShortText.jsx` |
| Kid lessons | The too-early hint stayed up and printed over the feedback | Rough | `KidLessonPlayer.jsx` |
| Grammar sorting | "Where does the The big truck. go?" | Wrong | `SortBins.jsx` |
| Story problems (check-up) | "1 are red", "How many books are in the shelf?" | Wrong | `wpAddSub.js`, with a test |
| Word Work, ABC order | The words were sometimes dealt already in order | Rough | `Activities.jsx` |
| Number line 0 to 20 | 18, 19 and 20 were off the side | Rough | `NumberLine.jsx` |
| Quiz games | Next sometimes below the screen after an answer; matching with a slip said "Here is the answer." and gave none | Rough | `questions/shared.jsx` |
| Quiz games | "Not that one. Try again!" gave no help | Rough | `PickOne.jsx` (sends him back to the question) |
| Many | Buttons under 44 px (legend, hear how, exit in games, writing prompt) and pale text (locked Next, lesson titles, blue and green buttons, next typing line) | Rough | In each component |
| My path | Pale white-on-green unit titles | Rough | `index.css` |
| Glossary words in passages | The tap target is one line of text, about 33 px high | Rough | Not fixed: `PassageText.jsx` belongs to another change |

Generated math was checked with an independent solver: every skill and level
the ten days use, 1,000 seeds each, no wrong key.

## Time per lesson (estimate)

Model: 80 new words a minute, 4 to 15 seconds of thinking per answer, about a
second per tap, one answer in three wrong.

| Lesson | Minutes |
|---|---|
| Getting Started Check-up, five parts | 32 |
| Math Facts, each set | 3.3 |
| Math Ideas 1 to 6 | 4.8, 5.0, 4.9, 5.6, 6.6, 4.5 |
| Math Practice 1 to 4 | 3.8, 4.3, 3.7, 4.0 |
| Reading Detective 1 to 6 | 8.6, 8.5, 7.0, 7.1, 7.2, 6.7 |
| Reading 1 to 4 | 7.5, 7.2, 7.0, 7.3 |
| Word Work 1 to 4 | 7.8, 6.2, 6.4, 5.9 |
| Grammar Ideas 1, 2, 6; Grammar 1 | 3.8, 3.9, 3.7; 6.0 |
| Science 1 to 3 (without doing the home activity) | 7.7, 8.2, 8.3 |
| Social Studies 1 to 3 | 5.4, 6.4, 5.2 |
| Science practice 1, Social practice 1 | 5.2, 5.8 |
| Writing 37 and 1 | 8 to 10, mostly writing |
| Mind Quest 1, Typing 1 | 5.9, 2.6 |

## Left for Steel

1. **Day 1 is long, but the check-up no longer blocks it** (fixed in round 4).
   The check-up takes about 32 minutes. It can now be done at any time of the
   day, a part at a time, and the other steps open without it. If it is skipped
   it comes back the next day until it is finished.
2. **Speakers in math, science and social studies.** The 🔊 button there reads
   the question when tapped, which plan decision 3 allows. Say so if you want
   it gone there too.
3. **Two meanings of 🪙.** On the plan it means money; in grammar and practice
   rounds it means arcade coins. (Fixed: arcade points now show as 💎.)
4. **Leaving in the middle** of a Math Facts set, a practice set, a passage or
   Word Work started that one over (3 to 8 minutes of work). Fixed since: they
   go on from the same question the same day (`src/lib/lessonMemory.js`,
   `tests/resume-browser.mjs`; passages in `tests/reading-coach-browser.mjs`).
