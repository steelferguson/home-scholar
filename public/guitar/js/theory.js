// Music theory helpers shared by the page and the build-time validator.
(function (root) {
  const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  // Open string pitch classes, string 6 (low E) to string 1 (high E).
  const OPEN = [4, 9, 2, 7, 11, 4];
  const OPEN_MIDI = [40, 45, 50, 55, 59, 64];

  // Chord formulas as semitones above the root.
  const QUAL = {
    '': [0, 4, 7], 'm': [0, 3, 7], '5': [0, 7],
    '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10], 'mmaj7': [0, 3, 7, 11],
    'sus2': [0, 2, 7], 'sus4': [0, 5, 7], '7sus4': [0, 5, 7, 10], '7sus2': [0, 2, 7, 10],
    'add9': [0, 4, 7, 2], 'madd9': [0, 3, 7, 2], 'add11': [0, 4, 7, 5], 'madd11': [0, 3, 7, 5],
    '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], '69': [0, 4, 7, 9, 2],
    '9': [0, 4, 7, 10, 2], 'maj9': [0, 4, 7, 11, 2], 'm9': [0, 3, 7, 10, 2],
    'm11': [0, 3, 7, 10, 5], '11': [0, 7, 10, 2, 5], '13': [0, 4, 7, 10, 9],
    'dim': [0, 3, 6], 'dim7': [0, 3, 6, 9], 'm7b5': [0, 3, 6, 10], 'aug': [0, 4, 8],
    '7#9': [0, 4, 7, 10, 3], '7b9': [0, 4, 7, 10, 1], 'maj7sus2': [0, 2, 7, 11],
    '7#5': [0, 4, 8, 10], 'maj7#11': [0, 4, 7, 11, 6]
  };
  const ALIAS = { 'sus': 'sus4', 'M7': 'maj7', 'min': 'm', 'min7': 'm7', '+': 'aug', 'm(add9)': 'madd9', '(add9)': 'add9', 'add2': 'add9', 'add4': 'add11', 'madd4': 'madd11', '6/9': '69', 'dom7': '7', 'ø': 'm7b5', 'o': 'dim', 'o7': 'dim7' };

  function pc(note) {
    const m = /^([A-G])([#b]?)$/.exec(note);
    if (!m) return null;
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
    return (base + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  }
  function noteName(p, flats) { return (flats ? FLAT : SHARP)[((p % 12) + 12) % 12]; }

  // "F#m7/E" -> {root, quality, bass, tones[]} or null.
  function parseChord(name) {
    let m = /^([A-G][#b]?)(.*)$/.exec(name);
    if (!m) return null;
    let rest = m[2], bass = null;
    if (rest !== '6/9') {
      const s = /^(.*)\/([A-G][#b]?)$/.exec(rest);
      if (s) { rest = s[1]; bass = pc(s[2]); }
    }
    if (ALIAS[rest] !== undefined) rest = ALIAS[rest];
    if (QUAL[rest] === undefined) return null;
    const r = pc(m[1]);
    return { root: r, quality: rest, bass: bass, tones: QUAL[rest].map(i => (r + i) % 12) };
  }

  // "x32010" or "x-10-12-12-11-10" -> [null,3,2,0,1,0]
  function parseFrets(str) {
    const s = String(str).trim();
    const parts = /[-\s,]/.test(s) ? s.split(/[-\s,]+/) : s.split('');
    if (parts.length !== 6) return null;
    const out = parts.map(p => (/^x$/i.test(p) ? null : parseInt(p, 10)));
    return out.some(v => v !== null && isNaN(v)) ? null : out;
  }

  // Returns a list of problems; empty list means the shape really is that chord.
  function checkShape(name, fretStr) {
    const ch = parseChord(name), fr = parseFrets(fretStr), errs = [];
    if (!ch) return ['unknown chord name ' + name];
    if (!fr) return ['bad fret string ' + fretStr];
    const played = [];
    fr.forEach((f, i) => { if (f !== null) played.push({ midi: OPEN_MIDI[i] + f, p: (OPEN[i] + f) % 12 }); });
    if (played.length < 2) return ['fewer than two notes'];
    const allowed = new Set(ch.tones); if (ch.bass !== null) allowed.add(ch.bass);
    played.forEach(n => { if (!allowed.has(n.p)) errs.push('note ' + noteName(n.p) + ' is not in ' + name); });
    const have = new Set(played.map(n => n.p));
    QUAL[ch.quality].forEach((iv, k) => {
      if (iv === 7 && QUAL[ch.quality].length > 2) return; // the fifth may be left out
      if (ch.quality === '11' || ch.quality === '13' || ch.quality === '69') { if (k > 0 && iv !== 10 && iv !== QUAL[ch.quality][QUAL[ch.quality].length - 1]) return; }
      if (!have.has((ch.root + iv) % 12)) errs.push('missing ' + noteName((ch.root + iv) % 12) + ' in ' + name);
    });
    const low = played.reduce((a, b) => (b.midi < a.midi ? b : a));
    const want = ch.bass !== null ? ch.bass : ch.root;
    if (low.p !== want) errs.push('lowest note is ' + noteName(low.p) + ', expected ' + noteName(want));
    const fretted = fr.filter(f => f !== null && f > 0);
    if (fretted.length && Math.max.apply(null, fretted) - Math.min.apply(null, fretted) > 4) errs.push('stretch wider than 4 frets');
    return errs;
  }

  const api = { SHARP, FLAT, OPEN, OPEN_MIDI, QUAL, pc, noteName, parseChord, parseFrets, checkShape };
  root.Theory = api;
})(typeof window !== 'undefined' ? window : globalThis);
