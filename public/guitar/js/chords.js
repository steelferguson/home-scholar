// Chord shape library. Curated open shapes first; anything else is built from a movable shape.
(function (root) {
  const T = root.Theory;

  // name: [frets, fingers]
  const OPEN_SHAPES = {
    'C': ['x32010', 'x32010'], 'A': ['x02220', 'x01230'], 'G': ['320003', '210003'], 'E': ['022100', '023100'], 'D': ['xx0232', 'xx0132'],
    'Am': ['x02210', 'x02310'], 'Em': ['022000', '023000'], 'Dm': ['xx0231', 'xx0231'],
    'F': ['133211', '134211'], 'Fmaj7': ['xx3210', 'xx3210'],
    'C7': ['x32310', 'x32410'], 'A7': ['x02020', 'x02030'], 'G7': ['320001', '320001'], 'E7': ['020100', '020100'], 'D7': ['xx0212', 'xx0213'], 'B7': ['x21202', 'x21304'],
    'Am7': ['x02010', 'x02010'], 'Em7': ['022030', '023040'], 'Dm7': ['xx0211', 'xx0211'],
    'Cmaj7': ['x32000', 'x32000'], 'Amaj7': ['x02120', 'x02130'], 'Gmaj7': ['320002', '310002'], 'Dmaj7': ['xx0222', 'xx0111'], 'Emaj7': ['021100', '031200'],
    'Asus2': ['x02200', 'x01200'], 'Asus4': ['x02230', 'x01240'], 'Dsus2': ['xx0230', 'xx0130'], 'Dsus4': ['xx0233', 'xx0134'], 'Esus4': ['022200', '023400'],
    'Gsus4': ['330013', '230014'], 'Csus2': ['x30013', 'x30014'], 'Csus4': ['x33011', 'x34011'], 'A7sus4': ['x02030', 'x02030'], 'E7sus4': ['020200', '020300'], 'D7sus4': ['xx0213', 'xx0214'],
    'Cadd9': ['x32033', 'x21034'], 'Gadd9': ['320203', '210304'], 'Dadd9': ['x54230', 'x43120'], 'Eadd9': ['022102', '023104'], 'Aadd9': ['x02420', 'x01310'],
    'Emadd9': ['022002', '023004'], 'Amadd9': ['x02410', 'x02410'], 'Fadd9': ['xx3213', 'xx3214'],
    'E6': ['022120', '023140'], 'A6': ['x02222', 'x01111'], 'D6': ['xx0202', 'xx0102'], 'G6': ['320000', '210000'], 'C6': ['x32210', 'x42310'], 'Am6': ['x02212', 'x02314'], 'Em6': ['022020', '023040'], 'Dm6': ['xx0201', 'xx0201'],
    'G/B': ['x20003', 'x10004'], 'D/F#': ['200232', '100243'], 'C/G': ['332010', '342010'], 'C/B': ['x22010', 'x23010'], 'C/E': ['032010', '032010'],
    'Am/G': ['302210', '402310'], 'Am7/G': ['302010', '302010'], 'Am/F#': ['202210', '203410'], 'G/F#': ['220003', '120004'], 'D/A': ['x00232', 'x00132'], 'A/C#': ['x42220', 'x41110'],
    'E/G#': ['422100', '423100'], 'F/C': ['x33211', 'x34211'], 'Em/D': ['xx0000', 'xx0000'], 'D/C': ['x30232', 'x30142'], 'G/D': ['xx0003', 'xx0003'], 'A/E': ['002220', '001230'],
    'Dm/C': ['x30231', 'x30241'], 'Fmaj7/C': ['x33210', 'x34210'], 'C/D': ['xx0010', 'xx0010'], 'Em7/D': ['xx0030', 'xx0030'],
    'Bm': ['x24432', 'x13421'], 'B': ['x24442', 'x13331'], 'F#m': ['244222', '134111'], 'Bb': ['x13331', 'x13331'], 'Bm7': ['x20202', 'x10203'], 'F#m7': ['242222', '131111'],
    'E5': ['022xxx', '011xxx'], 'A5': ['x022xx', 'x011xx'], 'D5': ['xx023x', 'xx013x']
  };

  // Movable shapes: offsets from the root fret f, string 6 to 1. null = muted.
  const E_SHAPE = {
    '': [0, 2, 2, 1, 0, 0], 'm': [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], 'm7': [0, 2, 0, 0, 0, 0], 'maj7': [0, null, 1, 1, 0, null],
    'sus4': [0, 2, 2, 2, 0, 0], '7sus4': [0, 2, 0, 2, 0, 0], '6': [0, null, -1, 1, 0, null], '5': [0, 2, 2, null, null, null]
  };
  const A_SHAPE = {
    '': [null, 0, 2, 2, 2, 0], 'm': [null, 0, 2, 2, 1, 0], '7': [null, 0, 2, 0, 2, 0], 'm7': [null, 0, 2, 0, 1, 0], 'maj7': [null, 0, 2, 1, 2, 0],
    'sus2': [null, 0, 2, 2, 0, 0], 'sus4': [null, 0, 2, 2, 3, 0], '7sus4': [null, 0, 2, 0, 3, 0], '5': [null, 0, 2, 2, null, null],
    '9': [null, 0, -1, 0, 0, null], 'm9': [null, 0, -2, 0, 0, null], 'maj9': [null, 0, -1, 1, 0, null], '7#9': [null, 0, -1, 0, 1, null],
    'm7b5': [null, 0, 1, 0, 1, null], 'dim': [null, 0, 1, 2, 1, null], 'dim7': [null, 0, 1, -1, 1, null], 'aug': [null, 0, -1, -2, -2, null],
    'add9': [null, 0, 2, 4, 2, 0], 'madd9': [null, 0, 2, 4, 1, 0], '6': [null, 0, 2, 2, 2, 2], 'm6': [null, 0, 2, 2, 1, 2]
  };

  function build(shape, f) {
    const fr = shape.map(o => (o === null ? null : f + o));
    return fr.some(v => v !== null && v < 0) ? null : fr;
  }
  function fretString(fr) {
    const big = fr.some(v => v !== null && v > 9);
    return fr.map(v => (v === null ? 'x' : String(v))).join(big ? '-' : '');
  }

  // Returns {name, frets:[...], fingers:[...]|null, source} or null.
  function getChord(name, override) {
    if (override) { const fr = T.parseFrets(override); return fr ? { name, frets: fr, fingers: null, source: 'custom' } : null; }
    if (OPEN_SHAPES[name]) return { name, frets: T.parseFrets(OPEN_SHAPES[name][0]), fingers: OPEN_SHAPES[name][1].split(''), source: 'open' };
    const ch = T.parseChord(name);
    if (!ch || ch.bass !== null) return null;
    const cands = [];
    if (E_SHAPE[ch.quality]) { let f = (ch.root - 4 + 12) % 12; const fr = build(E_SHAPE[ch.quality], f) || build(E_SHAPE[ch.quality], f + 12); if (fr) cands.push({ fr, src: 'E shape' }); }
    if (A_SHAPE[ch.quality]) { let f = (ch.root - 9 + 12) % 12; const fr = build(A_SHAPE[ch.quality], f) || build(A_SHAPE[ch.quality], f + 12); if (fr) cands.push({ fr, src: 'A shape' }); }
    if (!cands.length) return null;
    const low = c => Math.min.apply(null, c.fr.filter(v => v !== null));
    cands.sort((a, b) => low(a) - low(b));
    return { name, frets: cands[0].fr, fingers: null, source: cands[0].src };
  }

  const api = { OPEN_SHAPES, E_SHAPE, A_SHAPE, getChord, fretString, build };
  root.Chords = api;
})(typeof window !== 'undefined' ? window : globalThis);
