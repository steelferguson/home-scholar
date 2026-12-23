# Sound and touch: the feedback vocabulary

Right answers should feel good, wrong ones gentle, and finishing should feel
like an event, without the app becoming noisy. Code: `src/lib/feedback/`.

```js
import { feel, feelAnswer } from '../../lib/feedback'

feelAnswer(correct)   // a graded answer, right or wrong
feel('complete')      // any event below
```

One line where the moment happens is the whole job. The calls never throw,
never wait and need no cleanup.

## Which event when

| Event | Use it for | Sound | Touch |
| --- | --- | --- | --- |
| `tap` | keys and plain buttons (mostly automatic, see below) | tiny tick | light |
| `select` | a choice that can be changed (`aria-pressed` buttons, automatic) | soft blip | selection |
| `correct` / `streak` | through `feelAnswer(true)`: the first right answer, then the ones in a row, a step higher each time, up to six | two notes up | success |
| `wrong` | through `feelAnswer(false)`. Never a buzzer | soft low blip | light |
| `step` | part of something is done: an activity in a lesson, a plan step ticked. In a check-up, every answer | two quiet notes | light |
| `complete` | a lesson finished. Once, with the celebration | short fanfare | success |
| `coin` | **real money was paid.** Nothing else, ever | coin chime | medium |
| `mastered` | a skill became mastered | the biggest sound | heavy |
| `unlock` | something opened or was won: the arcade, today's streak, the quest badge | rising sparkle | medium |
| `error` | something did not save. Neutral, not his fault | two level notes | warning |
| `drag-pick`, `drag-drop` | picking up and letting go in a widget he drags | slide up, slide down | light, medium |
| `countdown` | a tick for a timed activity. Nothing uses it today | short beep | light |

## Rules

- **`coin` means money.** `EarnedBanner` plays it when the award has cents, once
  per award; do not call it yourself. In the same way 🪙 on a screen means real
  money. Arcade points show as 💎 (`ARCADE_GEM` in `components/game/constants.js`).
- **A check-up never says right or wrong**, so it uses `step` for every answer.
- **Do not add `tap` to buttons.** While a child profile is active, every enabled
  button and link outside `/parent` ticks by itself, unless its own handler gave
  feedback. Call `feel('tap')` only for keys that act on touch down (the keypads).
- **`{ quiet: true }`** plays at a third of the loudness with no touch. Typing
  practice uses it, since it is many keys in a row.
- Kid widgets need nothing: the lesson player turns a goal reached into `correct`
  and a miss in the widget's state (`last.ok`, `last.right`, `wrong`, `lastWrong`)
  into `wrong` (`widgetMoved`).

## How sounds meet

Everything asked for in one tap is settled together: the biggest one wins, so the
last key, the right answer and the finish are one sound and one buzz. After that,
ticks are dropped while anything bigger plays, answers replace each other, and big
moments (`complete`, `coin`, `mastered`, `unlock`) wait their turn. While a word or
a hint is being spoken (`isSpeaking()` in `lib/speech.js`) small sounds are dropped
and big ones wait up to five seconds.

Sounds are made with Web Audio when they are needed (`events.js` holds the notes,
`engine.js` plays them). There are no files. The iPad's silent
mode is expected to silence them.

## Settings

Per device, in localStorage (`hs-feedback`): `sound` and `vibration` (parent,
Family section), `muted` (the child's speaker button, `SoundToggle`) and `volume`
(0.5, no control). Turning `sound` off hides the speaker button. Vibration does
not follow the mute.

## Vibration and the native shell

`haptic(kind)` tries the native shell when it lists `haptics` in
`window.__HS_SHELL__.capabilities`, then `navigator.vibrate`, then nothing. iOS web
views have no `navigator.vibrate`, and **iPads have no vibration motor**: there only
the sounds reach him. The shell can also speak tapped words (`speak`,
`shellVoice.js`). The messages are in the shell repo's README.

## Checks

`tests/feedback.test.js` (sounds, streak, mute, speech, shell voice) and
`tests/feel-browser.mjs` (what each moment asks for, on the offline fixture). Each
request also sends an `hs-feedback` event on `window`, which the browser test reads.
