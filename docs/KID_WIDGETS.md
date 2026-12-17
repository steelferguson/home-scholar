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
