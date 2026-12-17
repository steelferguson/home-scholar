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
- Arrow keys do not move kid lessons (a step can hold Next until it is done).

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
two misses the answer shows and the child types it to go on. Steps of an
unknown type show a friendly "needs a newer app" note and never lock Next.

## The goal contract

A step can hold the Next button until the child has done something.

| Step | Next unlocks when |
|---|---|
| `quiz` | the right choice is tapped (wrong choices wiggle and dim) |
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
4. Tapping a locked Next wiggles it, shows the `hint` and reads it aloud.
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
