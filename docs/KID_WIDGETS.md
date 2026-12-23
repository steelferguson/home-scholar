# Kid math widgets and the kid lesson theme

Hands-on SVG widgets for second grade concept lessons (workstream C of
`SECOND_GRADE_PLAN.md`). Every widget is driven only by JSON props, works by
touch on a phone, and has a pure logic module next to it with tests in
`tests/kid-widgets.test.js`.

Code lives in `src/components/visual/widgets/kids/`:

| File | What it is |
|---|---|
| `TenFrame.jsx` + `tenFrame.js` (and so on) | Component + pure logic for each widget |
| `goals.js` | The goal contract: which goals each widget supports, `isGated`, `checkGoal`, `validateWidget` |
| `tap.js` | Touch-first tap handling for SVG shapes, kid colors |
| `ui.jsx` | Shared shapes (`Item`), `KidButton`, `Stepper`, `Sentence` |

## The kid theme

A visual lesson whose JSON has `"theme": "kid"` plays full screen in
`KidLessonPlayer` instead of the adult card layout. Adult lessons (no
`theme`) render exactly as before. The lesson type stays `visual`, so no
schema change is needed.

- One step per screen, big type, a progress bar, an exit button, a Back
  button and a big Next button. The last step's button reads Finish and
  leads to a celebration screen (confetti, "You did it!", All done).
  All done marks the lesson complete, then calls `onExit`.
- Any step may carry `"say"`: a speaker button reads that text aloud in
  English (`speakEnglish` in `src/lib/speech.js`). Use it for instructions
  in math lessons. Do not put it on reading passages.
- Any text, widget, quiz or number step may carry `"big"`: one line of math
  shown huge, such as `"8 + 5 = 13"`.
- `"glossary"` (top level, optional) maps hard words to kid meanings; see
  below. He reads the lesson himself, and these are the words he can hear.
- Arrow keys do not move kid lessons (a step can hold Next until it is done).

### Hard words he can tap

```json
{ "type": "visual", "theme": "kid", "title": "Pushes and Pulls",
  "glossary": { "force": "a push or a pull", "motion": "moving from one place to another" },
  "steps": [] }
```

- The first use of each word in a step is underlined. A tap says that one word
  and opens a small card with the meaning, **Hear it again** and **Slow**
  (`components/kid/HearWord.jsx`). Nothing else is read aloud.
- Marked in step text (`md`), in quiz and number questions, and in the short
  texts of the reading widgets. A word in a question is sound only, because
  the meaning could be the answer. Answer choices are never marked.
- Where a tap on a sentence already means something (proof finder, clue and
  know, "tap the sentence" questions), the words are a row of buttons beside
  the text, so hearing a word never picks a sentence.
- Pick the 3 to 8 words a 7 year old would stumble on, written exactly as in
  the text (`forces` needs its own entry next to `force`). Meanings are one
  short phrase, under 20 words. Leave out a word the lesson asks him to work
  out from clues.
- `node scripts/find_hard_words.mjs <course>` lists likely hard words with no
  entry (easy words: `scripts/data/common_words.json`). Each glossary word also
  needs a line in `src/lib/respell.js`, shown when no sound comes out.
  `tests/hard-words.test.js` checks all of this.
- Recorded audio: put `<slug>.mp3` in `public/audio/words/` and its slug in
  `manifest.json` there; it is used instead of the device's voice.

### Kid step types

The kid player renders `text`, `image`, `math`, `widget` and `quiz` like the
adult player, only bigger, and adds one type:

```json
{ "type": "number", "question": "8 + 5 = ?", "answer": 13, "big": "8 + 5",
  "explain": "8 + 2 makes 10. Then 3 more is 13.",
  "hint": "Make ten first.", "skill": "facts.add.make10", "say": "8 + 5 = ?" }
```

The child types the answer on the big keypad (`components/math/Keypad.jsx`,
two digits, so answers are 0 to 99). After one miss the `hint` shows; after
two misses the answer shows and the child types it to go on. A `quiz` step
takes a `hint` too: it shows after a wrong tap, so write what to look at, not
the answer. Steps of an
unknown type show a friendly "needs a newer app" note and never lock Next.

## The goal contract

A step can hold the Next button until the child has done something.

| Step | Next unlocks when |
|---|---|
| `quiz` | the right choice is tapped (a wrong choice is crossed out and the `hint` shows) |
| `number` | the right number is typed |
| `widget` with a `goal` this app knows | the widget's state meets the goal |
| anything else | at once (never locked) |

A widget goal is an object with a `type`, its parameters, and a `hint`:

```json
{ "type": "widget", "widget": "ten-frame",
  "props": { "start": { "a": 7 }, "add": "b" },
  "goal": { "type": "total", "value": 10, "hint": "Fill every square!" } }
```

How it works:

1. The player passes every widget an `onState(state)` prop. The widget calls
   it after each change the child makes (never on first render).
2. The player calls `checkGoal(widgetId, goal, state)` from `goals.js`, which
   asks that widget's logic module `goalMet(goal, state)`.
3. Once met, the step stays unlocked (undoing does not relock it, and going
   Back and forward keeps it open). A "Great job!" line shows.
4. Tapping a locked Next wiggles it and shows the `hint`. It is read aloud only
   in lessons that use `say` (reading lessons never speak).
5. `isGated(step)` is false when the widget id or goal type is unknown to
   this app version, so newer content can never soft-lock an older app.

To add a goal to a widget: add its name to the logic module's `goalTypes`,
handle it in `goalMet(goal, state)`, and test it. Goals that need numbers
the state does not hold (counters `matched`, fair-share `done`) get them
because the widget puts them on the state it reports.

Widgets also work in adult lessons; there `onState` is simply not passed.

## Widgets

Colors: `a` is orange, `b` is blue. Shapes (`shape` prop where offered):
`circle`, `star`, `square`, `apple`, `fish`.

### `ten-frame`

One or two 2 x 5 frames. Tap an empty square to add a counter, tap a counter
to take it off. Counters placed by the lesson stay put unless `fixed` is false.
The sentence (`7 + 3 = 10`) shows once both colors are present, else the total.

| Prop | Default | Meaning |
|---|---|---|
| `frames` | 1, or 2 when `start` is over 10 | number of frames |
| `start` | `{}` | `{ "a": 7, "b": 0 }` counters already placed (a first, then b) |
| `fixed` | `true` | the start counters cannot be removed |
| `add` | `"b"` if start has `a`, else `"a"` | color a tap adds: `a`, `b`, `both` (shows a color picker) or `none` (look only) |
| `showSentence`, `showTotal` | `true` | the line under the frame |

Goals: `total {value}`, `counts {a?, b?}`, `full {frame?}` (that frame is full).

```json
{ "type": "widget", "widget": "ten-frame",
  "props": { "frames": 2, "start": { "a": 8 }, "add": "b" },
  "goal": { "type": "counts", "a": 8, "b": 5, "hint": "Add 5 blue counters." } }
```

### `number-line`

Hoppy the frog hops along a line; each hop is an arc labeled `+3` or `-2`
(back hops are orange and dashed). Big hop buttons, an Undo button, and
(except in skip mode) tapping a number hops straight to it. Ranges wider than
the screen scroll sideways and follow the frog.

| Prop | Default | Meaning |
|---|---|---|
| `min`, `max` | 0, 20 | range |
| `start` | 0 | where the frog starts |
| `mode` | `"hop"` | `hop` (add, take away), `count-up` (subtraction as the distance from `start` to `target`), `skip` (equal hops of `step`, landings marked) |
| `jumps` | `[1]` | hop sizes for the buttons (hop and count-up) |
| `step` | 2 | hop size in skip mode |
| `direction` | `"forward"` | `forward`, `back` or `both` (count-up is always forward) |
| `target` | none | a red flag; required for count-up |
| `tickEvery`, `labelEvery` | 1, 1 (10 for ranges over 30) | tick marks and numbers |
| `tapToHop` | true except skip | tapping a number hops there |
| `showSentence` | `true` | `8 + 5 = 13`, `13 - 9 = 4`, or `0, 5, 10 (2 × 5 = 10)` |

Goals: `land-on {value}`, `hops {value}` (at least that many hops).

```json
{ "type": "widget", "widget": "number-line",
  "props": { "mode": "count-up", "min": 0, "max": 20, "start": 9, "target": 13, "jumps": [1] },
  "goal": { "type": "land-on", "value": 13, "hint": "Hop up to the red flag." } }
```

### `base-ten-blocks`

Ones (cubes), tens (rods) and hundreds (flats) on a place-value mat, with a
live "3 tens and 4 ones = 34" readout. Every block keeps its identity and
glides when it moves. Trades are animated: ten ones gather into a column,
slide into the tens place and become a rod (green, so the new ten stands out).
Breaking a ten slides the rod to the ones place, where it splits into ten ones.

| Prop | Default | Meaning |
|---|---|---|
| `mode` | `"show"` | `show` (look), `build` (+ ten / + one buttons, tap a block to remove it), `add` (Put them together, then Trade 10 ones for 1 ten; tapping a one also trades), `subtract` (Take away and Break a ten tools; tap a taken block to put it back) |
| `start` | `{}` | `{ "hundreds": 0, "tens": 4, "ones": 2 }` one group |
| `groups` | none | two groups for adding, shown in two rows (blue, orange) until put together |
| `hundreds` | `false` | show the hundreds place and allow trading 10 tens |
| `showValue`, `showSentence` | `true` | readout, and `27 + 15` / `42 - 17 = 25` |

Goals: `value {value}` (what is on the mat, not counting taken blocks),
`trades {value}`, `breaks {value}`, `taken {value}` (value crossed out),
`merged`, `regrouped` (put together and fewer than 10 ones).

```json
{ "type": "widget", "widget": "base-ten-blocks",
  "props": { "mode": "add", "groups": [{ "tens": 2, "ones": 7 }, { "tens": 1, "ones": 5 }] },
  "goal": { "type": "regrouped", "hint": "Put them together, then trade 10 ones." } }
```

### `number-bond`

Whole on top, two parts below, one circle shows `?`. The child taps one of
three nearby numbers; a wrong one wiggles.

| Prop | Default | Meaning |
|---|---|---|
| `parts` | required | `[6, 4]` |
| `whole` | sum of parts | must equal the sum when given |
| `missing` | `"whole"` | `"whole"`, `0` or `1` (which part) |
| `choices` | three numbers near the answer | must include the answer |

Goal: `solved`.

```json
{ "type": "widget", "widget": "number-bond",
  "props": { "whole": 10, "parts": [6, 4], "missing": 1 },
  "goal": { "type": "solved", "hint": "Tap the number for the empty circle." } }
```

### `counters`

Two modes. `take-away`: tap counters to cross them out (tap again to put one
back); the sentence reads `8 - 3 = 5`. `compare`: two bars of squares; each
tap of Match one pair joins one top square to one bottom square, and when all
pairs are made the extra squares glow with a bracket and "4 more".

| Prop | Default | Meaning |
|---|---|---|
| `mode` | `"take-away"` | `take-away` or `compare` |
| `total` | 10 | take-away: how many (1 to 20) |
| `perRow` | 5 | take-away: counters per row |
| `shape` | `"circle"` | take-away shape |
| `top`, `bottom` | 8, 5 | compare: row sizes (0 to 20) |
| `topLabel`, `bottomLabel` | none | compare: row names |
| `showSentence` | `true` | |

Goals: `taken {value}` (take-away), `matched` (compare).

```json
{ "type": "widget", "widget": "counters",
  "props": { "mode": "compare", "top": 9, "bottom": 5, "topLabel": "Leo", "bottomLabel": "Mia" },
  "goal": { "type": "matched", "hint": "Tap Match one pair until every pair is matched." } }
```

### `equal-groups`

Plates with the same number of things. Add a plate / Take a plate buttons,
an optional stepper for how many on each, and the sentences
`4 + 4 + 4 = 12` and `3 × 4 = 12`.

| Prop | Default | Meaning |
|---|---|---|
| `groups`, `each` | 3, 2 | starting plates and things per plate |
| `min`, `max` | 1, 6 | plate limits |
| `editable` | `true` | plate buttons |
| `editEach`, `eachMin`, `eachMax` | `false`, 1, 10 | stepper for things per plate |
| `shape` | `"circle"` | |
| `showAddition`, `showMultiplication` | `true`, `true` | |

Goals: `groups {value}`, `each {value}`, `total {value}`.

```json
{ "type": "widget", "widget": "equal-groups",
  "props": { "groups": 2, "each": 4, "max": 6, "shape": "star", "showMultiplication": false },
  "goal": { "type": "groups", "value": 5, "hint": "Tap Add a plate." } }
```

### `array-grid`

Rows and columns of dots, big plus and minus steppers (no sliders), skip-count
labels at the end of each row (4, 8, 12), and a Turn it button that spins
the array a quarter turn so 3 × 4 becomes 4 × 3.

| Prop | Default | Meaning |
|---|---|---|
| `rows`, `cols` | 3, 4 | starting size |
| `min`, `max` | 1, 10 | stepper limits |
| `editable` | `true` | steppers |
| `rotatable` | `true` | Turn it button |
| `skipCount` | `true` | row labels |
| `shape` | `"circle"` | |
| `showSentence` | `true` | `3 × 4 = 12` |

Goals: `size {rows, cols, anyOrder?}`, `total {value}`, `rotated`.

```json
{ "type": "widget", "widget": "array-grid",
  "props": { "rows": 2, "cols": 2, "rotatable": false },
  "goal": { "type": "size", "rows": 4, "cols": 5, "hint": "4 rows, 5 in each row." } }
```

### `fair-share`

Division two ways. `share`: tap Give one to deal one thing at a time onto the
next plate (the plate whose turn it is is outlined), round and round, until
every plate has the same; leftovers are named. `group`: tap Make a group of N
to box up N at a time and count the groups. After a couple of rounds a
Do the rest button appears so big numbers stay quick. The division sentence
(`12 ÷ 3 = 4`) shows at the end when nothing is left over.

| Prop | Default | Meaning |
|---|---|---|
| `mode` | `"share"` | `share` or `group` |
| `total` | 12 | things to divide (1 to 30) |
| `plates` | 3 | share: plates (1 to 6) |
| `size` | 3 | group: size of each group (1 to 10) |
| `shape` | `"apple"` | |

Goal: `done`.

```json
{ "type": "widget", "widget": "fair-share",
  "props": { "mode": "share", "total": 12, "plates": 3, "shape": "apple" },
  "goal": { "type": "done", "hint": "Keep tapping Give one." } }
```

### `fact-family`

A triangle with the whole on top and the parts below, and a card per fact
(four, or two for doubles). Tap a card to show its fact.

| Prop | Default | Meaning |
|---|---|---|
| `numbers` | `[3, 5]` | the two parts; an optional third number must be the whole |
| `op` | `"add"` | `add` (+ and -) or `multiply` (× and ÷) |
| `revealAll` | `false` | start with every fact showing |

Goal: `all-revealed`.

```json
{ "type": "widget", "widget": "fact-family",
  "props": { "numbers": [3, 5], "op": "multiply" },
  "goal": { "type": "all-revealed", "hint": "Tap all the cards." } }
```

### `hundred-chart`

A hundred chart (or part of one), ten squares per row, columns lined up by
the ones digit. In `tap` mode with a `step`, only the skip-count squares take
color and a wrong square wiggles; without a `step`, any square toggles. The
colored numbers are listed under the chart.

| Prop | Default | Meaning |
|---|---|---|
| `from`, `to` | 1, 100 | range |
| `step`, `start` | none, `step` | the pattern: start, start + step, ... |
| `mode` | `"tap"` | `tap` or `show` (pattern already colored, not tappable) |
| `highlight` | `[]` | squares colored from the start |
| `showButton` | `false` | a Show me the pattern button |
| `showList` | `true` | list of colored numbers |

Goals: `pattern {step, start?, to?}` (every square in that pattern colored),
`colored {values}`.

```json
{ "type": "widget", "widget": "hundred-chart",
  "props": { "from": 1, "to": 50, "step": 5 },
  "goal": { "type": "pattern", "step": 5, "to": 50, "hint": "The 5s end in 5 or 0." } }
```

## Content checks

`tests/math-ideas-content.test.js` checks every `public/content/math-ideas`
lesson: it parses, is kid theme with 8 to 14 steps, uses only registered
widgets with valid props (`validate` in each logic module), every goal is
supported, has a hint and can be reached, quiz answers are in range,
keypad answers are 0 to 99, every question has a skill id, and there is no
em dash anywhere. Run it with
`node --test tests/kid-widgets.test.js tests/math-ideas-content.test.js`.

## Science

Kid science widgets for the `science-2` course (20 lessons in
`public/content/science-2/`, seeded by `scripts/seed_science.sql`). Code lives
in `src/components/visual/widgets/kids/science/`:

| File | What it is |
|---|---|
| `index.js` | `SCIENCE_WIDGETS`, the component registry spread into `widgets/index.js` |
| `logic.js` | `SCIENCE_LOGIC`, the pure logic modules spread into `goals.js` |
| `SortBins.jsx` + `sortBins.js` (and so on) | Component + pure logic for each widget |
| `order.js` | Shared "put these in order" logic (food chain, life cycle) |
| `diagrams.js` | The label-diagram drawing library (data only) |
| `Pics.jsx` + `pics.js` | Small drawn pictures for things with no emoji (`pic` on a card) |
| `MatterArt.jsx` | Before and after drawings for change-matter |

Tests: `tests/science-widgets.test.js` (logic) and
`tests/science-content.test.js` (every lesson, including a simulated perfect
run of each widget step so no goal can lock a child out).

Cards (sort-bins cards, food-chain links, life-cycle stages) are
`{ "label": "...", "emoji": "🪨" }` or `{ "label": "...", "pic": "tadpole" }`.
Pics: `frog-eggs`, `tadpole`, `froglet`, `chrysalis`, `butterfly-egg`,
`seed`, `seedling`, `magnet`, `rock-rough`, `rock-smooth`, `pebble`,
`boulder`, `sand`, `thermometer`, `rain-gauge`, `wind-vane`, `drum`,
`rubber-band`.

Widgets that need numbers the state does not hold (food chain, life cycle,
label diagram: `n`; weather chart: `days`; change matter: `allDone`,
`doneCount`) put them on the state they report, as counters does.

### The Try it at home card

A kid lesson may have a top-level `activity`:

```json
"activity": { "title": "Melt Race", "time": "10 minutes",
  "materials": ["3 ice cubes", "3 small plates"],
  "steps": ["Put one ice cube on each plate.", "..."],
  "talk": "Why did one melt faster?", "safety": "optional" }
```

`VisualLessonPlayer` runs the content through `lessonSteps()`
(`components/visual/activity.js`), which appends one last step
`{ "type": "activity" }` for kid-theme lessons with a valid activity, and
`KidStep` renders it with `ActivityCard`. It never locks Next. Adult lessons
and lessons without an activity are unchanged; an older app simply ignores the
field.

### `sort-bins`

Tap a card, then tap the bin it belongs in (no dragging). A wrong bin wiggles
and the card stays picked; tapping another card switches. A card's optional
`why` shows when it lands. With three bins the sorted cards show as pictures
only on a phone.

| Prop | Default | Meaning |
|---|---|---|
| `bins` | required | 2 to 4 `{ "id", "label", "emoji"? }` |
| `cards` | required | 2 to 12 cards, each with `bin` (a bin id) and optional `why` |

Goals: `all-sorted`, `sorted {value}` (at least that many sorted).

```json
{ "type": "widget", "widget": "sort-bins",
  "props": { "bins": [{ "id": "solid", "label": "Solid" }, { "id": "liquid", "label": "Liquid" }],
    "cards": [{ "label": "rock", "emoji": "🪨", "bin": "solid" }, { "label": "milk", "emoji": "🥛", "bin": "liquid" }] },
  "goal": { "type": "all-sorted", "hint": "Sort every card." } }
```

### `food-chain`

Links in order, food first. Tap who comes next; only the right one goes in.
Arrows read "light for" (from the Sun) and "eaten by". Once the chain is in
order the widget asks, link by link, Producer or Consumer. The chain runs top
to bottom so five links fit on any screen.

| Prop | Default | Meaning |
|---|---|---|
| `chain` | required | 3 to 5 cards in order, each with `role`: `sun` (first only), `producer` or `consumer` |
| `given` | 0 | 1 places the first link for the child |
| `labelRoles` | `true` | ask Producer or Consumer after ordering |

Goals: `ordered`, `labeled` (ordered and every producer and consumer named).

```json
{ "type": "widget", "widget": "food-chain",
  "props": { "chain": [{ "label": "Sun", "emoji": "☀️", "role": "sun" }, { "label": "grass", "emoji": "🌱", "role": "producer" },
    { "label": "grasshopper", "emoji": "🦗", "role": "consumer" }, { "label": "frog", "emoji": "🐸", "role": "consumer" }] },
  "goal": { "type": "labeled", "hint": "Finish the chain, then label each one." } }
```

### `life-cycle`

Stages around a circle with arrows, the last leading back to the first. The
first stage is placed; tap what comes next.

| Prop | Default | Meaning |
|---|---|---|
| `stages` | required | 3 to 5 cards in order |
| `given` | 1 | 0 or 1 stages placed at the start |
| `title` | `""` | word in the middle of the circle (keep it short, like `Frog`) |

Goal: `ordered`.

```json
{ "type": "widget", "widget": "life-cycle",
  "props": { "title": "Frog", "stages": [{ "label": "eggs", "pic": "frog-eggs" }, { "label": "tadpole", "pic": "tadpole" },
    { "label": "froglet", "pic": "froglet" }, { "label": "frog", "emoji": "🐸" }] },
  "goal": { "type": "ordered", "hint": "Tap what hatches from the eggs." } }
```

### `weather-chart`

A row of days (emoji, day, temperature), a thermometer for the tapped day
(ticks every 5 degrees, numbers every 10) and a bar chart of the week's
weather kinds. In `tally` mode each tapped day is counted into the chart once.

| Prop | Default | Meaning |
|---|---|---|
| `days` | required | 3 to 7 `{ "day": "Mon", "weather", "temp" }`; weather is `sunny`, `cloudy`, `rainy`, `windy`, `snowy` or `stormy`; temp a multiple of 5 |
| `mode` | `"tally"` | `tally` (chart fills as days are tapped) or `read` (chart full) |
| `showTemps` | `true` | false hides the numbers so the child reads the thermometer |
| `unit` | `"F"` | label on the thermometer |

Goals: `tallied` (every day counted), `picked {day}`, `warmest`, `coldest`
(the tapped day is that one).

```json
{ "type": "widget", "widget": "weather-chart",
  "props": { "mode": "read", "days": [{ "day": "Mon", "weather": "sunny", "temp": 75 }, { "day": "Tue", "weather": "rainy", "temp": 60 },
    { "day": "Wed", "weather": "cloudy", "temp": 70 }] },
  "goal": { "type": "warmest", "hint": "Tap the day where the red line goes highest." } }
```

### `label-diagram`

A simple drawing from `diagrams.js`. `label` mode: tap a `?`, then its name;
a right name puts a label pill on the drawing and shows a one-line fact.
`find` mode: the widget names a part and the child taps it (no markers).

Diagrams and their parts: `plant` (flower, leaf, stem, roots), `bird` (beak,
wings, feet, feathers), `fish` (gills, fins, tail, scales), `water-cycle`
(sun, up, cloud, rain, lake), `sun-earth-moon` (sun, light, earth, moon),
`land-water` (mountain, hill, river, lake, ocean, island).

| Prop | Default | Meaning |
|---|---|---|
| `diagram` | required | one of the ids above |
| `mode` | `"label"` | `label` or `find` |
| `parts` | every part | spot ids in play, in the order find mode asks for them |
| `distractors` | none | extra wrong names for label mode |

Goals: `done` (every part in play), `count {value}`.

```json
{ "type": "widget", "widget": "label-diagram",
  "props": { "diagram": "plant", "mode": "find", "parts": ["stem", "flower", "roots"] },
  "goal": { "type": "done", "hint": "Tap the part the words ask for." } }
```

To add a diagram: add shapes and spots to `diagrams.js` (the test checks every
spot and label pill sits inside the drawing).

### `change-matter`

An object, the things you can do to it, and a before and after picture. For
each action the child answers "Is it still the same stuff?" and, when `ask`
includes `back` and the answer is clear, "Can it go back the way it was?".
Every change in the table keeps the same stuff (melting, freezing, cutting,
folding, sanding, mixing), so `back` is the question that tells them apart.

Objects and actions: `ice` (heat), `water` (cool), `chocolate` (heat),
`butter` (heat), `clay` (fold, cut), `paper` (cut, fold), `wood` (sand, cut),
`apple` (cut), `beads` (mix).

| Prop | Default | Meaning |
|---|---|---|
| `object` | required | one of the objects above |
| `actions` | all of the object's | which action buttons to show |
| `ask` | `["same"]` | `same` and/or `back` |

Goals: `done` (every action shown and its questions answered), `tried {value}`.

```json
{ "type": "widget", "widget": "change-matter",
  "props": { "object": "paper", "ask": ["same", "back"] },
  "goal": { "type": "done", "hint": "Try both: Cut it and Fold it." } }
```
## More math

Widgets for the rest of second grade math (workstream J): place value,
comparing, time, money, length, area, shapes, fractions, graphs, even and odd.
They follow the same contract as the widgets above (JSON props, `onState`,
goals, touch first). Code lives in `src/components/visual/widgets/kids/strands/`:

| File | What it is |
|---|---|
| `index.js` | `STRAND_WIDGETS`, spread into `widgets/index.js` |
| `logic.js` | `STRAND_LOGIC`, spread into `KID_WIDGET_LOGIC` in `goals.js` |
| `PlaceValueChart.jsx` + `placeValue.js` (and so on) | component + pure logic; each logic module also exports `goalReachable(goal, props)` for the content tests |
| `Ask.jsx` + `ask.js` | questions a widget asks about its own picture (graph, clock) |

Logic tests: `tests/strand-widgets.test.js`. Lesson checks for lessons 18 on:
`tests/strand-content.test.js`.

Pictures are shared with the practice sets so a clock or a coin looks the same
in a lesson and in practice: the clock face (`skill/displays/Clock`), coins
(`Coins`), base-ten blocks (`BaseTen`), ruler (`Ruler`), polygons and solids
(`Shapes`), bar graph and pictograph (`Graphs`).

### Widget questions (`questions` prop)

`graph-builder` and `clock-set` can ask questions under the picture, one at
a time, so the graph or clock stays on screen. A wrong tap dims that choice;
the right one moves on. Goal: `answered` (all right). In story mode the
questions appear once every picture is on the graph.

```json
"questions": [{ "question": "How many cats?", "choices": ["2", "3", "4"], "answer": 1 }]
```

### `place-value-chart`

Hundreds, tens and ones columns, each with a big + and - (a digit stays 0 to
9, the number never passes `max`). The thousands column shows when `max` is
1,000 or more. Under it: the matching base-ten picture (a thousand cube, then
flats, rods, cubes) and the number in standard, expanded and word form, live.

| Prop | Default | Meaning |
|---|---|---|
| `start` | 0 | starting number |
| `max` | 999 | up to 1,200 |
| `editable` | `true` | the + and - buttons |
| `showBlocks` | `true` | base-ten picture |
| `showStandard`, `showExpanded`, `showWord` | `true` | the three forms |

Goals: `value {value}` (make a number), `expanded {parts}` (make the number
for `[500, 20, 8]`), `digits {thousands?, hundreds?, tens?, ones?}`.

```json
{ "type": "widget", "widget": "place-value-chart", "props": { "start": 0 },
  "goal": { "type": "expanded", "parts": [500, 20, 8], "hint": "5 hundreds, 2 tens, 8 ones." } }
```

### `compare-numbers`

Two numbers with each digit colored by place, a `?` between them, and three
big buttons: `<` is less than, `=` is equal to, `>` is greater than (drawn
as plain wedges that open toward the bigger number). A wrong tap dims that
button and rings the first place, from the left, where the digits differ.
Under them, the base-ten picture of each number (numbers under 1,000).

| Prop | Default | Meaning |
|---|---|---|
| `a`, `b` | required | 0 to 1,200 |
| `showBlocks` | `true` | pictures of both numbers |
| `highlight` | `"after"` | `after` (ring the deciding place after a tap) or `always` |

Goal: `solved`.

```json
{ "type": "widget", "widget": "compare-numbers", "props": { "a": 345, "b": 354 },
  "goal": { "type": "solved", "hint": "Look at the tens: 4 tens and 5 tens." } }
```

### `clock-set`

The practice clock face with hands he can drag, plus big - and + buttons
for 1 hour, 5 minutes and 1 minute, so it works without precise dragging.
The hour hand moves with the minutes. Dragging the minute hand past 12
carries into the next hour; dragging the short hand moves the whole time.
Digital readout under it; an optional a.m./p.m. button (sun or moon), and
11:59 a.m. plus a minute is 12:00 p.m.

| Prop | Default | Meaning |
|---|---|---|
| `hour`, `minute`, `period` | 12, 0, `"am"` | starting time |
| `editable` | `true` | drag and buttons (false: a clock to read) |
| `buttons` | `["hour", "five", "minute"]` | which button rows show |
| `snap` | 5 | minutes a drag snaps to (1 for to-the-minute) |
| `ampm` | `false` | the a.m./p.m. button and label |
| `showDigital`, `showLegend` | `true` | readout; "short red hand: hour" line |
| `showWords` | `false` | "quarter past 3", "half past 4", "quarter to 8" |
| `questions` | none | see Widget questions |

Goals: `time {hour, minute, period?}` (period only checked when given, and
then `ampm` must be on), `answered`.

```json
{ "type": "widget", "widget": "clock-set", "props": { "hour": 7, "minute": 0, "showWords": true },
  "goal": { "type": "time", "hour": 7, "minute": 45, "hint": "Quarter to 8 is 7:45." } }
```

### `coin-tray`

Coins drawn like the practice coins (penny, nickel, dime, quarter). `make`:
tap a coin in the bank to drop it in the tray, tap a tray coin to take it
out. `count`: the tray is set; he taps each coin to count it and it moves to
a counted row (a tip shows if he does not count the biggest coins first). Running totals
show under the coins as they are added (25, 35, 40, 41).

| Prop | Default | Meaning |
|---|---|---|
| `mode` | `"make"` | `make` or `count` |
| `coins` | `[25, 10, 5, 1]` | coins in the bank |
| `start` | `[]` | coins already in the tray (required in count) |
| `max` | 20 | most coins in the tray |
| `showTotal` | `true` | the total, `41¢` |
| `skipCount` | `true` | running totals under the coins |
| `showDollars` | `false` | also `$0.41` (always shown from 100¢) |

Goals: `amount {value}`, `fewest {value, kinds?}` (that amount with the
fewest coins), `counted` (count mode, every coin).

```json
{ "type": "widget", "widget": "coin-tray", "props": {},
  "goal": { "type": "fewest", "value": 30, "hint": "Try a quarter and a nickel." } }
```

### `ruler-measure`

The practice ruler with an object above it. `slide-object`: drag the object
(or tap the arrows) until its end is at 0; `slide-ruler`: the object stays
put and the ruler slides under it. Drops snap to whole units. When the end
is at 0 the length shows (`5 inches`). `units`: the same object (given in
inches) over an inch ruler and a centimeter ruler at the same scale; a Count
button on each lights up the units one by one: 5 inches, about 13 centimeters.

| Prop | Default | Meaning |
|---|---|---|
| `mode` | `"slide-object"` | `slide-object`, `slide-ruler` or `units` |
| `unit` | `"in"` | `in` (ruler up to 12) or `cm` (up to 30) |
| `max` | 8 in, 15 cm | ruler length |
| `object` | required | `{ "shape": "pencil", "length": 5, "color": "#facc15", "name": "pencil" }`; shapes `pencil`, `crayon`, `worm`, `block`, `ribbon`; whole units, up to 8 inches in units mode |
| `start` | 2 | where the object's end starts on the ruler |
| `editable` | `true` | arrows and dragging |
| `showReading` | `true` | the length once lined up |

Goals: `aligned` (end at 0), `counted` (units mode, both rulers counted).

```json
{ "type": "widget", "widget": "ruler-measure",
  "props": { "unit": "in", "max": 8, "start": 2, "object": { "shape": "pencil", "length": 5 } },
  "goal": { "type": "aligned", "hint": "Slide the pencil until it starts at 0." } }
```

### `area-tiles`

A rectangle to cover with square tiles: tap a square to lay a tile (it shows
its count), tap again to lift it, or tap Fill a row. When it is covered,
each row's count shows and the repeated addition: `4 + 4 + 4 = 12`.

| Prop | Default | Meaning |
|---|---|---|
| `rows`, `cols` | 3, 4 | 1 to 8 each |
| `mode` | `"tap"` | `tap` or `show` (already covered) |
| `rowButton` | `true` | Fill a row |
| `showCount`, `showRows` | `true` | count; rows and repeated addition |

Goals: `full`, `tiles {value}`.

```json
{ "type": "widget", "widget": "area-tiles", "props": { "rows": 3, "cols": 4 },
  "goal": { "type": "full", "hint": "Tap Fill a row three times." } }
```

### `shape-builder`

Four modes. `build`: a dot grid; tap dots to make corners and tap the first
dot (green ring) to close the shape. It counts sides and vertices (a dot in
the middle of a straight side is not a corner) and names it (triangle,
square, rectangle, quadrilateral, pentagon ... dodecagon); sides that cross
are refused. `polygons`: named regular polygons to tap; the tapped one shows
big with its name, sides and vertices. `solids`: sphere, cone, cylinder,
cube, rectangular prism, triangular prism; tap one, then Count its parts for
flat faces, edges, vertices and whether it rolls. `compose`: fill an outline
with smaller shapes (Add a triangle), then Take it apart and put it back.

| Prop | Default | Meaning |
|---|---|---|
| `mode` | `"build"` | `build`, `polygons`, `solids`, `compose` |
| `cols`, `rows` | 5, 5 | build: dots (3 to 7) |
| `sides` | `[3, 4, 5, 6, 8, 10, 12]` | polygons: which to show (3 to 12) |
| `solids` | all six | `sphere`, `cone`, `cylinder`, `cube`, `rect_prism`, `tri_prism` |
| `figure` | `"square-2-triangles"` | compose: `square-2-triangles`, `square-4-triangles`, `rectangle-2-squares`, `rectangle-3-squares`, `hexagon-6-triangles`, `hexagon-3-rhombuses`, `hexagon-2-trapezoids`, `trapezoid-3-triangles` |

Goals: `sides {value}`, `closed` (build); `seen {value}` (polygons tapped);
`explored {value}` (solids counted); `filled`, `apart` (compose).

```json
{ "type": "widget", "widget": "shape-builder", "props": { "mode": "compose", "figure": "hexagon-6-triangles" },
  "goal": { "type": "filled", "hint": "Keep tapping Add a triangle." } }
```

### `fraction-cutter`

`cut`: a circle, rectangle, square or bar (or two, to count past one whole)
with cut buttons for 2, 4 and 8 equal parts; tap parts to color them. Words
under it: `three fourths`, `four fourths: one whole`, `five fourths: one
whole and one fourth`. Cutting again starts fresh. `equal`: shapes one at a
time, some with equal parts and some almost equal; he taps Equal parts or
Not equal. `sizes`: one half, one fourth and one eighth of the same bar.

| Prop | Default | Meaning |
|---|---|---|
| `mode` | `"cut"` | `cut`, `equal`, `sizes` |
| `shape` | `"circle"` | `circle`, `rect`, `square`, `bar` |
| `parts` | 1 | starting parts (1, 2, 4, 8) |
| `wholes` | 1 | 1 or 2 |
| `shaded` | 0 | parts colored at the start |
| `cuts` | `[2, 4, 8]` | cut buttons |
| `cutting`, `shading` | `true` | cut buttons; tapping parts |
| `items` | required in equal | `[{ "shape": "rect", "parts": 4 }, { "shape": "circle", "sizes": [0.65, 0.35] }]`: `sizes` are shares of the whole (add up to 1) |
| `rows` | `[2, 4, 8]` | sizes: which bars |

Goals: `parts {value}`, `cut` (any cut), `shaded {value, parts?}`, `sorted`
(equal mode, all right).

```json
{ "type": "widget", "widget": "fraction-cutter", "props": { "shape": "circle", "parts": 4, "wholes": 2, "cutting": false },
  "goal": { "type": "shaded", "value": 5, "parts": 4, "hint": "Color the first pie, then 1 more part." } }
```

### `graph-builder`

The practice bar graph or pictograph (up to four categories, interval of
one). With a `story` (a row of pictures, each a category label), he taps each
picture to put it on the graph, with Undo. Without one, each category has
big - and + buttons. Questions (see above) can follow.

| Prop | Default | Meaning |
|---|---|---|
| `kind` | `"bar"` | `bar` or `picture` |
| `title` | `""` | graph title |
| `categories` | required | 2 to 4 `{ "label": "Cats", "emoji": "🐱", "start": 3 }` |
| `story` | none | list of category labels, up to 30 |
| `max` | 10 | top of the scale (1 to 10) |
| `editable` | `true` | + and - buttons (no story) |
| `questions` | none | see Widget questions |

Goals: `values {values}`, `complete` (every story picture placed), `answered`.

```json
{ "type": "widget", "widget": "graph-builder",
  "props": { "kind": "picture", "title": "Fruit", "categories": [{ "label": "Apples", "emoji": "🍎" }, { "label": "Grapes", "emoji": "🍇" }],
    "story": ["Apples", "Grapes", "Apples"],
    "questions": [{ "question": "Which fruit is the most?", "choices": ["Apples", "Grapes"], "answer": 0 }] },
  "goal": { "type": "answered", "hint": "Tap every fruit, then answer." } }
```

### `even-odd-pairs`

Things stand in pairs of two (ten pairs to a row, up to 40). Make a pair
boxes up the next two in green; after two pairs, Pair them all finishes.
A leftover one gets a dashed yellow box and the line reads `13 is odd: 6
pairs and 1 left over.` An optional stepper changes how many (and starts the
pairing over).

| Prop | Default | Meaning |
|---|---|---|
| `count` | 8 | 1 to 40 |
| `editable` | `false` | the how many stepper |
| `min`, `max` | 1, 40 | stepper limits |
| `shape` | `"circle"` | as for counters |

Goals: `paired {count?}` (all paired, at that count), `count {value}`.

```json
{ "type": "widget", "widget": "even-odd-pairs", "props": { "count": 10, "editable": true },
  "goal": { "type": "paired", "count": 17, "hint": "Use + to get to 17, then make pairs." } }
```

### Lessons 18 on

Math Ideas lessons 18 to 52 use these widgets (seed:
`scripts/seed_math_ideas_2.sql`, run after `seed_math_ideas.sql`). Place value
18 to 23, even and odd 24, time 25 to 29, money 30 to 34, length 35 to 38,
area 39, shapes 40 to 43, fractions 44 to 47, graphs 48 to 50, word problems
51 and 52. Keypad answers stay 0 to 99, so bigger numbers are asked as
multiple choice or built on a widget.
## Social Studies widgets

Seven widgets for the second grade social studies course (`social-2`,
`scripts/seed_social.sql`). They follow the same rules as the math widgets:
JSON props only, touch first, an `onState` callback for goals, and a pure
logic module tested in `tests/social-widgets.test.js`. Most of them speak
what the child taps (`speakEnglish`), since these lessons are not reading
tests.

Code lives in `src/components/visual/widgets/kids/social/`. That folder
exports one component registry (`SOCIAL_WIDGETS` in `index.js`, spread into
`widgets/index.js`) and one logic registry (`SOCIAL_LOGIC` in `logic.js`,
spread into `KID_WIDGET_LOGIC` in `kids/goals.js`), so the goal contract
above covers them unchanged.

| File | What it is |
|---|---|
| `maps.js` | The three made-up maps (`town`, `park`, `ranch`) and the legend names |
| `geo.js` | Simplified world and North America outlines in longitude and latitude |
| `shared.js` | Seeded shuffle, point in polygon |
| `mapIcons.jsx`, `symbolArt.jsx` | Map symbols, compass rose, the two flags, the Liberty Bell, the Alamo, the bluebonnet, the Lone Star |
| `SortBoard.jsx` + `sort.js` | The card sorter behind `social-sort` and the sort mode of `goods-services` |

Each lesson in `social-2` ends with an ordinary text step headed
`## Try it at home`: a short family activity or talk-about question.

### `map-explorer`

A made-up map with a title, a compass rose and a legend (map key). Places
are symbols, not words, so the child has to use the legend. With no tasks,
tapping anything says its name. With tasks, a prompt shows above the map and
each right tap moves to the next one; a wrong tap says what was tapped.

| Prop | Default | Meaning |
|---|---|---|
| `map` | `"town"` | `town` (Maple Town), `park` (Bluebonnet Park) or `ranch` (Star Ranch) |
| `tasks` | none | `[{ "prompt": "Tap the school.", "target": "school" }]` |
| `labels` | `false` | write each place's name under its symbol |

A task `target` is a place id (`school`), `kind:<kind>` (any place of that
kind on the map, such as `kind:bridge`), `legend` or `legend:<kind>`,
`title`, `compass` or `compass:N` (`E`, `S`, `W`). A task may add
`"relation": { "dir": "N", "of": "pond" }`; validation then checks the
target really is the nearest place in that direction (within about 35
degrees of straight north), so "What is north of the pond?" can never have a
wrong key.

Place ids. town: `school`, `fire-station`, `hospital`, `pond`, `library`,
`park`, `bridge`, `river`, `main-street`, `oak-street`. park: `parking`,
`playground`, `restrooms`, `picnic`, `pond`, `garden`, `bridge`, `creek`,
`trail`. ranch: `house`, `barn`, `windmill`, `hill`, `pond`, `pasture`,
`bridge`, `creek`, `ranch-road`.

Goals: `done` (every task), `tapped {value}` (explore mode: that many
different things tapped).

```json
{ "type": "widget", "widget": "map-explorer",
  "props": { "map": "park", "tasks": [
    { "prompt": "What is north of the pond? Tap it.", "target": "playground", "relation": { "dir": "N", "of": "pond" } },
    { "prompt": "Find a bridge on the map.", "target": "kind:bridge" } ] },
  "goal": { "type": "done", "hint": "North is up. Use the legend." } }
```

### `world-map`

A simple world map (equirectangular, longitude -180 to 180) with the seven
continents and five oceans as tappable regions, or a North America view with
Canada, the United States (with Alaska) and Mexico, Texas drawn in orange
with a star, the Great Lakes, and the Pacific, the Atlantic, the Arctic and
the Gulf. Other land (Greenland in that view, Central America, the
Caribbean) is grey and not a choice. Tapping Texas also counts as tapping
the United States. The Gulf is labeled "The Gulf": its official name is a
family choice (change `name` in `geo.js`).

| Prop | Default | Meaning |
|---|---|---|
| `view` | `"world"` | `world` or `north-america` |
| `mode` | `"learn"` | `learn` (tap to hear and see a name) or `find` (tap what it asks, in order) |
| `targets` | none | find mode: region ids in order |
| `show` | `"all"` | which regions are tappable: `land`, `water` or `all` |
| `labels` | `false` | write every name on the map (otherwise names appear once tapped) |
| `highlight` | `texas` in the North America view | a region drawn with a star |

Region ids. world: `north-america`, `south-america`, `europe`, `africa`,
`asia`, `australia`, `antarctica`, `pacific`, `atlantic`, `indian`,
`arctic`, `southern`. north-america: `canada`, `united-states`, `mexico`,
`texas`, `pacific`, `atlantic`, `gulf`, `arctic`.

Goals: `found` (find mode finished), `tapped {value}` or `tapped {ids}`
(learn mode: that many, or all of those ids, tapped).

```json
{ "type": "widget", "widget": "world-map",
  "props": { "view": "north-america", "mode": "find", "targets": ["texas", "mexico", "canada"] },
  "goal": { "type": "found", "hint": "Tap the place named above the map." } }
```

### `timeline`

A timeline that runs down the screen, earliest at the top (it reads well on
a phone). In `order` mode the cards sit shuffled in a tray (the same order
every time, never already right) and the child taps the one that comes next;
a wrong card wiggles. In `show` mode every event is already placed and
tapping one reads it. With `zones`, each event carries `time` and the line
is banded Past, Present, Future.

| Prop | Default | Meaning |
|---|---|---|
| `events` | required | 3 to 6 `{ "label", "emoji"?, "when"?, "time"? }`, in the right order |
| `mode` | `"order"` | `order` or `show` |
| `startLabel`, `endLabel` | `First`, `Last` | words at the top and bottom of the line |
| `zones` | `false` | band the line by each event's `time`: `past`, `present`, `future` (must run in that order) |

Goals: `ordered` (order mode, all placed), `heard {value?}` (show mode: every
event, or that many, tapped).

```json
{ "type": "widget", "widget": "timeline",
  "props": { "zones": true, "startLabel": "Long ago", "endLabel": "Someday", "events": [
    { "label": "I was born", "emoji": "👶", "time": "past" },
    { "label": "I am in second grade", "emoji": "🎒", "time": "present" },
    { "label": "I will be a grown up", "emoji": "🧑", "time": "future" } ] },
  "goal": { "type": "ordered", "hint": "Tap the thing that happened first." } }
```

### `who-does-it`

Match people to what goes with them: two columns, tap one on each side (in
either order). A match colors both cards; a miss wiggles. The right column is
shuffled the same way every time.

| Prop | Default | Meaning |
|---|---|---|
| `set` | none | `leaders` (mayor: city or town, governor: state, president: country) or `helpers` (firefighter, police officer, mail carrier, doctor, librarian and what they do) |
| `pairs` | from `set` | your own: `[{ "left": { "label", "emoji"? }, "right": { "label", "emoji"? } }]`, 2 to 6 |
| `leftTitle`, `rightTitle` | from `set` | column headings |
| `nest` | `false` | when all are matched, show country, state and city as boxes inside boxes |

Goal: `matched`.

```json
{ "type": "widget", "widget": "who-does-it",
  "props": { "set": "leaders", "nest": true },
  "goal": { "type": "matched", "hint": "Tap a leader, then tap what they lead." } }
```

### `goods-services`

Two modes. `sort`: one card at a time, tap the right bin. Presets by `kind`:
`good-service`, `producer-consumer`, `need-want` (each with its own items,
or pass `items` and `bins`). `shop`: a wallet with a small budget, things
with prices (tap to put one in the basket, tap again to put it back; a thing
that costs more than is left wiggles, which is scarcity), and an optional
saving jar with Deposit and Withdraw buttons that move one unit at a time.

| Prop | Default | Meaning |
|---|---|---|
| `mode` | `"sort"` | `sort` or `shop` |
| `kind` | `"good-service"` | sort preset |
| `bins`, `items` | from `kind` | as for `social-sort` |
| `budget` | required in shop | money to start with (1 to 100) |
| `unit` | `"dollar"` | `dollar` (`$5`) or `cent` (`25¢`) |
| `items` (shop) | required | 1 to 6 `{ "id", "label", "emoji", "price" }`; at least one must fit the budget |
| `jar`, `jarStart` | `false`, 0 | show the saving jar, money already in it |

Goals: `sorted` (sort mode), `bought {count?, item?}`, `saved {value}` (jar
holds at least that much), `withdrew {value?}`.

```json
{ "type": "widget", "widget": "goods-services",
  "props": { "mode": "shop", "budget": 5, "jar": true, "items": [
    { "id": "ball", "label": "Ball", "emoji": "⚽", "price": 4 },
    { "id": "book", "label": "Book", "emoji": "📕", "price": 3 } ] },
  "goal": { "type": "saved", "value": 2, "hint": "Tap Deposit to put money in the jar." } }
```

### `social-sort`

The same one-card-at-a-time sorter with your own two or three bins: land or
water, rule or law, long ago or today, past, present or future. Each item
may carry `why`, shown and read after a right answer.

| Prop | Default | Meaning |
|---|---|---|
| `bins` | required | 2 or 3 `{ "id", "label", "emoji"?, "note"? }` |
| `items` | required | 3 to 12 `{ "label", "emoji"?, "bin", "why"? }`, in the order shown |

Goal: `sorted`.

```json
{ "type": "widget", "widget": "social-sort",
  "props": { "bins": [{ "id": "land", "label": "Land", "emoji": "⛰️" }, { "id": "water", "label": "Water", "emoji": "🌊" }],
    "items": [{ "label": "Island", "emoji": "🏝️", "bin": "land", "why": "An island is land with water all around it." },
      { "label": "Lake", "emoji": "🛶", "bin": "water" }, { "label": "Hill", "emoji": "⛰️", "bin": "land" }] },
  "goal": { "type": "sorted", "hint": "Is it land or water?" } }
```

### `symbols`

Flip cards: a picture and a name on the front; tap to turn it over and see
(and hear) what it stands for. Built-in cards: `us-flag` (13 stripes, red
first and last, a blue canton over the top seven stripes with 50 stars in
rows of 6 and 5), `texas-flag` (blue stripe at the hoist with one white star,
white over red), `liberty-bell`, `statue-of-liberty`, `alamo`,
`bald-eagle`, `bluebonnet`, `lone-star`, `mockingbird`. The flags, bell,
Alamo, bluebonnet and star are drawn as original SVG; the rest use emoji. A
card can also be your own `{ "name", "meaning", "emoji" }` (good citizen
traits, people in history).

| Prop | Default | Meaning |
|---|---|---|
| `cards` | required | 1 to 8 symbol ids or `{ "name", "meaning", "emoji"? }` |

Goals: `all-flipped`, `flipped {value}`.

```json
{ "type": "widget", "widget": "symbols",
  "props": { "cards": ["us-flag", "texas-flag", "alamo", { "name": "Honesty", "emoji": "🗣️", "meaning": "Telling the truth, even when it is hard." }] },
  "goal": { "type": "all-flipped", "hint": "Tap every card." } }
```

### Social Studies content checks

`tests/social-content.test.js` checks every `public/content/social-2`
lesson: 20 files, each in `scripts/seed_social.sql` with its title; kid
theme, 9 to 13 steps, 3 to 5 questions; skill ids `soc.geo.*`, `soc.civ.*`,
`soc.hist.*`, `soc.econ.*` matching the unit; `say` on every text, widget
and question step (quiz `say` reads the choices); a final `## Try it at
home` step; registered widgets, valid props, reachable goals with hints;
answer positions spread out; no em dash; no current officeholders by name.
Run `node --test tests/social-widgets.test.js tests/social-content.test.js`.

## Reading widgets

Two widgets for the Reading Detective course (`reading-skills`,
`scripts/seed_reading_skills.sql`), built for one habit: answer from the
text, not from imagination. Both show a tiny text (2 to 8 sentences) as
tappable sentences and ask him to point at proof.

They are **silent by design**. He does the reading, so neither widget
speaks a sentence, a statement or a choice, and the course's steps carry no
`say`. Keep goal `hint`s free of widget text: a tap on a locked Next speaks
the hint aloud (`tests/reading-skills-content.test.js` checks this).

Code lives in `src/components/visual/widgets/kids/reading/`, with one
component registry (`READING_WIDGETS` in `index.js`, spread into
`widgets/index.js`) and one logic registry (`READING_LOGIC` in `logic.js`,
spread into `KID_WIDGET_LOGIC` in `kids/goals.js`).

| File | What it is |
|---|---|
| `text.js` | Shared prop checks: sentences, sentence indexes, choices |
| `ShortText.jsx` | The tiny text as tappable sentences, plus prompt and feedback lines |
| `proofFinder.js` + `ProofFinder.jsx` | `proof-finder` |
| `clueAndKnow.js` + `ClueAndKnow.jsx` | `clue-and-know` |

Both widgets never lock out: a wrong tap only wiggles, and after two misses
on an item the right sentence or choice is shown so he can finish. Goals:
`done` (every item finished) or `count` (`value` items finished).

### `proof-finder`

Props: `title` (optional), `sentences` (2 to 8 strings), `mode`.

- `mode: "find"` (default): `questions`, 1 to 4 of `{ ask, proof, answer? }`.
  `proof` is a sentence index or a list of them (any one counts). `answer`
  is optional text shown once the proof is found.
- `mode: "sort"`: `statements`, 2 to 8 of `{ text, inText, proof?, why? }`.
  He sorts each into "In the text" or "Not in the text". `inText: true`
  needs `proof` (it lights up when sorted); a made-up statement has no
  `proof`. `why` is shown after a sort. There must be some of each kind.

### `clue-and-know`

Props: `title` (optional), `sentences`, `puzzles` (1 to 3) of
`{ ask, clue, know?, so, madeUp?, why? }`. Each puzzle has three stages:
tap the clue sentence (`clue`, an index or list), pick what you already
know that goes with it (`know: { choices, answer }`, optional), then pick
what you can figure out (`so: { choices, answer }`). `madeUp` lists wrong
`so` choices that sound fine but have no clue in the text; picking one
gets the message "no clue in the text points to it". `why` is shown when
the puzzle is solved.

### Reading content checks

`tests/reading-widgets.test.js` covers the logic (perfect and stubborn
runs, reveals, validation). `tests/reading-skills-content.test.js` checks
every `public/content/reading-skills` lesson: in the seed with its title;
kid theme; no `say` anywhere; only the reading widgets and `label-diagram`;
a worked example before practice; quiz skills from the skill map; answer
positions spread out; every widget goal reachable by a perfect and a
stubborn run; hints that do not quote the text; sort widgets with at least
two made-up statements, each with a `why`; no em dash.
Run `node --test tests/reading-widgets.test.js tests/reading-skills-content.test.js`.

## Jiu jitsu pictures

`grapple-move`, `grapple-cards` and `grapple-quiz` draw posable figures for the
Jiu Jitsu course. They follow the same goal contract (`seen-all`, `all-known`,
`solved`). The rig, the pose format and the authoring tools are in
`docs/GRAPPLE.md`.
