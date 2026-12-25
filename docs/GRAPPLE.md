# Jiu jitsu pictures: the figure rig and its widgets

The Jiu Jitsu course (`public/content/jiu-jitsu/`) draws every position from
joint positions instead of image files. Two figures, blue (the learner, "You")
and red (the partner), are posed in 3D and drawn as flat cartoon shapes. The
same data gives step by step animation, a view the child can turn, and marks
that sit exactly on a hand or a knee.

- `src/lib/grapple/rig.js`: pose to joints (bones never stretch), camera,
  shapes, `poseProblems()`
- `src/lib/grapple/scene.js`: one step to SVG (mat, figures, arrows, marks)
- `src/components/visual/widgets/kids/grapple/`: the widgets and their logic
- `scripts/jiu_jitsu/moves/*.json`: one file per move (the source of truth)
- `scripts/jiu_jitsu/build.mjs`: move files plus the lesson plan to
  `public/content/jiu-jitsu/lesson_NN.json`
- `scripts/jiu_jitsu/render.mjs`: contact sheet of a move, for checking poses

## The world

Meters. `x` and `y` lie on the mat, `z` is up, the mat is `z = 0`. A figure
is about 1.45 tall standing (hips at 0.77, shoulders at 1.19). Bone lengths:
torso 0.42 (hip center to shoulder center), upper arm 0.26, forearm 0.25
(arm reach 0.51 from the shoulder), thigh 0.36, shin 0.36 (leg reach 0.72
from the hip), shoulders 0.30 wide, hips 0.18 wide, head radius 0.105.
A body lying on the mat has its pelvis and chest centers about 0.11 above it;
a hand or foot resting on the mat is at about 0.04 to 0.05.

## A pose

```json
{ "pelvis": [0, 0, 0.11], "chest": [0.42, 0, 0.12], "front": [0, 0, 1],
  "head": [0.62, 0, 0.16], "look": [0, 0, 1],
  "lh": [0.3, -0.1, 0.33], "le": [0.2, -0.4, 0.1],
  "rh": [0.3, 0.1, 0.33],  "re": [0.2, 0.4, 0.1],
  "lf": [-0.42, -0.14, 0.05], "lk": [-0.3, -0.14, 1],
  "rf": [-0.42, 0.14, 0.05],  "rk": [-0.3, 0.14, 1],
  "lt": [-1, 0, 0], "rt": [-1, 0, 0] }
```

| Field | Meaning |
|---|---|
| `pelvis` | hip center (a point) |
| `chest` | the spine points from the pelvis toward this point; the shoulder center lands 0.42 along it |
| `bend` | optional: rounds the back. With it, `chest` is the exact point for the shoulder center (within 0.42 of the pelvis) and the waist bows toward this point. Put it behind the back for a curled turtle or shrimp |
| `front` | direction the belly and chest face |
| `head` | optional point the neck leans toward (default: straight on from the spine) |
| `look` | optional direction the face points (default: `front`) |
| `lh`, `rh` | where the hands are (points) |
| `le`, `re` | optional points the elbows bend toward |
| `lf`, `rf` | where the ankles are (points) |
| `lk`, `rk` | optional points the knees bend toward |
| `lt`, `rt` | optional toe directions |

Left and right are the figure's own. With the spine `s` and front `f`, the
figure's left is `s x f`: standing (spine up) and facing `+x`, the left hand
is on the `+y` side. Lying on the back with the head toward `+x`, the left
side is toward `-y`.

Elbows and knees are solved, so only say which way they bend. A hand or foot
farther than the limb can reach is pulled back along the line to the
shoulder or hip, and `poseProblems()` reports it. Content tests fail on any
reach over 3 cm or a joint more than 3 cm under the mat.

## A move file

```json
{ "id": "trap-and-roll", "title": "Trap and Roll", "view": { "az": -65, "el": 22 },
  "steps": [
    { "title": "Elbows in", "cue": "One short sentence a coach would say.",
      "figures": { "blue": { }, "red": { } },
      "marks": [{ "at": "blue.lh", "label": "Grab the wrist" }],
      "arrows": [{ "from": "blue.hips", "to": [0.1, -0.4, 0.5], "via": [0, -0.1, 0.6] }] }
  ] }
```

`view.az` is where the camera stands around the mat in degrees (`-90` looks
along `+y` with `+x` to the right, `0` looks along `-x`), `view.el` is how
high it is (`0` level, `90` straight down). A step may carry its own `view`.

A mark or arrow end is a point `[x, y, z]` or a body part: `blue.` or `red.`
plus `head`, `chest`, `hips`, `lh`, `rh`, `le`, `re`, `lk`, `rk`, `lf`,
`rf`, `lsh`, `rsh`, `lhip`, `rhip`. Marks are numbered in order and listed
under the picture: a hollow yellow ring sits on the body part and a line joins
it to its number, so the number never covers the hand or knee. Use at most
four per step.

A step may carry `"zoom": { "at": "red.rh", "r": 0.45 }`: the picture then
shows a close-up of radius `r` meters around that point or body part instead
of both whole bodies. Use it for small details (a grip, a figure four,
crossed wrists). The camera glides in and out, and the child can tap Zoom out.

Every other step is framed on its own figures and arrows, as large as they
fit, and the framing glides from step to step. Blind tests in round seven
scored this 3.4 of 5 against 2.5 for one frame sized for the whole move,
where figures were often small. The same tests kept jacket lapels (front and
back look different) and mitten hands, and threw out two ideas: dashed
outlines for covered limbs (clutter on the very spot the marks point at) and
a paler partner (it blends with skin).

Choosing the camera for ground work (round eight, 91 ground pictures, three
blind judges, each pose drawn at its old camera and two or three lower
ones): a camera lower than el 35 or side-on to the body on the bottom won
clearly on 43 pictures and the old one stayed on 48. Two more judges then
compared old against new on the 43 and chose new in 74 of 86 votes; two
steps that lost that check or a later review kept their old camera, so 41
changed. Start a ground step side-on to the bottom body (az at a right
angle to its spine) at el 20 to 32: it shows who is on top and spreads the
marks along each body. Go higher (el 45 and up) when the side-on camera
puts one head or body in front of the detail: a figure four on the mat, or
two bodies lying across each other at a right angle. A collar grip from
mount read best low and from past the bottom person's head. These are
starting points, not rules: draw both and test before keeping either.

A step may carry `"verdict": "wrong"` or `"right"`: a red cross or a green
tick in the corner, for a mistake picture and its fix.

A step may also carry `"ghost": "red"` (or `"blue"`): that figure is drawn
faded so the body behind it shows through. Use it when one body hides the
detail the step is about. The child can switch it with the See through button.

Between steps the widget glides every pose point in a straight line and
solves the joints again, so keep each figure's layout sensible from one step
to the next (do not swap which way a body lies unless the move does).

## Checking a pose

```
node scripts/jiu_jitsu/render.mjs /tmp/out.png scripts/jiu_jitsu/moves/trap-and-roll.json
```

Each step is drawn three times: the lesson view, the same from the far side,
and from above. Pose problems print to the terminal and show in red.
The `pos-*.json` move files (closed guard, half guard, side control, knee on
belly, mount, back mount, turtle) are checked starting shapes for new moves.

### The blind test

```
node scripts/jiu_jitsu/render.mjs --blind /tmp/out.png scripts/jiu_jitsu/moves/trap-and-roll.json
```

`--blind` draws only what the child sees, one large picture per step, with
no words. Show it to someone (or a fresh agent) who knows jiu jitsu but not
which move it is, and ask what each picture shows. A picture they cannot
read is not done, whatever the pose numbers say. What the first round of
blind tests taught: keep one camera side through a move (a mirrored view
reads as a new step), look at bodies lying across each other at a right
angle from above (and at other ground work from low and side-on),
never let heads overlap, make consecutive steps visibly different, start
arrows on the part that moves, and use close-ups only after a wide picture.

## The widgets

A scene is `figures`, `marks`, `arrows`, `view`, `zoom`, `ghost` and `verdict`. A card and
a quiz are each one scene; a move is a list of them. With no `view` the
widgets look from az -65, el 22 (`render.mjs` uses az -90, el 18), so give
every move a `view`. A widget that cannot draw its content shows a note and
never holds Next.

- `grapple-move`: `{ steps, view }`. Next step, Back, Play the move. Goal
  `seen-all`: every step has been shown. One step makes a plain picture.
- `grapple-cards`: `{ cards: [{ ...scene, q, a: [lines] }] }`. Say the
  answer, tap to check, then Got it or Again. Goal `all-known`. Cards draw no marks: the answer
  lines are the content.
- `grapple-quiz`: `{ ...scene, question, choices, answer, explain }`. Goal
  `solved`. Marks stay hidden until the answer is right.

- `real-look`: `{ photos: [{ src, caption, credit }], video: { id, title, by, start } }`.
  The "See it for real" step: real photographs of the position and a real
  coach teaching the move. Photos are files under
  `public/content/jiu-jitsu/photos/`; a video is a bare YouTube id, shown as a
  plain play tile until tapped (nothing loads from YouTube before that), then
  played in YouTube's privacy-enhanced player, sandboxed so its links cannot
  leave the app. It never holds Next. `scripts/jiu_jitsu/media.json` says which move
  gets what, and `scripts/jiu_jitsu/MEDIA.md` lists every source and license.

Drag the picture sideways to walk around it; Top view looks straight down;
See through fades the partner, then you, then neither.
