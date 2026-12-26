// Draws chord boxes, tab staves, strumming patterns and fretboard maps as SVG.
(function () {
  const T = window.Theory, C = window.Chords;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ---- Chord box -------------------------------------------------------
  function chordSVG(name, frets, fingers) {
    const fretted = frets.filter(f => f !== null && f > 0);
    const min = fretted.length ? Math.min.apply(null, fretted) : 1;
    const max = fretted.length ? Math.max.apply(null, fretted) : 1;
    const base = max <= 4 ? 1 : min;
    const rows = Math.max(4, max - base + 1);
    const L = 16, TOP = 22, SG = 13, FG = 18, W = 110, H = TOP + rows * FG + 12;
    let s = `<svg class="chord" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(name)} chord: ${esc(C.fretString(frets))}">`;
    for (let r = 0; r <= rows; r++) s += `<line class="c-fret" x1="${L}" x2="${L + 5 * SG}" y1="${TOP + r * FG}" y2="${TOP + r * FG}"/>`;
    for (let i = 0; i < 6; i++) s += `<line class="c-string" x1="${L + i * SG}" x2="${L + i * SG}" y1="${TOP}" y2="${TOP + rows * FG}"/>`;
    if (base === 1) s += `<rect class="c-nut" x="${L - 0.75}" y="${TOP - 3.5}" width="${5 * SG + 1.5}" height="4"/>`;
    else s += `<text class="c-base" x="${L + 5 * SG + 7}" y="${TOP + FG / 2 + 4}">${base}fr</text>`;
    // barre
    const played = frets.map((f, i) => (f === null ? -1 : i)).filter(i => i >= 0);
    const lastPlayed = played[played.length - 1];
    const atMin = frets.map((f, i) => (f === min ? i : -1)).filter(i => i >= 0);
    const hasOpen = frets.some(f => f === 0);
    const barre = fretted.length && !hasOpen && atMin.length >= 2 && frets[lastPlayed] === min;
    if (barre) {
      const y = TOP + (min - base + 0.5) * FG;
      s += `<rect class="c-dot" x="${L + atMin[0] * SG - 5.5}" y="${y - 5.5}" width="${(lastPlayed - atMin[0]) * SG + 11}" height="11" rx="5.5"/>`;
    }
    frets.forEach((f, i) => {
      const x = L + i * SG;
      if (f === null) s += `<text class="c-mark" x="${x}" y="${TOP - 8}" text-anchor="middle">×</text>`;
      else if (f === 0) s += `<circle class="c-open" cx="${x}" cy="${TOP - 12}" r="3.6"/>`;
      else {
        const y = TOP + (f - base + 0.5) * FG;
        if (!(barre && f === min)) s += `<circle class="c-dot" cx="${x}" cy="${y}" r="5.6"/>`;
        if (fingers && /[1-4]/.test(fingers[i])) s += `<text class="c-fing" x="${x}" y="${y + 3}" text-anchor="middle">${fingers[i]}</text>`;
      }
    });
    return s + '</svg>';
  }
  function chordHTML(name, override, label) {
    const c = C.getChord(name, override);
    if (!c) return `<span class="chord-missing">${esc(name)}</span>`;
    return `<span class="chordfig"><span class="chord-cap">${esc(label || name)}</span>${chordSVG(name, c.frets, c.fingers)}</span>`;
  }

  // ---- Tab staff ---------------------------------------------------------
  const TAB_LINE = /^\s*([A-Ga-g][#b]?)?\|/;
  function tabSVG(text) {
    const lines = text.replace(/\t/g, '  ').split('\n').map(l => l.replace(/\s+$/, ''));
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    const CW = 8.6, RH = 16, PAD = 6;
    const cols = Math.max.apply(null, lines.map(l => l.length).concat([10]));
    const W = cols * CW + PAD * 2, H = lines.length * RH + PAD * 2;
    let bg = '', fg = '';
    lines.forEach((line, r) => {
      const y = PAD + r * RH + RH / 2;
      if (TAB_LINE.test(line)) {
        const first = line.indexOf('|');
        bg += `<line class="t-line" x1="${PAD + (first + 0.5) * CW}" x2="${PAD + line.length * CW - CW / 2}" y1="${y}" y2="${y}"/>`;
        const lab = line.slice(0, first).trim();
        if (lab) fg += `<text class="t-lab" x="${PAD + (first - 0.6) * CW}" y="${y + 4}" text-anchor="end">${esc(lab)}</text>`;
        const next = lines[r + 1] && TAB_LINE.test(lines[r + 1]) ? lines[r + 1] : null;
        const re = /[^-|]+/g; let m;
        const body = line.slice(first);
        for (let c = first; c < line.length; c++) {
          if (line[c] === '|' && next && next[c] === '|') bg += `<line class="t-bar" x1="${PAD + (c + 0.5) * CW}" x2="${PAD + (c + 0.5) * CW}" y1="${y}" y2="${y + RH}"/>`;
        }
        while ((m = re.exec(body))) {
          const c0 = first + m.index, n = m[0].length;
          fg += `<rect class="t-bg" x="${PAD + c0 * CW - 0.5}" y="${y - 7}" width="${n * CW + 1}" height="14"/>`;
          fg += `<text class="t-num" x="${PAD + c0 * CW + (n * CW) / 2}" y="${y + 4.5}" text-anchor="middle" ${n > 1 ? `textLength="${n * CW - 1}" lengthAdjust="spacing"` : ''}>${esc(m[0])}</text>`;
        }
      } else {
        const re = /\S+/g; let m;
        while ((m = re.exec(line))) fg += `<text class="t-note" x="${PAD + m.index * CW}" y="${y + 4.5}" textLength="${m[0].length * CW - 1}" lengthAdjust="spacing">${esc(m[0])}</text>`;
      }
    });
    return `<div class="tab-wrap"><svg class="tab" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Guitar tablature">${bg}${fg}</svg></div>`;
  }

  // ---- Strumming pattern -------------------------------------------------
  function strumCounts(n, time) {
    const top = parseInt((time || '4/4').split('/')[0], 10) || 4;
    const beats = time === '12/8' ? 4 : time === '6/8' && n === 6 ? 6 : time === '6/8' ? 6 : top;
    const per = n / beats;
    if (per !== Math.floor(per) || per < 1 || per > 4) return null;
    const sub = { 1: [''], 2: ['', '&'], 3: ['', '&', 'a'], 4: ['', 'e', '&', 'a'] }[per];
    const out = [];
    const six = time === '6/8';
    for (let b = 1; b <= beats; b++) sub.forEach((x, i) => out.push({ t: i === 0 ? String(b) : x, on: i === 0, div: i === 0 && (!six || b === 1 || b === 4) }));
    return out;
  }
  function strumSVG(pattern, time) {
    const tok = pattern.trim().split(/\s+/);
    const counts = strumCounts(tok.length, time) || tok.map((_, i) => ({ t: String(i + 1), on: true, div: true }));
    const CELL = 30, PAD = 8, W = tok.length * CELL + PAD * 2, H = 84;
    let s = `<div class="tab-wrap"><svg class="strum" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Strumming pattern ${esc(pattern)} in ${esc(time || '4/4')}">`;
    tok.forEach((t, i) => {
      const x = PAD + i * CELL + CELL / 2;
      if (counts[i].div && i > 0) s += `<line class="s-div" x1="${x - CELL / 2}" x2="${x - CELL / 2}" y1="6" y2="${H - 6}"/>`;
      const acc = t[0] === '>'; if (acc) t = t.slice(1);
      const soft = t === 'd' || t === 'u';
      const cls = 's-arrow' + (acc ? ' acc' : '') + (soft ? ' soft' : '');
      const y1 = soft ? 26 : 16, y2 = 52;
      if (t === 'D' || t === 'd') s += `<path class="${cls}" d="M${x} ${y1}V${y2}M${x - 6} ${y2 - 8}L${x} ${y2}L${x + 6} ${y2 - 8}"/>`;
      else if (t === 'U' || t === 'u') s += `<path class="${cls}" d="M${x} ${y2}V${y1}M${x - 6} ${y1 + 8}L${x} ${y1}L${x + 6} ${y1 + 8}"/>`;
      else if (t === 'x' || t === 'X') s += `<path class="s-arrow" d="M${x - 6} 28L${x + 6} 40M${x + 6} 28L${x - 6} 40"/>`;
      else if (t === 'B') s += `<text class="s-bass" x="${x}" y="40" text-anchor="middle">B</text>`;
      else s += `<circle class="s-rest" cx="${x}" cy="34" r="2"/>`;
      if (acc) s += `<path class="s-arrow acc" d="M${x - 5} 4L${x + 4} 8L${x - 5} 12" />`;
      s += `<text class="s-count${counts[i].on ? ' on' : ''}" x="${x}" y="74" text-anchor="middle">${counts[i].t}</text>`;
    });
    return s + '</svg></div>';
  }

  // ---- Fretboard map -----------------------------------------------------
  // dots: "6/3/*G 5/5/D" = string/fret/label; a leading * marks a root.
  function fretSVG(from, to, dots, title) {
    from = Math.max(0, from); to = Math.max(from + 2, to);
    const lo = Math.max(1, from), n = to - lo + 1;
    const FW = 46, SG = 22, L = from === 0 ? 52 : 24, TOP = title ? 30 : 12;
    const W = L + n * FW + 14, H = TOP + 5 * SG + 30;
    const fx = f => L + (f - lo) * FW;            // left edge of fret f
    const cx = f => (f === 0 ? L - 16 : fx(f) + FW / 2);
    let s = `<div class="tab-wrap"><svg class="fb" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title || 'Fretboard diagram')}">`;
    if (title) s += `<text class="f-title" x="${L}" y="16">${esc(title)}</text>`;
    for (let f = lo; f <= to; f++) {
      if ([3, 5, 7, 9, 15, 17].includes(f)) s += `<circle class="f-inlay" cx="${cx(f)}" cy="${TOP + 2.5 * SG}" r="5"/>`;
      if (f === 12) s += `<circle class="f-inlay" cx="${cx(f)}" cy="${TOP + 1.5 * SG}" r="5"/><circle class="f-inlay" cx="${cx(f)}" cy="${TOP + 3.5 * SG}" r="5"/>`;
      s += `<text class="f-num" x="${cx(f)}" y="${TOP + 5 * SG + 22}" text-anchor="middle">${f}</text>`;
    }
    for (let f = lo; f <= to + 1; f++) s += `<line class="${f === 1 && from === 0 ? 'f-nut' : 'f-fret'}" x1="${fx(f)}" x2="${fx(f)}" y1="${TOP}" y2="${TOP + 5 * SG}"/>`;
    const names = ['e', 'B', 'G', 'D', 'A', 'E'];
    for (let i = 0; i < 6; i++) {
      const y = TOP + i * SG;
      s += `<line class="f-string" style="stroke-width:${0.8 + i * 0.28}" x1="${fx(lo)}" x2="${fx(to + 1)}" y1="${y}" y2="${y}"/>`;
      s += `<text class="f-sname" x="${from === 0 ? 8 : 8}" y="${y + 4}" text-anchor="middle">${names[i]}</text>`;
    }
    (dots || '').trim().split(/\s+/).filter(Boolean).forEach(d => {
      const p = d.split('/'); const str = +p[0], f = +p[1]; let lab = p.slice(2).join('/');
      if (!(str >= 1 && str <= 6) || isNaN(f) || f < from || f > to) return;
      const rootDot = lab[0] === '*'; if (rootDot) lab = lab.slice(1);
      const x = cx(f), y = TOP + (str - 1) * SG;
      s += `<circle class="f-dot${rootDot ? ' root' : ''}" cx="${x}" cy="${y}" r="9.5"/>`;
      if (lab) s += `<text class="f-lab${rootDot ? ' root' : ''}" x="${x}" y="${y + 3.8}" text-anchor="middle">${esc(lab)}</text>`;
    });
    return s + '</svg></div>';
  }

  // ---- Interactive: slide a shape up the neck ------------------------------
  const SLIDES = {
    'E': { off: [0, 2, 2, 1, 0, 0], rootStr: 0, q: '', t: 'E shape, major' },
    'Em': { off: [0, 2, 2, 0, 0, 0], rootStr: 0, q: 'm', t: 'E shape, minor' },
    'E7': { off: [0, 2, 0, 1, 0, 0], rootStr: 0, q: '7', t: 'E shape, dominant 7' },
    'Em7': { off: [0, 2, 0, 0, 0, 0], rootStr: 0, q: 'm7', t: 'E shape, minor 7' },
    'A': { off: [null, 0, 2, 2, 2, 0], rootStr: 1, q: '', t: 'A shape, major' },
    'Am': { off: [null, 0, 2, 2, 1, 0], rootStr: 1, q: 'm', t: 'A shape, minor' },
    'A7': { off: [null, 0, 2, 0, 2, 0], rootStr: 1, q: '7', t: 'A shape, dominant 7' },
    'Am7': { off: [null, 0, 2, 0, 1, 0], rootStr: 1, q: 'm7', t: 'A shape, minor 7' },
    'Amaj7': { off: [null, 0, 2, 1, 2, 0], rootStr: 1, q: 'maj7', t: 'A shape, major 7' },
    'power6': { off: [0, 2, 2, null, null, null], rootStr: 0, q: '5', t: 'Power chord, root on string 6' },
    'power5': { off: [null, 0, 2, 2, null, null], rootStr: 1, q: '5', t: 'Power chord, root on string 5' },
    'C': { off: [null, 3, 2, 0, 1, 0], rootStr: 1, q: '', t: 'C shape, major' },
    'G': { off: [3, 2, 0, 0, 0, 3], rootStr: 0, q: '', t: 'G shape, major' },
    'D': { off: [null, null, 0, 2, 3, 2], rootStr: 2, q: '', t: 'D shape, major' },
    'Dm': { off: [null, null, 0, 2, 3, 1], rootStr: 2, q: 'm', t: 'D shape, minor' }
  };
  function mountSlide(el) {
    const sh = SLIDES[el.getAttribute('shape')] || SLIDES.E;
    const id = 'slide-' + Math.random().toString(36).slice(2, 8);
    el.innerHTML = `<div class="slide"><div class="slide-out"></div><div class="slide-ctl"><strong>${esc(sh.t)}</strong>
      <label for="${id}">Move the shape up the neck</label>
      <input id="${id}" type="range" min="0" max="12" value="${el.getAttribute('start') || 0}" step="1">
      <p class="slide-txt"></p></div></div>`;
    const out = el.querySelector('.slide-out'), txt = el.querySelector('.slide-txt'), inp = el.querySelector('input');
    const draw = () => {
      const f = +inp.value;
      const frets = sh.off.map(o => (o === null ? null : o + f));
      const rootPc = (T.OPEN[sh.rootStr] + frets[sh.rootStr]) % 12;
      const flats = [1, 3, 5, 8, 10].includes(rootPc);
      const name = T.noteName(rootPc, flats) + sh.q;
      const notes = frets.map((v, i) => (v === null ? null : T.noteName(T.OPEN[i] + v, flats))).filter(Boolean);
      out.innerHTML = `<span class="chordfig"><span class="chord-cap">${esc(name)}</span>${chordSVG(name, frets, null)}</span>`;
      txt.innerHTML = f === 0 ? `Open position: <b>${esc(name)}</b>. The nut is doing the job of your first finger. Notes: ${notes.join(' ')}.`
        : `Shape moved up <b>${f}</b> ${f === 1 ? 'fret' : 'frets'} (${f} ${f === 1 ? 'half step' : 'half steps'}): <b>${esc(name)}</b>. Notes: ${notes.join(' ')}.`;
    };
    inp.addEventListener('input', draw); draw();
  }

  // ---- Progression bars ----------------------------------------------------
  function progHTML(prog) {
    const m = /^(.*?)(?:\s+(x\d+))?\s*$/.exec(prog.trim());
    const bars = m[1].split('|').map(b => b.trim()).filter(Boolean);
    return '<div class="prog">' + bars.map(b => `<span class="bar">${b.split(/\s+/).map(c => `<b>${esc(c)}</b>`).join('')}</span>`).join('') + (m[2] ? `<span class="rep">${m[2].replace('x', '× ')}</span>` : '') + '</div>';
  }

  // ---- A song section as tab: the chord shapes on each strum, with the count ----
  // Which strings one strum sounds. frets run low string to high.
  function strumNotes(frets, tok) {
    const played = frets.map((f, i) => (f === null ? -1 : i)).filter(i => i >= 0);
    const t = tok.replace('>', '');
    if (t === '.' || !played.length) return {};
    const hit = t === 'B' ? played.slice(0, 1) : t === 'U' || t === 'u' ? played.slice(-3) : played;
    return Object.fromEntries(hit.map(i => [i, t === 'x' ? 'x' : String(frets[i])]));
  }
  const STRUM_MARK = { D: '↓', d: '↓', U: '↑', u: '↑', x: 'x', B: 'B', '.': '' };
  // The pattern for a section: the one named after it, or the song's first.
  function patternFor(song, name) {
    const key = name.toLowerCase().split(/\s+/)[0];
    return song.strum.find(p => p.name.toLowerCase().split(/\s+/)[0] === key) || song.strum[0];
  }
  // Returns { text, missing }: tab text for tabSVG, four bars to a row (two for
  // long bars), and the chords that have no shape to show.
  function songTab(song, section) {
    const pat = patternFor(song, section.name), time = pat.time || song.time;
    const tok = pat.pattern.trim().split(/\s+/).map(t => (t === 'X' ? 'x' : t)), n = tok.length;
    const counts = strumCounts(n, time) || tok.map((_, i) => ({ t: String(i + 1) }));
    const bars = [], missing = [];
    section.prog.replace(/\s+x\d+\s*$/, '').split('|').map(b => b.trim()).filter(Boolean).forEach(b => {
      const chords = b.split(/\s+/).filter(c => c !== '%');
      bars.push(chords.length ? chords : bars.length ? bars[bars.length - 1] : ['N.C.']);
    });
    const shape = name => {
      if (name === 'N.C.') return [null, null, null, null, null, null];
      const c = C.getChord(name, song.shapes && song.shapes[name]);
      if (!c && !missing.includes(name)) missing.push(name);
      return c ? c.frets : [null, null, null, null, null, null];
    };
    // Where each chord of a bar starts. Two chords change halfway, or on beat 3 of a
    // 3/4 bar. Three chords are a guess: half a bar, then a quarter each.
    const waltz = time === '3/4' && n % 3 === 0;
    const starts = chords => chords.map((_, i) => (chords.length === 2 && waltz ? [0, 2 * n / 3][i]
      : chords.length === 3 && n % 4 === 0 ? [0, n / 2, 3 * n / 4][i] : Math.floor(i * n / chords.length)));
    const guessed = bars.some(c => c.length === 3 || (c.length === 2 && waltz));
    // A chord the pattern never strums gets one down strum where it starts, or it would not sound.
    const strums = bars.map(chords => {
      const at = starts(chords), out = tok.slice();
      at.forEach((from, i) => {
        const to = i + 1 < at.length ? at[i + 1] : n;
        if (chords[i] === 'N.C.') out.fill('.', from, to);
        else if (out.slice(from, to).every(t => t === '.')) out[from] = 'D';
      });
      return out;
    });
    const slots = bars.map((chords, b) => { const at = starts(chords); return strums[b].map((t, i) => strumNotes(shape(chords[at.filter(x => x <= i).length - 1]), t)); });
    // Columns are two characters wide, or three when a fret has two digits or a chord name needs the room.
    const tight = bars.some(chords => { const at = starts(chords); return chords.some((c, i) => c.length + 1 > ((i + 1 < at.length ? at[i + 1] : n) - at[i]) * 2); });
    const wide = tight || slots.some(bar => bar.some(sl => Object.values(sl).some(v => v.length > 1)));
    const w = wide ? 3 : 2, perRow = n * w <= 18 ? 4 : 2;
    const low = song.tuning === 'drop D' ? 'D' : 'E', labels = ['e', 'B', 'G', 'D', 'A', low];
    const cell = (v, fill) => (v || '').padEnd(w, fill);
    const rows = [];
    for (let r = 0; r < bars.length; r += perRow) {
      const part = bars.slice(r, r + perRow).map((chords, k) => ({ chords, at: starts(chords), slots: slots[r + k], strums: strums[r + k] }));
      // Chord names sit over the column where each one starts, and never run together.
      let names = '';
      part.forEach((b, k) => b.chords.forEach((c, i) => { names = names.padEnd(2 + k * (n * w + 1) + b.at[i] * w); names += (/\S$/.test(names) ? ' ' : '') + c; }));
      rows.push([names]
        .concat(labels.map((lab, li) => lab + '|' + part.map(b => '-' + b.slots.map(sl => cell(sl[5 - li], '-')).join('').slice(0, -1) + '|').join('')))
        .concat(['  ' + part.map(() => ' ' + counts.map(c => cell(c.t, ' ')).join('').slice(0, -1) + ' ').join('').trimEnd(),
          '  ' + part.map(b => ' ' + b.strums.map(t => cell(STRUM_MARK[t.replace('>', '')], ' ')).join('').slice(0, -1) + ' ').join('').trimEnd()]).join('\n'));
    }
    // A line that comes several times in a row is drawn once, with how often to play it.
    const lines = [];
    rows.forEach(row => { const last = lines[lines.length - 1]; if (last && last.row === row) last.times++; else lines.push({ row, times: 1 }); });
    const repeat = +(/\s+x(\d+)\s*$/.exec(section.prog) || [0, 1])[1];
    return { text: lines.map(l => (l.times > 1 ? `  Play this line ${l.times} times\n` : '') + l.row).join('\n\n'), missing, repeat, guessed, pattern: pat.name };
  }
  function songTabHTML(song, section) {
    const tab = songTab(song, section);
    const notes = [];
    if (song.strum.length > 1) notes.push(`Strumming: ${esc(tab.pattern)}.`);
    if (tab.guessed) notes.push('Where the chords change inside a bar here is a best guess: check it against the recording.');
    if (tab.repeat > 1) notes.push(`Play the whole section ${tab.repeat} times.`);
    if (tab.missing.length) notes.push(`No shape on file for ${tab.missing.map(esc).join(', ')}: those bars show the count and strum only.`);
    return tabSVG(tab.text) + (notes.length ? `<p class="note">${notes.join(' ')}</p>` : '');
  }

  function hydrate(rootEl) {
    rootEl.querySelectorAll('g-chord').forEach(el => { el.innerHTML = chordHTML(el.getAttribute('name') || '', el.getAttribute('frets'), el.getAttribute('label')); });
    rootEl.querySelectorAll('g-tab').forEach(el => { el.innerHTML = tabSVG(el.textContent); });
    rootEl.querySelectorAll('g-strum').forEach(el => { el.innerHTML = strumSVG(el.getAttribute('pattern') || '', el.getAttribute('time') || '4/4'); });
    rootEl.querySelectorAll('g-fret').forEach(el => { el.innerHTML = fretSVG(+(el.getAttribute('from') || 0), +(el.getAttribute('to') || 12), el.getAttribute('dots'), el.getAttribute('title')); });
    rootEl.querySelectorAll('g-slide').forEach(mountSlide);
    rootEl.querySelectorAll('g-prog').forEach(el => { el.innerHTML = progHTML(el.textContent); });
  }

  window.Render = { chordHTML, tabSVG, strumSVG, fretSVG, progHTML, songTab, songTabHTML, hydrate, esc, strumCounts, SLIDES };
})();
