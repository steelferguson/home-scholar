// Flags tabs whose annotation tokens mostly do not sit above a note column.
import fs from 'node:fs';
for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f, 'utf8'); const re = /<g-tab>([\s\S]*?)<\/g-tab>/g; let m, n = 0;
  while ((m = re.exec(src))) {
    n++; const lines = m[1].replace(/&amp;/g, '&').split('\n');
    const isTab = l => /^\s*([A-Ga-g][#b]?)?\|/.test(l);
    for (let i = 0; i < lines.length; i++) {
      if (!isTab(lines[i]) || (i > 0 && isTab(lines[i - 1]))) continue;
      const sys = lines.slice(i, i + 6); const noteCols = new Set();
      sys.forEach(l => { const r = /[0-9xX]+/g; let k; while ((k = r.exec(l))) noteCols.add(k.index); });
      for (let a = i - 1; a >= 0 && lines[a].trim() && !isTab(lines[a]); a--) {
        const toks = []; const r = /\S+/g; let k; while ((k = r.exec(lines[a]))) toks.push(k);
        const body = toks.filter(t => !/:$/.test(t[0]) && !/^(PM|let|ring|Count|Pick|Fingers?|Chords?)/i.test(t[0]) && !/^-+\|?$/.test(t[0]));
        if (body.length < 4) continue;
        const hit = body.filter(t => noteCols.has(t.index)).length;
        const hitL = body.filter(t => noteCols.has(t.index + 1)).length, hitR = body.filter(t => noteCols.has(t.index - 1)).length;
        if (Math.max(hitL, hitR) > hit) console.log(`${f} tab#${n}: annotation looks shifted (on ${hit}, +1 ${hitL}, -1 ${hitR} of ${body.length}): ${lines[a].trim().slice(0, 50)}`);
      }
    }
  }
}
