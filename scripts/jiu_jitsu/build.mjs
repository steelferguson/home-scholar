// Build public/content/jiu-jitsu/lesson_NN.json and scripts/seed_jiu_jitsu.sql
// from the lesson plan and the move files. usage: node scripts/jiu_jitsu/build.mjs
// Pass --allow-missing to skip moves that are not written yet.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { COURSE, LESSONS } from './plan.mjs'

const root = new URL('../../', import.meta.url)
const moveFile = id => new URL(`scripts/jiu_jitsu/moves/${id}.json`, root)
const load = id => (existsSync(moveFile(id)) ? JSON.parse(readFileSync(moveFile(id), 'utf8')) : null)
const scene = (move, step) => ({ figures: step.figures, view: step.view || move.view, marks: step.marks, arrows: step.arrows, ghost: step.ghost, zoom: step.zoom, verdict: step.verdict })
const clean = o => JSON.parse(JSON.stringify(o))
// Real photos and coach videos for a move, by move id: { photos: [{ src, caption, credit }], video: { id, title, by, start } }.
// Photos are files in public/content/jiu-jitsu/photos/; sources and licenses are in scripts/jiu_jitsu/MEDIA.md.
const MEDIA = JSON.parse(readFileSync(new URL('scripts/jiu_jitsu/media.json', root), 'utf8'))

function moveSteps(move) {
  const many = move.steps.length > 1
  const out = [{ type: 'text', md: `## ${move.title}\n\n${move.situation ? `**When:** ${move.situation}\n\n` : ''}${move.when || ''}`.trim() }]
  out.push({ type: 'widget', widget: 'grapple-move', props: { steps: move.steps, view: move.view },
    ...(many ? { goal: { type: 'seen-all', hint: 'Tap Next step until you have seen every step.' } } : {}) })
  const media = MEDIA[move.id]
  if (media && (media.photos?.length || media.video)) out.push({ type: 'widget', widget: 'real-look', md: '## See it for real', props: { photos: media.photos?.length ? media.photos : undefined, video: media.video } })
  if (move.mistakes?.length) out.push({ type: 'text', md: `## Watch out\n\n${move.mistakes.map(m => `**Not this:** ${m.wrong}\n\n**Do this:** ${m.fix}`).join('\n\n')}` })
  for (const q of move.quiz || []) out.push({ type: 'quiz', question: q.question, choices: q.choices, answer: q.answer, explain: q.explain })
  const coach = [move.cues?.length ? `## Coach says\n\n${move.cues.map(c => `- "${c}"`).join('\n')}` : '', move.practice ? `**Try it on the mat:** ${move.practice}` : ''].filter(Boolean).join('\n\n')
  if (coach) out.push({ type: 'text', md: coach })
  return out
}

function cardSteps(moves) {
  // A card never shows the wrong or right badge: that would answer it.
  const cards = moves.filter(m => m.card).map(m => ({ ...scene(m, m.steps[m.card.step] || m.steps[0]), verdict: undefined, q: m.card.q, a: m.card.a }))
  const out = []
  for (let i = 0; i < cards.length; i += 6) {
    const pile = cards.slice(i, i + 6)
    if (pile.length === 1 && out.length) { out[out.length - 1].props.cards.push(pile[0]); break }
    if (pile.length === 1) throw new Error('a cards lesson needs at least two cards')
    out.push({ type: 'widget', widget: 'grapple-cards', md: i === 0 ? 'Look at the picture. **Say your answer out loud.** Then check it.' : 'More cards. You know the drill.',
      props: { cards: pile }, goal: { type: 'all-known', hint: 'Keep going until every card is a "Got it".' } })
  }
  return out
}

// Every lesson file and the seed, as text. Pure: nothing is written here, so
// the content test can compare this with what is on disk.
export function buildCourse({ allowMissing = false } = {}) {
  const missing = new Set()
  const rows = []
  const files = {}
  LESSONS.forEach(lesson => {
    const ids = lesson.moves || lesson.cards
    const moves = ids.map(id => load(id) || (missing.add(id), null)).filter(Boolean)
    if (!moves.length) return
    const steps = []
    if (lesson.cards) {
      steps.push({ type: 'text', md: `## ${lesson.title}\n\n${lesson.intro || 'Flash card time. These are the pictures and questions from the lessons you finished.'}` })
      steps.push(...cardSteps(moves))
      if (!lesson.after) steps.push({ type: 'text', md: '## Nice work\n\nAny card you had to do again is a good one to drill on the mat. Show a partner the picture and walk through it slowly.' })
    } else {
      steps.push({ type: 'text', md: `## ${lesson.title}\n\n${lesson.intro}` }, ...(lesson.before || []))
      for (const move of moves) steps.push(...moveSteps(move))
    }
    steps.push(...(lesson.after || []))
    const n = rows.length + 1
    const file = `lesson_${String(n).padStart(2, '0')}.json`
    files[file] = JSON.stringify(clean({ type: 'visual', theme: 'kid', title: lesson.title, steps })) + '\n'
    rows.push({ n, title: lesson.title, file })
  })
  if (missing.size && !allowMissing) throw new Error(`Missing move files: ${[...missing].join(', ')}`)
  return { files, sql: seedSql(rows), missing: [...missing] }
}

const q = s => s.replace(/'/g, "''")
const seedSql = rows => `-- Jiu Jitsu: White Belt. ${rows.length} kid-theme visual lessons drawn by the figure rig (docs/GRAPPLE.md).
-- Written by scripts/jiu_jitsu/build.mjs; do not edit by hand.
-- Run in the Supabase SQL Editor after the release that ships /content/${COURSE.slug}. Safe to re-run.
-- Parents see every course. Rush is assigned this one; other children are untouched.
BEGIN;

INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order) VALUES
  ('${COURSE.slug}', '${q(COURSE.title)}', '${q(COURSE.description)}', 'English', 'English', ${rows.length}, 'kids', 24)
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
${rows.map(r => `  (${r.n}, '${q(r.title)}', '/content/${COURSE.slug}/${r.file}')`).join(',\n')}
) AS v(n, title, url) ON c.slug = '${COURSE.slug}'
ON CONFLICT (course_id, lesson_number) DO UPDATE SET title = EXCLUDED.title, content_url = EXCLUDED.content_url, lesson_type = EXCLUDED.lesson_type;

INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p
JOIN public.courses c ON c.slug = '${COURSE.slug}'
WHERE lower(trim(p.name)) = 'rush' AND p.role = 'child' AND public.is_family_account(p.user_id)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check: the course, its lesson count, and who it is assigned to.
SELECT c.title, c.lesson_count, (SELECT count(*) FROM public.lessons l WHERE l.course_id = c.id) AS lessons,
  (SELECT string_agg(p.name, ', ') FROM public.course_assignments a JOIN public.profiles p ON p.id = a.profile_id WHERE a.course_id = c.id) AS assigned_to
FROM public.courses c WHERE c.slug = '${COURSE.slug}';
`

// Run as a script: write the files. A missing move stops the run before
// anything on disk changes.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { files, sql, missing } = buildCourse({ allowMissing: process.argv.includes('--allow-missing') })
  const dir = new URL('public/content/jiu-jitsu/', root)
  mkdirSync(dir, { recursive: true })
  for (const f of readdirSync(dir)) if (/^lesson_\d+\.json$/.test(f)) rmSync(new URL(f, dir))
  for (const [file, text] of Object.entries(files)) writeFileSync(new URL(file, dir), text)
  writeFileSync(new URL('scripts/seed_jiu_jitsu.sql', root), sql)
  console.log(`${Object.keys(files).length} lessons written${missing.length ? `; skipped missing moves: ${missing.join(', ')}` : ''}`)
}
