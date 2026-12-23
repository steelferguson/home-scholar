# Home Scholar

Self-paced learning web app for the Ferguson family: audio courses
(Pimsleur-style language/music), visual lessons (interactive ML/AI explainers
for adults, and kid-theme lessons with touch widgets), kids' Spanish quiz and
arcade, Math Facts, and a full second grade homeschool curriculum (reading,
math, word work, grammar, writing, science, social studies, enrichment) built
from `SECOND_GRADE_PLAN.md`.

## Stack

- React 19 + Vite + Tailwind 4 (`@tailwindcss/typography` via `@plugin` in index.css)
- Supabase: auth, Postgres, storage. Client env vars: `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_ANON_KEY` in `.env` (never commit it)
- KaTeX (math), kaplay (arcade engine), canvas-confetti — all lazy-loaded;
  keep them out of the main chunk

## Commands

- `npm run dev` — app at :5173 (needs .env)
- `npm run dev` + open `/preview.html` — renders local content JSONs through
  the real lesson components WITHOUT Supabase; use this to test content and
  lesson components
- `npm run build && npm run lint` — must both pass before pushing

## Architecture

- `src/pages/Lesson.jsx` switches on `lessons.lesson_type`:
  audio (inline) | `visual` → `components/visual/VisualLessonPlayer` |
  `quiz_game` → `components/game/QuizGame` (full-screen kid theme) |
  `math_practice` → `components/math/MathPractice` (keypad sets; rules in `lib/mathFacts.js`)
  `reading_passage` → `components/reading/ReadingLesson` (rules in `lib/reading.js`) |
  `skill_practice` → `components/skill/SkillPracticeLesson` (generated items, `lib/mathgen/`) |
  `word_work` → `components/words/WordWorkLesson` | `writing_prompt` →
  `components/writing/WritingPromptLesson` | `cog_practice` → `components/cog/` |
  `typing_practice` → `components/typing/` | `checkpoint` → `components/checkpoint/`.
  Each kid type is a Supabase-free player plus a thin `*Lesson.jsx` wrapper
  that finishes, pays and reports mastery; `scripts/setup_lesson_types.sql`
  is the one place for the lesson_type check constraint
- Kid visual lessons: `"theme": "kid"`, widgets with goals, see
  `docs/KID_WIDGETS.md` (math in `widgets/kids/` and `kids/strands/`, science
  in `kids/science/`, social studies in `kids/social/`, reading in
  `kids/reading/`)
- Jiu Jitsu course (`jiu-jitsu`): pictures are posed figures, not image files.
  Edit `scripts/jiu_jitsu/moves/*.json` or `plan.mjs`, then run
  `node scripts/jiu_jitsu/build.mjs` (writes the lesson JSON and
  `scripts/seed_jiu_jitsu.sql`); see `docs/GRAPPLE.md`
- Skills and mastery: `public/content/skills/grade2.json`, `lib/skills.js`,
  `recordSkillResults()`; see `docs/SKILLS.md`. After adding content run
  `node scripts/link_content_sources.mjs` and commit the map
- Daily plan: templates and slots in `scripts/daily_plan_v2.sql`, mirrored in
  `lib/dailyPlan.js`; only Math Facts slots (and a Times Tables slot a parent
  swaps in for one) pay (Steel, 2026-12-17). `tests/plan-pace.test.js` walks
  the default plan over the semester: every skill must be reached and every
  course on pace, so run it after changing the plan, `lib/planOrder.js` or
  course content
- Reading questions: `evidence` is one sentence id or a list (best first) with a
  matching `key_facts` quote for each; `why_wrong` tags each wrong choice
  (`WHY_WRONG` in `lib/reading.js`). Edit a passage and the content tests say
  which quotes no longer match
- Reading: he does the reading. No read-aloud; only glossary words are
  tappable with sound (Steel, 2026-12-17). One component everywhere,
  `components/kid/HearWord.jsx`; words come from a lesson's top-level
  `glossary` (passages and kid visual lessons), sound from `speakWord()` in
  `lib/speech.js` (recording, else the device voice, else syllables from
  `lib/respell.js`); taps are saved by `lib/wordTaps.js`
- Paper work by photo: `components/kid/PaperPhoto.jsx` collects pictures,
  `lib/photoOutbox.js` keeps them on the device and sends them,
  `lib/paperPhotos.js` holds the rules, paths and signed links. The bucket is
  private; `work_items.photos` holds paths only (`scripts/setup_paper_photos.sql`)
- Sound and touch: `feel(event)` and `feelAnswer(correct)` in `lib/feedback/`;
  see `docs/FEEL.md`. `coin` and 🪙 mean real money only, arcade points are 💎
- Visual lessons = JSON step arrays (text | image | math | quiz | widget |
  video). Widgets are React components registered by id in
  `components/visual/widgets/index.js`; content JSON never contains code
- Content JSONs live in `public/content/<course-slug>/lesson_NN.json`,
  served by the app itself at `/content/...` — publishing content is a git
  push plus a lessons-table row (see below), NOT a storage upload
- Kids game: `QuestionRound` (tap-picture, listen-choose, match-pairs,
  word-order, sight-word (English, content `lang: "en"`); audio via browser Spanish TTS, per-question `audio_url` field
  reserved for pre-generated MP3s) → coins/streaks in `player_state` +
  `quiz_results` (hooks/usePlayerState.js) → `ArcadeGame` (kaplay platformer,
  collectibles carry the lesson's Spanish words)
- Progress: `user_progress.last_position_seconds` stores audio seconds OR
  visual step index depending on lesson_type (known schema pun)
- Wallet: `wallet_entries` ledger, child profiles only. Awards go through the
  `award_wallet()` SQL function (10/5/10 cents, 50¢ a day, Chicago midnight);
  `src/lib/wallet.js` mirrors the rule and must stay in step with it

## Database setup order (Supabase SQL editor)

`scripts/README.md` is the full ordered list (what production still needs,
and a fresh database), with the traps; `tests/full-setup-db.mjs` checks it.
1. `scripts/setup_db.sql` 2. `scripts/migrate_visual_lessons.sql`
3. `scripts/seed_visual_lessons.sql`
All three have been run on the production project (July 2026).

## Adding a lesson

1. Author `public/content/<course>/lesson_NN.json` (copy an existing one;
   `type` field = `visual` or `quiz_game`)
2. Check it at `/preview.html`
3. Add a row via SQL like `scripts/seed_visual_lessons.sql` (content_url is
   the relative `/content/...` path)
4. New widget? Add component under `components/visual/widgets/` + register in
   `index.js`. Unknown widget/step/question types must degrade gracefully —
   never crash or soft-lock on newer content

## Conventions & gotchas

- README.md has a **Status** section (Live / In progress / Next up) — update
  it, including its date, whenever you ship or learn something that changes it

- Player components are keyed by lesson id in Lesson.jsx — state must not
  leak across lessons; StepRenderer is keyed by step index
- Lessons left partway: `lib/lessonMemory.js` (rules at the top of the file)
  is the one way a player remembers an attempt, through
  `hooks/useLessonMemory.js` and `components/kid/WelcomeBack.jsx`. A wrapper
  passes `memoryKey={attemptMemoryKey(...)}`; previews pass none. Never add
  another localStorage scheme for this. Check: `tests/resume-browser.mjs`
- Never let step navigation write progress on a completed lesson (it would
  un-complete it); replays of kid quiz rounds are practice — coins bank once
- `usePlayerState` re-reads the DB row before every coin write (races);
  a proper atomic-increment RPC is a known TODO
- Kids UI: audio-first, big tap targets, no reading required, no punishment
  for wrong answers; generic platformer art only (no Nintendo IP)

## Known follow-ups (not yet built)

- Second grade build-out is built but not live: run `scripts/README.md`
  list A on production and deploy. Open items: audio stories, a school
  handwriting font for printables (system font today), holiday calendar for
  streaks, weekly report does not count work items
- The plan serves lessons by `lessons.plan_order` (then `lesson_number`):
  when lessons are appended to a course, place them in `src/lib/planOrder.js`
  and `scripts/setup_plan_order.sql` (a test keeps the two in step)

- Pre-generated Spanish TTS MP3s wired into question `audio_url`
- Atomic coin increment RPC for arcade coins (wallet awards already go through `award_wallet()`)
- More ML lessons/widgets (backprop, evaluation metrics, transformers e2e)
