#!/usr/bin/env node
// Merges parts/songs-*.json into public/guitar/data/songs.json (deduplicated, sorted). Check the result with validate.mjs.
import fs from 'node:fs';
import path from 'node:path';
const root = import.meta.dirname, site = path.join(root, '../../public/guitar');
const parts = fs.readdirSync(path.join(root, 'parts')).filter(f => /^songs-.*\.json$/.test(f)).sort();
const norm = s => s.toLowerCase().replace(/^the\s+/, '').replace(/\(.*?\)/g, '').replace(/[^a-z0-9]/g, '');
const seen = new Map(), out = [];
for (const f of parts) {
  for (const s of JSON.parse(fs.readFileSync(path.join(root, 'parts', f), 'utf8'))) {
    const k = norm(s.title) + '|' + norm(s.artist);
    if (seen.has(k) || out.some(o => o.id === s.id)) { console.log(`duplicate dropped: ${s.title} (${f}, first in ${seen.get(k)})`); continue; }
    seen.set(k, f);
    const keep = {};
    for (const key of ['id', 'title', 'artist', 'year', 'genre', 'category', 'level', 'module', 'key', 'capo', 'tuning', 'tempo', 'time', 'chords', 'shapes', 'sections', 'strum', 'riff', 'roadmap', 'roadmapSure', 'tips', 'theory']) if (s[key] !== undefined && s[key] !== '') keep[key] = s[key];
    const us = t => t.replace(/([Cc])olour/g, '$1olor').replace(/([Pp])ractis(e|ed|ing)/g, '$1ractic$2').replace(/([Nn])eighbour/g, '$1eighbor').replace(/([Ff])avourite/g, '$1avorite').replace(/([Rr])ecognis/g, '$1ecogniz').replace(/([Hh])armonis/g, '$1armoniz').replace(/([Ee])mphasis(e|ed|es|ing)\b/g, '$1mphasiz$2').replace(/([Ff])lavour/g, '$1lavor');
    for (const key of ['tips', 'theory', 'riff']) if (keep[key]) keep[key] = us(keep[key]);
    keep.strum = keep.strum.map(p => (p.note ? Object.assign({}, p, { note: us(p.note) }) : p));
    out.push(keep);
  }
}
out.sort((a, b) => a.title.replace(/^(The|A) /, '').localeCompare(b.title.replace(/^(The|A) /, '')));
fs.writeFileSync(path.join(site, 'data', 'songs.json'), '[\n' + out.map(s => JSON.stringify(s)).join(',\n') + '\n]\n');
const by = {}; out.forEach(s => { by[s.category] = (by[s.category] || 0) + 1; });
console.log(`${out.length} songs`, by);
