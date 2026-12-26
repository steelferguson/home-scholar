# Authoring spec: Fretwork guitar course

A self-study web course for an adult who has played guitar for about six months (knows open
chords G C D E A Em Am Dm, can change between them slowly, can strum basic down-up patterns,
has seen tab). The course takes them to solid intermediate: hundreds of songs, barre chords,
power chords, riffs, and a real understanding of WHY things work (theory tied to the fretboard).

The learner's own words: "I want to understand how to do the same chord shapes lower and how
they change to different chords. Why and how." Keep answering that question everywhere it fits.

## Voice

- Direct, warm, concrete. Second person. Short sentences. A good private teacher, not a textbook.
- Explain the why before the rule. Always tie theory to something the hands do.
- No em dashes anywhere. No emoji. No "it's worth noting", no "not X, but Y" constructions.
- American note names (half step, whole step, measure/bar). Strings numbered 1 (thin high e) to 6 (thick low E).
- Be accurate. If you are not sure of a fact, leave it out. Every chord shape and every tab is
  machine-checked or reviewed by another musician afterward.

## Copyright rules (strict)

- NEVER write song lyrics, not even one line.
- NEVER tab out the melody, riff, solo or intro of a copyrighted song (anything written after ~1925).
  You may NAME the song, say what technique or scale its riff uses, which strings/position it lives in,
  and give its chord progression. Chord progressions, keys, tempos, capo positions and strumming
  patterns are fine.
- Full tabs are welcome for: your own original exercises and riffs, scales, arpeggios, generic patterns
  (12-bar shuffle, Travis picking), and public-domain / traditional pieces.

## Lesson fragments (lessons/*.html)

An HTML fragment, injected into a page that already shows the lesson title. No html/head/body,
no h1, no script, no style, no img, no inline style attributes. Use:

- `<h2>` for sections, `<h3>` for sub-sections, `<p>`, `<ul>/<ol>`, `<table>` (simple, with `<thead>`), `<strong>`, `<em>`.
- `<div class="callout"><strong>Why it works.</strong> ...</div>` for a key insight (use sparingly, 2-5 per lesson).
- `<div class="try"><h3>Play it</h3> ...</div>` for a hands-on exercise box. Lots of these.
- `<div class="row"> ... </div>` to lay several chord boxes (or other small things) side by side.
- `<p class="lead">` for the opening paragraph.
- End every module lesson with `<h2>Checkpoint</h2>` and a `<ul class="check">` of 4-7 things the
  learner should be able to do before moving on. The page adds the module's song list after it automatically.

### Diagram elements (the page turns these into drawings; never self-close them)

**Chord box**
`<g-chord name="G"></g-chord>` looks the shape up in the library (all common open chords, plus E-shape and
A-shape barre chords and power chords for every root; common slash chords).
`<g-chord name="Cadd9" frets="x32033"></g-chord>` forces a shape. Frets are string 6 to string 1, `x` = muted,
`0` = open. For frets above 9 use dashes: `frets="x-10-12-12-11-10"`.
Optional `label="E shape at fret 3"` changes the caption. Add the bare attribute `inv` when the lowest
note is on purpose not the root (inversions, top-string triads): `<g-chord name="C" frets="xxx553" inv></g-chord>`.
The validator computes the notes of every shape and rejects one that does not spell the named chord.
Chord name vocabulary: C, Cm, C5, C7, Cmaj7, Cm7, Csus2, Csus4, C7sus4, Cadd9, Cmadd9, C6, Cm6, C9, Cmaj9, Cm9,
Cdim, Cdim7, Cm7b5, Caug, C7#9, C11, C13, plus slash bass like D/F#. Sharps as `#`, flats as `b` (Bb, F#m).

**Tab**
```
<g-tab>
  Count: 1   &   2   &   3   &   4   &
e|-----------------|-----------------|
B|-----------------|-----------------|
G|-----------------|-----------------|
D|-----2-----2-----|-----2-----2-----|
A|-----2-----2-----|-----0-----0-----|
E|-0-------0-------|-3-------3-------|
</g-tab>
```
Rules: exactly six string lines per system, labelled `e B G D A E` top to bottom (thin string on top), every
line the same length, bar lines `|` in the same columns, at most 76 characters wide. Start a second system
after a blank line for longer pieces. Lines that do not start with a string label are annotations
(counts, chord names, pick strokes, "let ring"); align them by column with the notes below. Symbols:
`h` hammer-on, `p` pull-off, `/` slide up, `\` slide down, `b` bend (`7b9` = bend fret 7 to pitch of fret 9),
`r` release, `~` vibrato, `x` muted note, `PM` in an annotation line for palm mute. Do not use `<`, `>` or `&` inside
a tab except `&` in count lines, which must be written `&amp;`. Space notes proportionally to their rhythm
(for eighth notes give every eighth the same width). Double-check every fret number against the note you intend.

**Strumming pattern**
`<g-strum pattern="D . D U . U D U" time="4/4"></g-strum>`
One token per slot, space separated: `D` down, `U` up, `.` hand keeps moving but misses the strings,
`x` muted percussive hit, `d`/`u` light ghost strum, `>D`/`>U` accented, `B` single bass note.
Slot count sets the grid: in 4/4, 4 slots = quarters, 8 = eighths, 16 = sixteenths, 12 = triplets;
3/4 takes 3, 6 or 12; 6/8 takes 6 or 12; 12/8 takes 12. Down strums belong on the numbered beats
(and on "&" when counting sixteenths); keep the constant down-up motion honest.

**Fretboard map**
`<g-fret from="0" to="5" dots="6/3/*G 5/2/B 4/0/D 3/0/G 2/0/B 1/3/*G" title="G major chord tones"></g-fret>`
Each dot is `string/fret/label`; string 1 is the thin e (drawn on top, like tab). Label is up to 3 characters
(note name, interval like `b3`, finger number). A leading `*` highlights the dot as a root. Range at most 15 frets.

**Slide-a-shape widget (interactive)**
`<g-slide shape="E"></g-slide>` shows a chord shape with a slider that moves it up the neck and names
the resulting chord and its notes. Shapes: E, Em, E7, Em7, A, Am, A7, Am7, Amaj7, power6, power5, C, G, D, Dm.
Optional `start="3"`.

**Progression bars**
`<g-prog>| G | D | Em | C |</g-prog>` draws one box per bar. Two chords in a bar: `| G D |`. Repeat: add ` x2` at the end.

### Validate before you finish
Run: `node scripts/guitar/validate.mjs public/guitar/lessons/yourfile.html` from the repo root. Fix every ERROR. Then re-read
your tabs and chord shapes once more as a guitarist: play each in your head, check the fret numbers give
the notes you describe.

## Song files (parts/songs-*.json)

A JSON array of song objects. Only include songs whose chords you know with confidence in the
standard, widely played arrangement. Popular, well-known songs only.

```json
{
  "id": "artist-short-title",              // lowercase, hyphens, unique
  "title": "Song Title",
  "artist": "Artist",
  "year": 1994,
  "genre": "Rock",                         // Rock, Pop, Folk, Country, Blues, Punk, Metal, Grunge, Indie, Soul, Reggae, Classic Rock, Alternative, Singer-Songwriter, Traditional
  "category": "open",                      // open | power | barre | color | riff | fingerstyle
  "level": 2,                              // 1 easiest (three open chords, slow) to 5 (hard intermediate)
  "module": 2,                             // 1-12: the course module after which the learner can play it (see module list)
  "key": "G major",                        // the SOUNDING key of the recording
  "capo": 0,                               // 0-9. With a capo, write every chord as the SHAPE played, not the sounding chord
  "tuning": "standard",                    // "standard", "drop D", "half step down"
  "tempo": 96,                             // bpm, approximate
  "time": "4/4",                           // 2/4 3/4 4/4 6/8 12/8 2/2
  "chords": ["G", "D", "Em", "C"],         // every chord used, as played shapes
  "shapes": {"Cadd9": "x32033"},           // optional: exact voicing for any chord (required for chords the library lacks)
  "sections": [
    {"name": "Verse", "prog": "| G | D | Em | C |"},
    {"name": "Chorus", "prog": "| C | G | D | D | x2"}
  ],
  "strum": [
    {"name": "Main", "pattern": "D . D U . U D U", "time": "4/4", "note": "Optional one-line tip"}
  ],
  "roadmap": [                             // the whole song, start to finish, in order
    {"part": "Intro", "play": "Verse", "times": 1, "note": "Guitar alone"},
    {"part": "Verse 1", "play": "Verse", "times": 2},
    {"part": "Chorus", "play": "Chorus"},
    {"part": "Outro", "play": "Chorus", "note": "Repeat and fade"}
  ],
  "roadmapSure": true,                     // false when you are not sure of the order or the repeat counts
  "riff": "Riff songs only: describe in words how the riff is built (strings, position, scale, technique). No tab.",
  "tips": "Two or three sentences on what makes it tricky and how to practice it.",
  "theory": "One or two sentences: the progression in Roman numerals and what concept it shows."
}
```

Rules:
- `sections[].prog`: bars separated by `|`. Each bar holds 1-4 chord names separated by spaces (the bar is
  split evenly). `%` repeats the previous bar. `N.C.` = no chord. Optional ` x2` / ` x4` at the end repeats the line.
  Every chord token must appear in `chords`, and every chord in `chords` must be used.
- Give the real song form in 2-5 sections (Intro, Verse, Pre-Chorus, Chorus, Bridge...). Simplify sensibly;
  say so in tips when you have simplified.
- `roadmap`: 3 to 16 steps. `part` is what the listener would call it (Intro, Verse 1, Solo, Outro), at most
  30 characters. `play` is the exact `name` of the section whose bars are played there (an intro over the verse
  chords has `play: "Verse"`), or `""` when nothing charted is played (a drum break), and then `note` says what
  happens. `times` (optional) is how many times the whole section is played as charted: a section charted `x2` with `times` 2 is four passes of its bars. `note`
  (optional, at most 90 characters) is a cue for the player: who plays, what changes, how it ends. Never quote
  or paraphrase lyrics, and use no quotation marks. Every section must be played at least once. Set
  `roadmapSure` to false rather than guess when you do not remember the order or the counts well.
- `strum`: 1 or 2 patterns that fit the feel of the record, using the token rules above.
- `tips` max 400 characters, `theory` max 300, `riff` max 400.
- No lyrics, no melody tab, no riff tab.
- Validate: `node scripts/guitar/validate.mjs scripts/guitar/parts/songs-yourfile.json` and fix every ERROR. The validator
  computes the notes of each shape, so a wrong `shapes` voicing will be caught.

## Module list (for cross-references and the song `module` field)

1. Reading the map: tab, chord boxes, rhythm counting, the practice routine
2. The strumming engine: constant motion, eighths, sixteenths, accents, muting, 3/4 and 6/8
3. The fretboard and the musical alphabet: half steps, whole steps, octaves, finding any note
4. Power chords: root on string 6 and 5, palm muting, drop D
5. The major scale and how chords are built: intervals, triads, chord formulas
6. Barre chords: the E shape and A shape, why moving a shape changes the chord
7. Keys and the number system: the chords in a key, I IV V vi, transposing, the capo
8. CAGED: five shapes for every chord, triads up the neck
9. Color chords: sevenths, sus, add9, slash chords
10. Pentatonic and blues: five boxes, bends, hammer-ons, the 12-bar blues
11. Minor keys, modes, borrowed chords, the circle of fifths
12. Fingerstyle, arpeggios, learning songs by ear, where to go next

A song's `module` is the earliest module whose skills are enough to play it: open-chord strummers 1-2,
power-chord songs 4, songs needing F/Bm/barres 6, capo songs 7, color-chord songs 9, blues/lead-riff songs 10,
fingerpicked songs 12.
