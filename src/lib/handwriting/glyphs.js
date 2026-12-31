// Manuscript centerlines for a 300 × 340 page. The top, middle, writing and
// tail lines sit at 50, 150, 250 and 310. Each new path means lift your finger.
// Curves follow the pen, so their start points and winding matter.
const stroke = (d, cue) => ({ d, cue })
const tall = x => stroke(`M ${x} 50 L ${x} 250`, 'Start at the top. Pull straight down.')
const short = x => stroke(`M ${x} 150 L ${x} 250`, 'Start at the middle line. Pull down.')
const dot = x => ({ ...stroke(`M ${x} 94 L ${x} 95`, 'Tap to add the dot.'), dot: true })
const oval = () => stroke(
  'M 196 180 C 189 160 173 150 150 150 C 122 150 104 170 104 200 C 104 230 122 250 150 250 C 173 250 189 240 196 220 L 196 180',
  'Curve up and left, around the bottom and back up.',
)
const bowl = () => stroke(
  'M 104 180 C 111 160 127 150 150 150 C 178 150 196 170 196 200 C 196 230 178 250 150 250 C 127 250 111 240 104 220',
  'Curve up and right, around and back to the line.',
)
const hump = () => stroke(
  'M 106 185 C 118 136 194 138 194 191 L 194 250',
  'Go up and over, then straight down.',
)

export const glyphs = {
  0: [
    stroke('M 150 50 C 60 50 60 250 150 250 C 240 250 240 50 150 50', 'Start at the top. Curve left, down, around and back up.'),
  ],
  1: [tall(150)],
  2: [
    stroke('M 83 103 C 96 26 213 36 213 104 Q 213 133 175 166 L 80 250 L 220 250', 'Curve over, slide down left, then across to the right.'),
  ],
  3: [
    stroke('M 90 82 C 116 30 213 43 213 99 Q 213 146 142 146 C 245 146 237 250 152 250 Q 106 250 84 216', 'Curve to the middle, then curve to the bottom.'),
  ],
  4: [
    stroke('M 98 50 L 70 183 L 233 183', 'Go down a little to the left, then across to the right.'),
    tall(186),
  ],
  5: [
    stroke('M 103 50 L 93 140 C 138 113 217 126 217 186 C 217 251 129 272 83 222', 'Pull down, curve out and around to the left.'),
    stroke('M 103 50 L 212 50', 'Add the top from left to right.'),
  ],
  6: [
    stroke('M 202 50 C 134 58 86 128 86 186 C 86 222 111 250 150 250 C 236 250 236 123 155 123 Q 108 123 86 186', 'Curve down to the left. Loop around and back to the side.'),
  ],
  7: [
    stroke('M 76 50 L 223 50 L 112 250', 'Go across the top, then slide down left.'),
  ],
  8: [
    stroke('M 150 50 C 76 50 65 111 150 149 C 246 192 229 250 150 250 C 71 250 54 192 150 149 C 235 111 224 50 150 50', 'Curve left, cross the middle, loop below and cross back up.'),
  ],
  9: [
    stroke('M 212 111 C 212 30 88 30 88 111 C 88 192 212 192 212 111', 'Curve up and left, around and back to your start.'),
    stroke('M 212 111 L 212 250', 'Pull straight down the right side.'),
  ],

  A: [
    stroke('M 150 50 L 65 250', 'Start at the top. Slide down left.'),
    stroke('M 150 50 L 235 250', 'Go back to the top. Slide down right.'),
    stroke('M 99 170 L 201 170', 'Cross from left to right.'),
  ],
  B: [
    tall(88),
    stroke('M 88 50 L 151 50 C 235 50 235 146 151 146 L 88 146', 'From the top, curve right and back to the middle.'),
    stroke('M 88 146 L 157 146 C 250 146 250 250 157 250 L 88 250', 'From the middle, curve right and back to the bottom.'),
  ],
  C: [
    stroke('M 226 84 C 210 62 185 50 155 50 C 38 50 38 250 155 250 Q 202 250 226 216', 'Start high on the right. Curve left, down and around.'),
  ],
  D: [
    tall(82),
    stroke('M 82 50 L 131 50 C 259 50 259 250 131 250 L 82 250', 'Go back to the top. Make one big curve to the bottom.'),
  ],
  E: [
    tall(89),
    stroke('M 89 50 L 217 50', 'Go right across the top.'),
    stroke('M 89 150 L 196 150', 'Go right across the middle.'),
    stroke('M 89 250 L 217 250', 'Go right across the bottom.'),
  ],
  F: [
    tall(92),
    stroke('M 92 50 L 220 50', 'Go right across the top.'),
    stroke('M 92 150 L 199 150', 'Go right across the middle.'),
  ],
  G: [
    stroke('M 226 84 C 210 62 185 50 155 50 C 38 50 38 250 155 250 Q 202 250 226 222 L 226 158 L 162 158', 'Make a big C. Go up a little, then in to the left.'),
  ],
  H: [
    tall(80), tall(220),
    stroke('M 80 150 L 220 150', 'Join the sides from left to right.'),
  ],
  I: [
    tall(150),
    stroke('M 91 50 L 209 50', 'Go right across the top.'),
    stroke('M 91 250 L 209 250', 'Go right across the bottom.'),
  ],
  J: [
    stroke('M 195 50 L 195 192 C 195 268 82 270 82 192', 'Pull down, then hook left and up.'),
    stroke('M 124 50 L 240 50', 'Go right across the top.'),
  ],
  K: [
    tall(83),
    stroke('M 218 50 L 83 161', 'Slide down left to the tall line.'),
    stroke('M 125 126 L 224 250', 'Slide down right from the slant.'),
  ],
  L: [
    tall(89),
    stroke('M 89 250 L 220 250', 'Go right along the bottom.'),
  ],
  M: [
    tall(64),
    stroke('M 64 50 L 150 204 L 236 50', 'From the top left, go down and back up to make a V.'),
    tall(236),
  ],
  N: [
    tall(79),
    stroke('M 79 50 L 221 250', 'From the top left, slide down to the right.'),
    tall(221),
  ],
  O: [
    stroke('M 150 50 C 37 50 37 250 150 250 C 263 250 263 50 150 50', 'Start at the top. Curve left, down, around and back up.'),
  ],
  P: [
    tall(86),
    stroke('M 86 50 L 155 50 C 244 50 244 159 155 159 L 86 159', 'From the top, curve right and back to the tall line.'),
  ],
  Q: [
    stroke('M 150 50 C 37 50 37 250 150 250 C 263 250 263 50 150 50', 'Start at the top. Make a big O.'),
    stroke('M 171 195 L 247 250', 'Slide down right to make a little tail.'),
  ],
  R: [
    tall(86),
    stroke('M 86 50 L 155 50 C 244 50 244 150 155 150 L 86 150', 'From the top, curve right and back to the middle.'),
    stroke('M 147 150 L 223 250', 'Slide down right from the middle.'),
  ],
  S: [
    stroke('M 216 83 C 201 59 175 50 147 50 C 71 50 59 124 149 148 C 256 176 226 250 149 250 Q 103 250 78 215', 'Curve left and around, then turn back the other way.'),
  ],
  T: [
    tall(150),
    stroke('M 65 50 L 235 50', 'Go right across the top.'),
  ],
  U: [
    stroke('M 77 50 L 77 177 C 77 274 223 274 223 177 L 223 50', 'Go down, round the bottom and go back up.'),
  ],
  V: [
    stroke('M 66 50 L 150 250 L 234 50', 'Slide down to a point, then up to the right.'),
  ],
  W: [
    stroke('M 43 50 L 94 250 L 150 50 L 206 250 L 257 50', 'Slide down, up, down and up again.'),
  ],
  X: [
    stroke('M 75 50 L 225 250', 'Start on the left. Slide down right.'),
    stroke('M 225 50 L 75 250', 'Start on the right. Cross down left.'),
  ],
  Y: [
    stroke('M 68 50 L 150 155', 'Slide down right to the middle.'),
    stroke('M 232 50 L 150 155 L 150 250', 'Meet in the middle, then pull straight down.'),
  ],
  Z: [
    stroke('M 74 50 L 226 50 L 74 250 L 226 250', 'Go right, slide down left, then go right again.'),
  ],

  a: [oval(), short(196)],
  b: [tall(104), bowl()],
  c: [
    stroke('M 192 166 Q 176 150 152 150 C 89 150 89 250 152 250 Q 176 250 192 234', 'Start near the middle line. Curve left, down and around.'),
  ],
  d: [oval(), tall(196)],
  e: [
    stroke('M 104 198 L 196 198 C 196 170 179 150 151 150 C 88 150 88 250 151 250 Q 175 250 191 234', 'Go right, then up and around like a little c.'),
  ],
  f: [
    stroke('M 192 61 C 174 42 132 45 132 91 L 132 250', 'Curve over to the left and pull straight down.'),
    stroke('M 88 150 L 182 150', 'Cross from left to right.'),
  ],
  g: [
    oval(),
    stroke('M 196 150 L 196 264 C 196 296 178 310 147 310 Q 120 310 104 291', 'Start at the middle line. Go down below the line and hook left.'),
  ],
  h: [tall(106), hump()],
  i: [short(150), dot(150)],
  j: [
    stroke('M 169 150 L 169 267 Q 169 310 136 310 Q 119 310 109 298', 'Go down below the line and hook left.'),
    dot(169),
  ],
  k: [
    tall(105),
    stroke('M 191 150 L 105 207', 'Start at the middle line. Slide down left to the tall line.'),
    stroke('M 134 188 L 199 250', 'Slide down right from the slant.'),
  ],
  l: [tall(150)],
  m: [
    short(76),
    stroke('M 76 184 C 84 138 150 137 150 187 L 150 250', 'Go up and over, then straight down.'),
    stroke('M 150 184 C 158 138 224 137 224 187 L 224 250', 'Go up and over once more, then down.'),
  ],
  n: [short(106), hump()],
  o: [
    stroke('M 150 150 C 86 150 86 250 150 250 C 214 250 214 150 150 150', 'Start on the middle line. Curve left, down, around and back up.'),
  ],
  p: [
    stroke('M 104 150 L 104 310', 'Start at the middle line. Pull down below the bottom line.'),
    bowl(),
  ],
  q: [
    oval(),
    stroke('M 196 150 L 196 310 L 229 277', 'Pull down below the line, then flick up to the right.'),
  ],
  r: [
    short(119),
    stroke('M 119 191 Q 135 150 170 150 L 187 150', 'Curve up and over to the right.'),
  ],
  s: [
    stroke('M 186 165 Q 174 150 149 150 C 105 150 101 186 149 199 C 204 214 191 250 149 250 Q 121 250 110 233', 'Curve left and around, then turn back the other way.'),
  ],
  t: [
    stroke('M 150 82 L 150 250', 'Start just below the top. Pull straight down.'),
    stroke('M 104 150 L 196 150', 'Cross from left to right.'),
  ],
  u: [
    stroke('M 106 150 L 106 208 C 106 263 182 263 194 215', 'Go down, round the bottom and curve up.'),
    short(194),
  ],
  v: [
    stroke('M 100 150 L 150 250 L 200 150', 'Slide down to a point, then up to the right.'),
  ],
  w: [
    stroke('M 68 150 L 108 250 L 150 150 L 192 250 L 232 150', 'Slide down, up, down and up again.'),
  ],
  x: [
    stroke('M 105 150 L 195 250', 'Start on the left. Slide down right.'),
    stroke('M 195 150 L 105 250', 'Start on the right. Cross down left.'),
  ],
  y: [
    stroke('M 97 150 L 150 250', 'Slide down right to the bottom line.'),
    stroke('M 203 150 L 118 310', 'Slide down left, past the bottom line.'),
  ],
  z: [
    stroke('M 104 150 L 196 150 L 104 250 L 196 250', 'Go right, slide down left, then go right again.'),
  ],
}
