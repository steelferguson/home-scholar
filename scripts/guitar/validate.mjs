#!/usr/bin/env node
// Usage: node scripts/guitar/validate.mjs <file.html|file.json> [...]
// Checks lesson fragments and song files against the authoring spec.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../../public/guitar/js/theory.js';
import '../../public/guitar/js/chords.js';
const T = globalThis.Theory, C = globalThis.Chords;
const SLIDES = ['E', 'Em', 'E7', 'Em7', 'A', 'Am', 'A7', 'Am7', 'Amaj7', 'power6', 'power5', 'C', 'G', 'D', 'Dm'];
const CATS = ['open', 'power', 'barre', 'color', 'riff', 'fingerstyle'];
const STRUM_TOK = /^>?[DU]$|^[dux.B]$/;
let errors = 0;
export const errorCount = () => errors;
const err = (f, m) => { errors++; console.log(`ERROR ${path.basename(f)}: ${m}`); };
const attr = (tag, a) => { const m = new RegExp('\\b' + a + '="([^"]*)"').exec(tag); return m ? decodeAttr(m[1]) : null; };
const decodeAttr = s => s == null ? s : s.replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function strumOk(pattern, time) {
  const tok = (pattern || '').trim().split(/\s+/);
  if (!tok.every(t => STRUM_TOK.test(t))) return 'bad strum token in "' + pattern + '"';
  const top = parseInt((time || '4/4').split('/')[0], 10);
  const beats = time === '12/8' ? 4 : top;
  const per = tok.length / beats;
  if (per !== Math.floor(per) || per < 1 || per > 4) return `strum "${pattern}" has ${tok.length} slots, which does not divide into ${time || '4/4'}`;
  return null;
}
function chordOk(name, frets, inv) {
  if (!T.parseChord(name)) return 'unknown chord name "' + name + '"';
  const c = C.getChord(name, frets);
  if (!c) return 'no shape for "' + name + '" (give frets)';
  let e = T.checkShape(name, C.fretString(c.frets));
  if (inv) e = e.filter(x => !/lowest note/.test(x));
  return e.length ? `${name} ${C.fretString(c.frets)}: ${e.join('; ')}` : null;
}
function tabOk(text) {
  const out = [];
  const lines = decode(text).split('\n').map(l => l.replace(/\s+$/, ''));
  const isTab = l => /^\s*([A-Ga-g][#b]?)?\|/.test(l);
  let i = 0;
  while (i < lines.length) {
    if (!isTab(lines[i])) { if (lines[i].length > 80) out.push('annotation line longer than 80 chars'); i++; continue; }
    let j = i; while (j < lines.length && isTab(lines[j])) j++;
    const sys = lines.slice(i, j);
    if (sys.length !== 6) out.push(`tab system has ${sys.length} string lines, need 6: "${sys[0]}"`);
    const len = sys[0].length;
    if (len > 80) out.push('tab line longer than 80 chars');
    const bars = l => [...l].map((ch, k) => (ch === '|' ? k : -1)).filter(k => k >= 0).join(',');
    sys.forEach(l => {
      if (l.length !== len) out.push(`tab lines differ in length (${l.length} vs ${len}): "${l}"`);
      if (bars(l) !== bars(sys[0])) out.push(`bar lines not aligned: "${l}"`);
      if (/[^-|0-9hpbr\/\\~xX()<>=.sA-Ga-g# ]/.test(l)) out.push(`odd character in tab line: "${l}"`);
      const m = l.match(/\d+/g) || []; m.forEach(n => { if (+n > 24) out.push(`fret ${n} too high: "${l}"`); });
    });
    if (sys.length === 6) {
      const labs = sys.map(l => l.slice(0, l.indexOf('|')).trim());
      if (labs.some(Boolean) && !/^[eE],B,G,D,A,[ED]$/.test(labs.join(','))) out.push('string labels must read e B G D A E top to bottom, got ' + labs.join(' '));
    }
    i = j;
  }
  return out;
}

function checkLesson(file) {
  const src = fs.readFileSync(file, 'utf8');
  if (/—/.test(src)) err(file, 'contains an em dash; rewrite the sentence');
  if (/<script|<style|<h1|<html|<body|<img|<iframe/i.test(src)) err(file, 'forbidden tag (script, style, h1, html, body, img, iframe)');
  let m;
  const re1 = /<g-chord\b(?:"[^"]*"|[^>"])*>/g;
  while ((m = re1.exec(src))) { const e = chordOk(attr(m[0], 'name') || '', attr(m[0], 'frets'), /\binv\b/.test(m[0])); if (e) err(file, e); }
  const re2 = /<g-tab>([\s\S]*?)<\/g-tab>/g; let tabs = 0;
  while ((m = re2.exec(src))) { tabs++; tabOk(m[1]).forEach(e => err(file, e)); }
  if (/<g-tab\s[^>]*>/.test(src)) err(file, 'g-tab takes no attributes');
  const re3 = /<g-strum\b(?:"[^"]*"|[^>"])*>/g;
  while ((m = re3.exec(src))) { const e = strumOk(attr(m[0], 'pattern'), attr(m[0], 'time') || '4/4'); if (e) err(file, e); }
  const re4 = /<g-fret\b(?:"[^"]*"|[^>"])*>/g;
  while ((m = re4.exec(src))) {
    const from = +(attr(m[0], 'from') || 0), to = +(attr(m[0], 'to') || 12);
    if (to - from > 15) err(file, 'g-fret spans more than 15 frets');
    (attr(m[0], 'dots') || '').trim().split(/\s+/).filter(Boolean).forEach(d => {
      const p = d.split('/');
      if (p.length < 2 || !(+p[0] >= 1 && +p[0] <= 6) || isNaN(+p[1]) || +p[1] < from || +p[1] > to) err(file, `bad g-fret dot "${d}" for range ${from}-${to}`);
      if (p[2] && p[2].replace('*', '').length > 3) err(file, `g-fret label too long in "${d}"`);
    });
  }
  const re5 = /<g-slide\b(?:"[^"]*"|[^>"])*>/g;
  while ((m = re5.exec(src))) if (!SLIDES.includes(attr(m[0], 'shape'))) err(file, 'unknown g-slide shape ' + attr(m[0], 'shape'));
  const re6 = /<g-prog>([\s\S]*?)<\/g-prog>/g;
  while ((m = re6.exec(src))) if (!/\|/.test(m[1])) err(file, 'g-prog needs bar lines: ' + m[1]);
  for (const t of ['g-chord', 'g-tab', 'g-strum', 'g-fret', 'g-slide', 'g-prog']) {
    const o = (src.match(new RegExp('<' + t + '\\b', 'g')) || []).length, c = (src.match(new RegExp('</' + t + '>', 'g')) || []).length;
    if (o !== c) err(file, `${t}: ${o} opening tags but ${c} closing tags (never self-close)`);
  }
  const words = src.replace(/<g-tab>[\s\S]*?<\/g-tab>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  console.log(`${path.basename(file)}: ${words} words, ${tabs} tabs, ${(src.match(/<g-chord/g) || []).length} chord boxes, ${(src.match(/<g-fret/g) || []).length} fretboards, ${(src.match(/<g-strum/g) || []).length} strums`);
}

const PROG_SKIP = /^(%|N\.C\.|\/|-|\.)$/;
function checkSongs(file, seen) {
  let songs;
  try { songs = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return err(file, 'invalid JSON: ' + e.message); }
  if (!Array.isArray(songs)) return err(file, 'top level must be an array');
  if (/—/.test(JSON.stringify(songs))) err(file, 'contains an em dash');
  songs.forEach(s => {
    const id = s.id || '(no id)', E = m => err(file, `[${id}] ${m}`);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.id || '')) E('id must be lowercase letters, digits, hyphens');
    if (seen && seen.has(s.id)) E('duplicate id'); if (seen) seen.add(s.id);
    for (const k of ['title', 'artist', 'genre', 'key', 'tips', 'theory']) if (typeof s[k] !== 'string' || !s[k].trim()) E('missing ' + k);
    if (!(s.year >= 1500 && s.year <= 2026)) E('bad year');
    if (!CATS.includes(s.category)) E('category must be one of ' + CATS.join(', '));
    if (!(s.level >= 1 && s.level <= 5)) E('level 1-5');
    if (!(s.module >= 1 && s.module <= 12)) E('module 1-12');
    if (!(s.capo >= 0 && s.capo <= 9)) E('capo 0-9');
    if (!(s.tempo >= 40 && s.tempo <= 240)) E('tempo 40-240');
    if (!/^(2\/4|3\/4|4\/4|6\/8|12\/8|2\/2)$/.test(s.time || '')) E('time signature');
    if (typeof s.tuning !== 'string') E('tuning');
    if (!Array.isArray(s.chords) || !s.chords.length) return E('chords array');
    s.chords.forEach(c => { const e = chordOk(c, s.shapes && s.shapes[c], false); if (e) E(e); });
    Object.keys(s.shapes || {}).forEach(c => { if (!s.chords.includes(c)) E('shape given for unused chord ' + c); });
    if (!Array.isArray(s.sections) || !s.sections.length) return E('sections array');
    const used = new Set();
    s.sections.forEach(sec => {
      if (!sec.name || typeof sec.prog !== 'string' || !/\|/.test(sec.prog)) return E('section needs name and prog with bar lines');
      sec.prog.replace(/\s+x\d+\s*$/, '').split('|').forEach(bar => bar.trim().split(/\s+/).filter(Boolean).forEach(tok => {
        if (PROG_SKIP.test(tok)) return;
        if (!s.chords.includes(tok)) E(`"${tok}" in ${sec.name} is not in chords`); else used.add(tok);
      }));
    });
    s.chords.forEach(c => { if (!used.has(c)) E('chord ' + c + ' listed but never used'); });
    if (!Array.isArray(s.strum) || !s.strum.length) E('strum array');
    else s.strum.forEach(p => { const e = strumOk(p.pattern, p.time || s.time); if (e) E(e); if (!p.name) E('strum needs name'); });
    if ((s.tips || '').length > 420) E('tips too long'); if ((s.theory || '').length > 320) E('theory too long');
    if (s.category === 'riff' && !(s.riff || '').trim()) E('riff songs need a riff description');
    if (s.riff && s.riff.length > 420) E('riff too long');
    if (!Array.isArray(s.roadmap) || s.roadmap.length < 3 || s.roadmap.length > 16 || s.roadmap.some(st => !st || typeof st !== 'object')) return E('roadmap is required: 3 to 16 steps');
    if (typeof s.roadmapSure !== 'boolean') E('roadmapSure must be true or false');
    const names = s.sections.map(sec => sec.name), played = new Set();
    s.roadmap.forEach((st, i) => {
      const at = `roadmap step ${i + 1}`;
      if (typeof st.part !== 'string' || !st.part.trim() || st.part.length > 30 || /["“”‘’]/.test(st.part)) E(`${at}: part is a label of at most 30 characters`);
      if (typeof st.play !== 'string' || (st.play && !names.includes(st.play))) E(`${at}: play must be a section name of this song, or ""`);
      if (st.play) played.add(st.play); else if (!st.note) E(`${at}: a step with no section to play needs a note`);
      if (st.times !== undefined && !(Number.isInteger(st.times) && st.times >= 1 && st.times <= 16)) E(`${at}: times 1-16`);
      if (st.note !== undefined && (typeof st.note !== 'string' || !st.note.trim() || st.note.length > 90 || /["“”‘’]/.test(st.note))) E(`${at}: note is at most 90 characters with no quotation marks (never quote lyrics)`);
      Object.keys(st).forEach(k => { if (!['part', 'play', 'times', 'note'].includes(k)) E(`${at}: unknown field ${k}`); });
    });
    names.forEach(n => { if (!played.has(n)) E(`section "${n}" is never played in the roadmap`); });
  });
  console.log(`${path.basename(file)}: ${songs.length} songs`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const seen = new Set();
  process.argv.slice(2).forEach(f => (f.endsWith('.json') ? checkSongs(f, seen) : checkLesson(f)));
  console.log(errors ? `\n${errors} error(s)` : '\nOK');
  process.exit(errors ? 1 : 0);
}
export { checkLesson, checkSongs };
