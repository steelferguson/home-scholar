// Page shell: navigation, lesson loading, song library, chord finder.
(function () {
  const R = window.Render, T = window.Theory, C = window.Chords, esc = R.esc;
  const main = document.getElementById('main'), nav = document.getElementById('nav'), menuBtn = document.getElementById('menu-btn');
  // Inside Home Scholar (?embed=1) the page is one lesson in a frame: no menu, and the app tracks what is finished.
  const EMBED = new URLSearchParams(location.search).has('embed');
  if (EMBED) { document.documentElement.classList.add('embed'); document.documentElement.dataset.theme = 'light'; }

  const MODULES = [
    { n: 1, t: 'Reading the map', d: 'Tab, chord boxes, counting rhythm, and a practice routine that works.' },
    { n: 2, t: 'The strumming engine', d: 'Constant motion, eighths and sixteenths, accents, muting, 3/4 and 6/8.' },
    { n: 3, t: 'The fretboard and the musical alphabet', d: 'Half steps, whole steps, octaves, and finding any note.' },
    { n: 4, t: 'Power chords', d: 'Roots on strings 6 and 5, palm muting, drop D.' },
    { n: 5, t: 'The major scale and how chords are built', d: 'Intervals, triads and chord formulas, on the guitar.' },
    { n: 6, t: 'Barre chords: one shape, every chord', d: 'Why moving a shape changes the chord, and how to play it cleanly.' },
    { n: 7, t: 'Keys and the number system', d: 'The chords in a key, I IV V vi, transposing, the capo.' },
    { n: 8, t: 'CAGED: five shapes for every chord', d: 'Every chord in five places, and small triads up the neck.' },
    { n: 9, t: 'Color chords', d: 'Sevenths, sus, add9 and slash chords.' },
    { n: 10, t: 'Pentatonic and blues', d: 'Five boxes, bends, hammer-ons, the 12-bar blues, first solos.' },
    { n: 11, t: 'Minor keys, modes and the circle of fifths', d: 'Relative minor, borrowed chords, Mixolydian and Dorian.' },
    { n: 12, t: 'Fingerstyle, arpeggios and playing by ear', d: 'Picking patterns, Travis picking, working songs out yourself.' }
  ];
  const EXTRA = [
    { id: 'songs', t: 'Song library' },
    { id: 'riffs', t: 'Riff workshop', file: 'lessons/riffs.html', d: 'Thirty original riffs to learn, grouped by technique.' },
    { id: 'tabbook', t: 'Tab book', file: 'lessons/tabbook.html', d: 'Complete tabs of traditional and classical pieces.' },
    { id: 'chords', t: 'Chord finder' }
  ];
  const CATS = { open: 'Open chords', power: 'Power chords', barre: 'Barre chords', color: 'Color chords', riff: 'Riff songs', fingerstyle: 'Fingerstyle' };

  // ---- saved progress: this browser, or the Home Scholar account once it is handed over ----
  const KEY = 'fretwork.v1';
  let saved = { mods: {}, songs: {} };
  let toAccount = null;
  let unmoved = {};
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.mods && s.songs) saved = s; } catch { /* storage unavailable */ }
  // With an account the browser holds only the ticks the account has not stored yet.
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(toAccount ? { ...saved, songs: unmoved } : saved)); } catch { /* ignore */ } };
  // Home Scholar calls this with the person's learned songs and a function that
  // saves one tick (song id, learned) and resolves true when it is stored.
  // Ticks made in this browser before then move to the account, and leave the
  // browser only once the account has them.
  window.Fretwork = {
    useAccount(ids, saveTick) {
      const local = toAccount ? [] : Object.keys(saved.songs).filter(id => !ids.includes(id));
      if (!toAccount) unmoved = Object.fromEntries(local.map(id => [id, 1]));
      const before = Object.keys(saved.songs).sort().join();
      saved.songs = Object.fromEntries([...ids, ...local].map(id => [id, 1]));
      toAccount = saveTick; save();
      if (Object.keys(saved.songs).sort().join() !== before) route();
      local.forEach(async id => { if (await saveTick(id, true)) { delete unmoved[id]; save(); } });
    }
  };

  let SONGS = [];
  const cache = {};
  const getText = url => cache[url] || (cache[url] = fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.text(); }));
  const filt = { q: '', cat: '', lvl: '', mod: '', todo: false };

  const lvlHTML = n => `<span class="lvl" title="Level ${n} of 5" aria-label="Level ${n} of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

  function drawNav(cur) {
    const doneN = MODULES.filter(m => saved.mods[m.n]).length;
    const learned = SONGS.filter(s => saved.songs[s.id]).length;
    nav.innerHTML = `<a class="brand" href="#home">Fretwork</a><p class="tag">Guitar, from six months in to intermediate</p>
      <div class="meter"><i style="width:${(doneN / 12) * 100}%"></i></div><p class="meter-lab">${doneN} of 12 modules, ${learned} of ${SONGS.length} songs</p>
      <h4>Lessons</h4>${MODULES.map(m => `<a class="item${saved.mods[m.n] ? ' done' : ''}" href="#module-${m.n}" ${cur === 'module-' + m.n ? 'aria-current="page"' : ''}><span class="num">${String(m.n).padStart(2, '0')}</span><span>${esc(m.t)}</span></a>`).join('')}
      <h4>Play</h4>${EXTRA.map(x => `<a class="item" href="#${x.id}" ${cur === x.id || (x.id === 'songs' && cur.startsWith('song-')) ? 'aria-current="page"' : ''}><span>${esc(x.t)}</span></a>`).join('')}`;
  }

  function songRow(s) {
    return `<li><a href="#song-${s.id}"><span><span class="st">${esc(s.title)}</span><span class="sa">${esc(s.artist)}, ${s.year}</span></span>
      <span class="sc">${s.chords.map(esc).join(' ')}${s.capo ? ` · capo ${s.capo}` : ''}</span>
      <span class="sm">${saved.songs[s.id] ? '<span class="chip ok">Learned</span>' : ''}<span class="chip cat">${CATS[s.category]}</span>${lvlHTML(s.level)}</span></a></li>`;
  }

  // ---- views ----
  function viewHome() {
    const next = MODULES.find(m => !saved.mods[m.n]) || MODULES[0];
    main.innerHTML = `<div class="col"><p class="eyebrow">Self-study guitar course</p><h1>From six months in to a solid intermediate player</h1>
      <p class="lead">You know your open chords and you can strum. This course takes you through the intermediate skills: power chords, barre chords, riffs, color chords and first solos. Along the way you learn why it all works, so a chord shape stops being a picture to memorize and becomes something you can move, change and name anywhere on the neck.</p>
      <ul class="facts"><li><b>12</b><span>lessons, about two weeks each</span></li><li><b>${SONGS.length}</b><span>songs with chords and strumming</span></li><li><b>30</b><span>original riffs in tab</span></li><li><b>18</b><span>full tabs of traditional pieces</span></li></ul>
      <p><a class="btn primary" href="#module-${next.n}">${saved.mods[1] ? 'Continue with' : 'Start'} module ${next.n}: ${esc(next.t)}</a></p>
      <h2>How to use it</h2>
      <ul><li>Work through the lessons in order. Each one ends with a checkpoint and a list of songs you can now play.</li>
      <li>Aim for about 30 minutes a day, split between a warm-up, the lesson's exercises and songs. Module 1 has the full routine.</li>
      <li>Pick two or three songs per module from the library and learn them all the way through. Tick them off as you go.</li>
      <li>Every diagram reads like tab: the thin string is on top in tab and fretboard maps, and on the right in chord boxes.</li></ul>
      <h2>The path</h2></div>
      <ol class="path">${MODULES.map(m => { const c = SONGS.filter(s => s.module === m.n).length; return `<li><a class="${saved.mods[m.n] ? 'is-done' : ''}" href="#module-${m.n}"><span class="n">${String(m.n).padStart(2, '0')}</span><span class="t">${esc(m.t)}</span><span class="s">${saved.mods[m.n] ? 'Done' : c + ' songs'}</span><span class="d">${esc(m.d)}</span></a></li>`; }).join('')}</ol>
      <div class="col"><h2>About the songs and tabs</h2><p>The song library gives the chords, the progression for each section, the capo position and a strumming pattern for each song, arranged the way they are usually played on one guitar. It does not include lyrics or note-for-note transcriptions of recorded riffs and solos, which are copyrighted. Riff songs describe how the riff is built and which scale box it lives in, so you can find it by ear, which is the skill Module 12 trains. The full tabs in this course are of original exercises and riffs written for it, and of traditional and classical pieces.</p>
      <p class="note">Your ticks for finished modules and learned songs are stored in this browser only.</p></div>`;
  }

  async function viewLesson(id) {
    const m = MODULES.find(x => 'module-' + x.n === id), x = EXTRA.find(e => e.id === id);
    const file = m ? `lessons/m${String(m.n).padStart(2, '0')}.html` : x.file;
    main.innerHTML = `<div class="lesson">${EMBED ? '' : `<p class="eyebrow">${m ? 'Module ' + m.n + ' of 12' : 'Play'}</p><h1>${esc(m ? m.t : x.t)}</h1>`}<p class="sub">${esc(m ? m.d : x.d)}</p><div id="body"><p class="loading">Loading…</p></div><div id="after"></div></div>`;
    let html;
    try { html = await getText(file); } catch { html = '<p>This lesson could not be loaded. Reload the page to try again.</p>'; }
    if (location.hash.slice(1) !== id) return;
    const body = document.getElementById('body');
    body.innerHTML = html; R.hydrate(body);
    body.querySelectorAll('table').forEach(t => { if (!t.parentElement.classList.contains('tablewrap')) { const w = document.createElement('div'); w.className = 'tablewrap'; t.replaceWith(w); w.appendChild(t); } });
    const after = document.getElementById('after');
    if (m) {
      const list = SONGS.filter(s => s.module === m.n).sort((a, b) => a.level - b.level || a.title.localeCompare(b.title));
      const prev = MODULES[m.n - 2], nx = MODULES[m.n];
      after.innerHTML = (list.length ? `<h2>Songs you can play after this module</h2><p class="note">Pick two or three and learn them all the way through.</p><ul class="songs">${list.map(songRow).join('')}</ul>` : `<h2>Songs for this module</h2><p>This module is about understanding, so it adds no new songs of its own. Keep learning songs from the earlier modules in the <a href="#songs">song library</a>, and look for this lesson's ideas inside them.</p>`) +
        (EMBED ? '' : `<p style="margin-top:2rem"><button class="btn primary" id="done-btn" type="button"></button></p>
        <div class="pager">${prev ? `<a href="#module-${prev.n}">← ${prev.n}. ${esc(prev.t)}</a>` : '<span></span>'}${nx ? `<a href="#module-${nx.n}">${nx.n}. ${esc(nx.t)} →</a>` : '<a href="#songs">Song library →</a>'}</div>`);
      if (EMBED) return;
      const btn = document.getElementById('done-btn');
      const lab = () => { btn.textContent = saved.mods[m.n] ? 'Module finished. Click to undo' : 'Mark this module as finished'; btn.classList.toggle('primary', !saved.mods[m.n]); };
      btn.onclick = () => { saved.mods[m.n] = !saved.mods[m.n]; save(); lab(); drawNav(id); };
      lab();
    }
  }

  function viewSongs() {
    main.innerHTML = `${EMBED ? '' : '<h1>Song library</h1>'}<p class="sub">${SONGS.length} popular songs with chords, section-by-section progressions and strumming patterns.</p>
      <form class="filters" id="filters">
        <label>Search<input type="search" id="f-q" placeholder="Title, artist or chord" value="${esc(filt.q)}"></label>
        <label>Type<select id="f-cat"><option value="">All types</option>${Object.keys(CATS).map(k => `<option value="${k}">${CATS[k]}</option>`).join('')}</select></label>
        <label>Level<select id="f-lvl"><option value="">Any level</option>${[1, 2, 3, 4, 5].map(i => `<option value="${i}">Level ${i}</option>`).join('')}</select></label>
        <label>Playable after<select id="f-mod"><option value="">Any module</option>${MODULES.map(m => `<option value="${m.n}">Module ${m.n}</option>`).join('')}</select></label>
        <label class="chk"><input type="checkbox" id="f-todo"> Hide songs I have learned</label>
      </form><p class="count" id="count"></p><ul class="songs" id="list"></ul>`;
    const $ = i => document.getElementById(i);
    $('f-cat').value = filt.cat; $('f-lvl').value = filt.lvl; $('f-mod').value = filt.mod; $('f-todo').checked = filt.todo;
    const draw = () => {
      filt.q = $('f-q').value; filt.cat = $('f-cat').value; filt.lvl = $('f-lvl').value; filt.mod = $('f-mod').value; filt.todo = $('f-todo').checked;
      const q = filt.q.trim().toLowerCase();
      const out = SONGS.filter(s => (!filt.cat || s.category === filt.cat) && (!filt.lvl || s.level === +filt.lvl) && (!filt.mod || s.module <= +filt.mod) && (!filt.todo || !saved.songs[s.id]) &&
        (!q || (s.title + ' ' + s.artist + ' ' + s.genre).toLowerCase().includes(q) || s.chords.some(c => c.toLowerCase() === q)));
      $('count').textContent = `${out.length} ${out.length === 1 ? 'song' : 'songs'}`;
      $('list').innerHTML = out.map(songRow).join('') || '<li class="note">No songs match. Clear a filter to see more.</li>';
    };
    $('filters').addEventListener('input', draw); $('filters').addEventListener('submit', e => e.preventDefault());
    draw();
  }

  function viewSong(id) {
    const s = SONGS.find(x => x.id === id);
    if (!s) { main.innerHTML = '<h1>Song not found</h1><p><a href="#songs">Back to the song library</a></p>'; return; }
    const sounding = s.capo ? ` (shapes shown are what you finger with the capo on fret ${s.capo})` : '';
    main.innerHTML = `<div class="lesson"><p class="eyebrow"><a href="#songs">Song library</a> / ${CATS[s.category]}</p><h1>${esc(s.title)}</h1><p class="sub">${esc(s.artist)}, ${s.year} · ${esc(s.genre)}</p>
      <ul class="meta"><li><span>Key</span><b>${esc(s.key)}</b></li><li><span>Capo</span><b>${s.capo ? 'Fret ' + s.capo : 'None'}</b></li><li><span>Tuning</span><b>${esc(s.tuning)}</b></li><li><span>Tempo</span><b>${s.tempo} bpm</b></li><li><span>Time</span><b>${esc(s.time)}</b></li><li><span>Level</span><b>${lvlHTML(s.level)}</b></li><li><span>After</span><b><a href="#module-${s.module}">Module ${s.module}</a></b></li></ul>
      <h2>Chords</h2><p class="note">${s.chords.length} ${s.chords.length === 1 ? 'chord' : 'chords'}${sounding}.</p><div class="chordgrid">${s.chords.map(c => R.chordHTML(c, s.shapes && s.shapes[c])).join('')}</div>
      <h2>Progression</h2><p class="note">One box is one bar of ${esc(s.time)}. Two chords in a box share the bar.</p>${s.sections.map(sec => `<p class="section-name">${esc(sec.name)}</p>${R.progHTML(sec.prog)}`).join('')}
      ${s.roadmap ? `<h2>Roadmap</h2><p class="note">The whole song in order. Each step names the bars to play from the Progression above; a count such as 2 times means the whole section as written, twice. A step with no bars named is a part this chart leaves out.${s.roadmapSure ? '' : ' This order is from memory and may differ from the recording: play along once to check it.'}</p>
      <ol class="roadmap">${s.roadmap.map(st => `<li><b>${esc(st.part)}</b>${st.play ? `<span>${esc(st.play)} bars</span>` : ''}${st.times > 1 ? `<span>${st.times} times</span>` : ''}${st.note ? `<i>${esc(st.note)}</i>` : ''}</li>`).join('')}</ol>` : ''}
      <h2>Strumming</h2>${s.strum.map(p => `<p class="strum-name">${esc(p.name)}</p>${R.strumSVG(p.pattern, p.time || s.time)}${p.note ? `<p class="note">${esc(p.note)}</p>` : ''}`).join('')}
      <h2>Bar by bar</h2><p class="note">Each section as tab. The six lines are the strings, thin e on top${/step down/.test(s.tuning) ? ' and named as in standard tuning' : ''}, and the numbers are frets${s.capo ? ', counted from the capo' : ''}. Each column is one step of the count, with the strum direction under it. A chord name sits where that chord starts; two chords in a bar are drawn changing halfway. Down strums are written on every string of the chord and up strums on the top three. A gap means let it ring, x is a muted hit and B is a single bass note. Where the pattern would never strum a chord, one down strum is added for it. This is the rhythm part built from the chords and strumming above, not a transcription of the recording.</p>
      ${s.sections.map(sec => `<p class="section-name">${esc(sec.name)}</p>${R.songTabHTML(s, sec)}`).join('')}
      ${s.riff ? `<h2>The riff</h2><p>${esc(s.riff)}</p>` : ''}
      <h2>How to practice it</h2><p>${esc(s.tips)}</p>
      <h2>What is going on</h2><p>${esc(s.theory)}</p>
      <p style="margin-top:2rem"><button class="btn primary" id="learn-btn" type="button"></button></p>
      <div class="pager">${EMBED ? '<a href="#songs" id="back-link">← Back</a>' : '<a href="#songs">← Song library</a>'}</div></div>`;
    // In a Home Scholar lesson the song was opened from that lesson's page: go back to it.
    if (EMBED) document.getElementById('back-link').onclick = e => { e.preventDefault(); history.back(); };
    const btn = document.getElementById('learn-btn');
    const lab = () => { btn.textContent = saved.songs[s.id] ? 'Learned. Click to undo' : 'Mark this song as learned'; btn.classList.toggle('primary', !saved.songs[s.id]); };
    const set = on => { if (on) saved.songs[s.id] = 1; else delete saved.songs[s.id]; delete unmoved[s.id]; save(); lab(); drawNav('song-' + id); };
    btn.onclick = async () => {
      const on = !saved.songs[s.id];
      set(on);
      if (!toAccount) return;
      btn.disabled = true;
      const stored = await toAccount(s.id, on);
      btn.disabled = false;
      if (!stored) { set(!on); btn.textContent = 'Could not save. Try again'; }
    };
    lab();
  }

  function viewChords() {
    const groups = [
      ['Open major and minor', ['C', 'A', 'G', 'E', 'D', 'Am', 'Em', 'Dm', 'F']],
      ['Open sevenths', ['A7', 'B7', 'C7', 'D7', 'E7', 'G7', 'Am7', 'Dm7', 'Em7', 'Amaj7', 'Cmaj7', 'Dmaj7', 'Fmaj7', 'Gmaj7']],
      ['Sus and add9', ['Asus2', 'Asus4', 'Dsus2', 'Dsus4', 'Esus4', 'Gsus4', 'Csus2', 'Cadd9', 'Gadd9', 'Eadd9', 'Emadd9']],
      ['Slash chords', ['G/B', 'D/F#', 'C/G', 'C/B', 'C/E', 'Am/G', 'G/F#', 'D/A', 'A/C#', 'E/G#', 'F/C']],
      ['Barre chords you will use most', ['F', 'F#m', 'Gm', 'G#m', 'Bb', 'B', 'Bm', 'Cm', 'C#m', 'Eb', 'Bm7', 'F#m7', 'C#m7', 'Bbmaj7']],
      ['Power chords', ['E5', 'F5', 'G5', 'A5', 'B5', 'C5', 'D5']]
    ];
    main.innerHTML = `${EMBED ? '' : '<h1>Chord finder</h1>'}<p class="sub">Type any chord name to see a shape and the notes in it, or slide a shape up the neck and watch its name change.</p>
      <form class="filters" id="cf"><label>Chord name<input type="search" id="cf-q" placeholder="Try F#m7, Bbmaj7, C9, D/F#" value="Bm7"></label></form>
      <div id="cf-out" class="slide"></div>
      <h2>Slide a shape</h2><p class="note" style="max-width:44rem">Every note moves up by the same number of frets, so the distances between the notes stay the same. The type of chord is kept and only its letter name changes. Module 6 explains this in full.</p>
      <g-slide shape="E"></g-slide><g-slide shape="Am"></g-slide><g-slide shape="power6"></g-slide><g-slide shape="C"></g-slide>
      ${groups.map(g => `<h2>${g[0]}</h2><div class="chordgrid">${g[1].map(c => R.chordHTML(c)).join('')}</div>`).join('')}`;
    R.hydrate(main);
    const q = document.getElementById('cf-q'), out = document.getElementById('cf-out');
    const draw = () => {
      const name = q.value.trim().replace(/^([a-g])/, c => c.toUpperCase());
      const ch = T.parseChord(name), shape = ch && C.getChord(name);
      if (!ch) { out.innerHTML = `<p class="note">Type a chord such as G, Em7, Bbmaj7, C#m or D/F#.</p>`; return; }
      const flats = /b/.test(name.slice(1, 2)) || [5, 10, 3, 8].includes(ch.root);
      const names = { 0: 'root', 1: 'b9', 2: '9 (2)', 3: 'minor 3rd', 4: 'major 3rd', 5: '4th', 6: 'b5', 7: '5th', 8: '#5', 9: '6th', 10: 'b7', 11: 'major 7th' };
      const tones = T.QUAL[ch.quality].map(iv => `${T.noteName(ch.root + iv, flats)} (${names[iv]})`).join(', ');
      out.innerHTML = `<div>${shape ? R.chordHTML(name) : '<p class="note">No stock shape for this one.</p>'}</div><div class="slide-ctl"><strong>${esc(name)}</strong><p class="slide-txt">Notes: ${tones}${ch.bass !== null ? `, with ${T.noteName(ch.bass, flats)} in the bass` : ''}.${shape && shape.source !== 'open' ? ` Built from the ${shape.source}.` : ''}</p></div>`;
    };
    q.addEventListener('input', draw); document.getElementById('cf').addEventListener('submit', e => e.preventDefault()); draw();
  }

  function route() {
    const id = (location.hash || '#home').slice(1) || 'home';
    nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false');
    drawNav(id);
    if (id === 'home') viewHome();
    else if (id === 'songs') viewSongs();
    else if (id === 'chords') viewChords();
    else if (id.startsWith('song-')) viewSong(id.slice(5));
    else if (/^module-\d+$/.test(id) && MODULES.some(m => 'module-' + m.n === id)) viewLesson(id);
    else if (EXTRA.some(e => e.id === id && e.file)) viewLesson(id);
    else viewHome();
    window.scrollTo(0, 0);
    document.title = 'Fretwork guitar course';
  }

  menuBtn.addEventListener('click', () => { const o = nav.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', String(o)); });
  window.addEventListener('hashchange', route);
  fetch('data/songs.json').then(r => r.json()).then(d => { SONGS = d; }).catch(() => { SONGS = []; }).then(route);
})();
