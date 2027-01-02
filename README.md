# Home Scholar

A web app for self-paced audio learning — language courses, music theory, and more.

## Product vision: agent-friendly learning and family integration

Home Scholar remains one all-ages learning product, with autonomous learner
profiles (including adult learners) and authenticated parent management of
children's assigned curriculum, progress and rewards. Learner identity and
progress are independent of the device. Academic difficulty is separate from
age-appropriateness; keep material suitable for all ages and aim for an
appropriate low App Store age rating based on the actual features.

Home Scholar is the authoritative source for a learner's assigned lessons,
daily plan, learning progress, completion, and approved learning context.
Home Base coordinates the day; Home Sidney is the conversational companion.
Make Scholar's authorized capabilities discoverable through an accessible UI
and a stable, documented, typed API, with future agent/MCP integration:

- Return the child's current daily plan, completed and remaining items, next
  assigned lesson and relevant lesson/skill context, using stable IDs and
  timestamps. Reads must not generate, complete, or change the plan as a side
  effect. Distinguish a missing plan from a completed plan.
- Let an authorized tutoring agent give age-appropriate, curriculum-grounded
  explanations and hints for the learner's current work (for example,
  fractions), without exposing parent-only answer keys or giving away graded
  answers. Never treat model output as verified assessment evidence.
- Allow Home Base to reflect completed schoolwork without duplicate entry, and
  Home Sidney to answer "What should I do next?" using the approved learning
  plan together with the day's schedule, including breaks. Keep Scholar
  authoritative for completion and reward eligibility; do not let integrations
  mint money, double-award lessons, or independently mark learning complete.
- Enforce narrow, revocable, per-child and per-household permissions server-side.
  A child/paired device may access only that child's authorized context; a
  parent must authenticate to change curriculum, money, or access. Agents
  receive the minimum needed data and never a blanket database credential.
  Cross-child access, revoked access, duplicate updates and stale state must
  be handled explicitly. Use parent-controlled sharing, age-appropriate
  safeguards and synthetic integration tests before enabling real child data.

### Product goal: printable and digital work in a homeschool day

Home Scholar should support both paper worksheets (for example, math and
reading) and tablet-based lessons, as parts of one parent-assigned learning
plan. Make printable materials easy to obtain and distinguish printed or
offline assignments from digital lessons. Expose authorized assignment
identity, modality, estimated time, completion/evidence and remaining work
so Home Base can organize them into worksheet and Home Scholar time blocks.
Printing or merely opening an assignment is not proof of completion; offline
work requires parent sign-off. A child may report work done in Buddy, which
creates a pending parent review and notification, not a verified completion.
A parent may approve or record the activity directly, or return it for
correction. Digital work uses actual Scholar progress. No duplicate completion or reward when a
child returns from Home Base. Home Base owns scheduling around real family
events, activities, specials and breaks, not the curriculum; Sidney may help
with the child's current approved assignment.

### Offline work in today's plan

A child reports a finished offline assignment in Scholar. **Waiting for a
parent** lets the child keep learning without counting that assignment as
finished. In **Parent → Today**, check the work together. Approve it, send
it back for correction or record completion directly. Each decision prompts
for the parent password. The server requires a password sign-in within the
last minute on the family account. Private notes stay with the decision and
are never sent to the child, Home Base or Sidney.

In **Parent → Reports → This week**, expand a day to see which assignments
are waiting, need another try or have been verified. A later approval counts
on the original school day without extending the estimate of study time.
**Review history** asks for your password again and shows the family's
decisions and private notes for that child and week. It closes after one
minute or when you leave. Notes stay out of printed reports and exports.

Reports survive skipping, rebuilding and the end of the day. A child can
resubmit a correction today. For older reports, check the work together and
record completion from the parent queue. Only the first approval can award
the assigned earnings or stars. The queue updates on focus, on refresh and
once a minute while open. It does not send a phone notification.

To send reports from Buddy, reconnect the child from Home Base’s School
day, then select **Let Buddy report** in Scholar. This option starts off for
each child. Buddy can submit today’s eligible off-screen steps. Parents
review them here in **Parent → Today**. Home Base offers separate optional
phone reminders. Existing connections and external lesson keys retain their
original permissions.
Install the [database update](scripts/README.md#incremental-rollout-of-offline-review)
before releasing the app.

### Product goal: whole-curriculum progress, including teacher-guided work

The curriculum record should include assigned, covered and completed
learning beyond the tablet, such as worksheets, independent book reading,
oral retelling, and parent-guided math or other instruction. Parents should
be able to record completion of a planned offline activity through a simple
form or the authorized Home Base workflow, with the activity, subject or
learning goal, completion status, date, optional notes and checker identity.
Keep parent-confirmed evidence distinct from auto-recorded Scholar lesson
results and from mastery. Support stable linked activity identifiers so that
the daily and longitudinal parent views reconcile rather than create two
completions. Expose the approved curriculum and progress context to authorized
family integrations; preserve the existing read-only lesson endpoint and
require separate parent-authorized writes for manual learning records.

Home Base coordinates teacher-guided blocks and the assigned adult's time
around the household calendar. Scholar supplies learning content and the
curriculum record; neither needs to duplicate the other's schedule.

### Product goal: day-aware assigned learning

Home Scholar should know which day it is in the household's configured time
zone and use the parent's assigned plan for that date. Weekday homeschool
plans and weekend practice are distinct; Saturday and Sunday must each be
independently configurable rather than assuming five identical school days
or copying the weekday curriculum onto the weekend.

- On weekdays, Rush should open Scholar directly to a prominent **Today**
  checklist of the lessons assigned for that day, in an appropriate order.
  Show completed, pending parent review and remaining work, with the next
  lesson easy to start. Keep the broader learning path and optional practice
  available without confusing them with required work.
- Let parents configure recurring plans by day of week, including separate
  Saturday and Sunday plans, and adjust a specific date without rewriting
  past assignments or progress. Weekend habits and rewards can continue
  without requiring the full homeschool curriculum.
- Use the same dated plan, stable assignment identities and verified
  completion in the app, parent view and scoped API to Home Base/Buddy and
  Sidney. A day boundary, refresh, or device change must not reset today's
  work, double-pay a reward, or treat an unassigned day as a completed day.
- Verify weekday, Saturday and Sunday behavior separately, including the
  household-local midnight rollover, date-specific overrides, and already
  completed lessons. This is the product expectation; verify the actual
  learner experience rather than assuming a recurring schedule is enough.

### Product goal: everyday learning habits versus core curriculum

Preserve the existing short daily habit set and configured learning
reward (for example, five eligible lessons at 10 cents each, up to
50 cents per day). Homeschool core curriculum is a separate, changing
learning plan, not a replacement for the consistent habits. Home Base
can schedule the Daily Five inside the child's daily blocks every day.
If the exact same verified Scholar assignment meets a habit and a
curriculum requirement, report the same stable completion to both,
without repeating work or awarding money twice. Do not treat elapsed
time, unrelated lessons or unverified child reports as completion.
Parents configure which work satisfies each requirement.

### Product goal: learning path milestones and earned suits

Keep Home Scholar's existing learning path. Milestones along it can unlock
cosmetic Buddy suits as a visible achievement, with a celebratory reveal
when the learner reaches the verified milestone. Scholar owns learning
progress and the milestone; it exposes the earned achievement through the
authorized Home Base connection. Home Base owns the child's shared Buddy
avatar, wardrobe and equipped suit. Scholar does not need a separate avatar
to wear it.

Earn a suit, rather than buy it. Progress toward a suit can use a visual
puzzle or milestone trail, not a third currency. Preserve existing money
rewards and family stars independently. A replay, refresh or duplicate event
must not grant the same suit twice, change the money balance or cost stars.
Only verified completion counts toward the corresponding achievement.

The [lesson API](docs/LESSON_API.md) implements the first read-only slice.
Home Base can read a linked child’s saved day for My Day and request hints from Sidney. [Connection details](docs/LESSON_API.md#my-day-and-guided-practice) cover the separate grants and their limits.

## Status

_Last updated: 2027-01-01_

**Deployed (2027-01-01)** · Parents can manage [Buddy suit sharing](docs/BUDDY_SUITS.md) on an existing connection under Money. Changes require a fresh parent password and separate opt-in; a deployed control does not establish that an individual child's sharing is enabled.

**Deployed day-aware plan (2027-01-01)** · Parent → Plan has independent weekday and weekend assignment controls ([#69](https://github.com/steelferguson/home-scholar/pull/69)); the child opens to Today with ordered assignments, progress and next action, with My Path separate ([#71](https://github.com/steelferguson/home-scholar/pull/71)). The live web release has passed synthetic browser and database checks; verify the actual child's weekday and weekend plans on the learner device.

**Live** (database migrated + seeded on the production Supabase project):
- **Lesson API v1** ([guide](docs/LESSON_API.md) · [OpenAPI](public/lesson-api.openapi.json)).
  A parent can issue a revocable key under Family for one child's saved plans,
  next step and completed lessons. Requires `scripts/setup_lesson_agent.sql`
  after `setup_home_base.sql` and a Vercel deployment. No keys are issued by default.
- **Learn with blocks** (no SQL). Math Facts,
  Math Strategies and Easy Math open with three worked examples. Use **All facts**
  to explore every fact in the lesson, or **Start** to go straight to the keypad.
  For 8 + 7, two blocks move from 7 to fill the first ten. For 15 − 7, take
  away five to reach ten, then two more. **Show with blocks** explains a missed
  answer. Studying blocks is unscored and never finishes a lesson.
  Preview at `/preview.html?lesson=math-facts/lesson_01` or `lesson_02`.
  Offline check with `tests/profiles-serve.mjs` and `tests/fact-blocks-browser.mjs`.
- **Sound and vibration** (built, live with the next deploy; no SQL): short
  synthesized sounds for answers, finished lessons, money and mastery, a speaker
  button for the child and switches in the parent's Family section
  (`src/lib/feedback/`, rules in `docs/FEEL.md`). Vibration on iPhones and the
  shell's own voice for tapped words need shell build 1.1.0. Arcade points now
  show as 💎; 🪙 is real money only. Offline check:
  `node tests/profiles-serve.mjs` then `node tests/feel-browser.mjs`.
- **Proof coach and Chapter Stories** (built, not live: the coach needs only a
  deploy, the course also needs `scripts/seed_reading_stories.sql`): a first
  miss on a passage question sends him back to tap the sentence that proves it
  (`components/reading/Coach.jsx`, rules in `lib/readingCoach.js`). Every
  passage question names its proof sentences (`evidence`, `key_facts`) and its
  wrong choices carry a `why_wrong` kind; first misses are saved as `slip:<kind>`
  in `reading_responses.response` and counted by `lib/readingSlips.js`. Passages
  resume the same day through `lib/lessonMemory.js`. Course `reading-stories`:
  six stories of five chapters with `series` and `recap`. What the review of the
  120 passages changed: `docs/READING_REVIEW.md`. Offline check:
  `node tests/profiles-serve.mjs` then `node tests/reading-coach-browser.mjs`.
- **Lessons go on where he left them** (built, live with the next deploy; no
  SQL): a Math Facts set, practice set, Word Work lesson, quiz round, Mind
  Quest or typing lesson left partway continues the same school day with the
  same questions and first tries (`src/lib/lessonMemory.js`, on the device).
  Check: `node tests/resume-browser.mjs`.
- **Guitar: Chords, Songs and Theory** (`guitar`, 16 adult visual lessons): twelve lessons from six months in to
  intermediate, a library of 169 songs (chords, progressions and strumming
  patterns; no lyrics and no tabs of copyrighted riffs), 30 original riffs, a
  tab book of 18 public-domain pieces and a chord finder. The course is a
  static site in `public/guitar`; each lesson shows one of its pages through
  the `guitar-page` widget, which also saves the songs a person marks as
  learned to their account (`scripts/setup_guitar_songs.sql`). Each song page also
  draws every section bar by bar as tab, with the count and strum under it,
  generated from the song's chord shapes and strumming pattern. A roadmap gives
  the order of the whole song (`roadmap` in the song files, written from
  memory; `roadmapSure` false marks the ones to check). Songs are built from `scripts/guitar/parts/` by
  `node scripts/guitar/build.mjs`; `scripts/guitar/AUTHORING.md` is the
  content spec and `tests/guitar-content.test.js` checks every chord shape,
  tab and strumming pattern. Song charts are simplified one-guitar
  arrangements written from memory, not checked against sources.
- **Jiu Jitsu: White Belt** (`jiu-jitsu`, 34 kid-theme visual lessons, optional assignment, also visible to parents): falling, standing up, the shrimp and bridge,
  the map of positions, escapes, guard, passing, staying on top, the arm
  locks and chokes that are legal for kids, takedowns, and flash card reviews
  ending in one "What do I do when..." cheat sheet. Every move has a
  drawn picture of two posed figures (blue is you, red is your partner) drawn by
  `src/lib/grapple/`, so a move plays step by step, the view turns by drag and
  marks sit on the exact hand or knee. Most moves also have a "See it for real"
  step: a credited real photograph and an embedded coach video (YouTube, chosen
  by title and channel, not watched: `scripts/jiu_jitsu/MEDIA.md`; a parent
  should watch each once). Sources are in each move file under
  `scripts/jiu_jitsu/moves/`; edit those and run
  `node scripts/jiu_jitsu/build.mjs`. See `docs/GRAPPLE.md`. A coach should
  skim it: it was built from published curricula, not checked by a black belt.
- **Parent dashboard** (built, live with the next deploy; no SQL): `/parent` is a dashboard
  with a section per URL (`src/components/family/shell/`, list in
  `sections.js`), all behind the parent lock in `ParentPage.jsx`. Today shows
  each child's plan and a Needs you list (rules in `needs.js`); it reads
  `child_week_report()`, never `daily_plan()`, because that one builds the
  child's day. The Guide section renders `docs/PARENT_GUIDE.md`. A public
  account (not in `family_accounts`) gets only Family, Account and Support
  (`sectionsFor()`); every other `/parent` URL lands on Family.
  Offline check: `node tests/profiles-serve.mjs` then `node tests/parent-shell-browser.mjs`.
- **Starter courses** (free choice): `easy-math` (addition 0-5, ten
  questions, counting dots on set 1), `spanish-easy` (colors, numbers, family,
  food; three picture choices), `sight-words` (all 87 Dolch first and second
  grade words; hear a word, tap it). Seeded by `scripts/seed_starter_courses.sql`,
  with optional enrolment by profile ID. See the [setup guide](scripts/README.md).
- **Kids wallet** — real cents: 10¢ for a finished lesson or practice set, 5¢
  for a lesson again, 50¢ a day (midnight Central). `award_wallet()` in
  `scripts/setup_wallet.sql` is the one place that decides an award;
  `src/lib/wallet.js` mirrors it for tests and the offline fixture. Kid card on
  the dashboard, parent balances + adjust-with-reason on the parent page.
  Checks: `node tests/wallet-db.mjs` (PGlite) and `node tests/wallet-browser.mjs`.
- **Math Facts practice sets** — course `math-facts`, lesson type `math_practice`
  includes Easy Addition and Easy Subtraction (sets 7 and 8). Each gives 20 questions
  with sums or starting numbers through ten and no negative answers. Existing
  addition, subtraction and mixed sets keep 20 typed answers on a big
  keypad (`components/math/`), wrong answers return at the end of the set,
  misses weight the next set (`flashcard_progress`, deck `math-facts`).
  Rules in `src/lib/mathFacts.js`; SQL in `scripts/seed_math_facts.sql`.
  Offline check: `node tests/profiles-serve.mjs` then `node tests/math-browser.mjs`.
- **Per-child course assignments** — a child profile sees only the courses a
  parent ticked for it on the parent page (`course_assignments` table, July
  schema); parents see everything. `src/lib/courseAccess.js` is the rule,
  `scripts/seed_kids_course_assignments.sql` gives every child Spanish Quest.
  Offline check: `node tests/profiles-serve.mjs` then `node tests/assignments-browser.mjs`.
- **Native mobile shell** — `projects/home-scholar-mobile/` wraps this app in an
  Expo iOS/Android shell so audio keeps playing with the screen locked, with
  lock-screen controls. The shell's WebView loads the live Vercel URL, so
  publishing content still means `vercel --prod` with no app rebuild. The web
  half of the bridge is `src/lib/nativeBridge.js`,
  `src/hooks/useNativeAudioSync.js` and `src/components/audio/NativeAudioPlayer.jsx`;
  none of it activates in a normal browser. See that repo's README for the
  bridge contract and gotchas
- Device sync uses the same Supabase account and learner profile in the browser
  and mobile app. The plan, course lists, path and parent Progress page check
  again on return, on reconnect and once a minute while visible. An open lesson
  keeps its place. Unfinished attempts, feedback preferences and photos waiting
  for upload stay on the device. Sign in and select the learner on each device.
  Test with the offline profiles server and `tests/device-sync-browser.mjs`.
- Hosted at https://home-scholar-app.vercel.app (Vercel; deploy via
  `vercel --prod` from the repo root, SPA rewrite in vercel.json,
  VITE_SUPABASE_* env vars set on the Vercel project)
- 4 audio courses — Czech 2, Spanish 1, English Connect 1, Harmony
- Audio Prep: System Design & Data Modeling — 6 audio lessons (~30 min):
  running a design interview, a worked construction architecture, data
  modeling method + worked examples, the RAG/agent pipeline, trustworthy AI
  answers. Built from projects/interview_audio/ (Google TTS), audio-only so
  no app redeploy needed
- ML Interview — Visual Walkthroughs: 6 interactive lessons (tokenization,
  log loss, softmax, gradient descent, embeddings, attention)
- MLE Coding Refresh: 9 visual lessons (~3.5h) rebuilding hands-on interview
  coding: Python fluency, metrics/models from scratch, beam search, GBMs +
  sklearn workflow, debugging, AI-assisted coding
- Practical Python Speed-Run: 6 visual lessons (~2.5h) of raw Python syntax
  recall for timed CodeSignal-style practical screens
- PyTorch Speed-Run: 5 visual lessons (~1.5h): tensors, autograd, nn.Module,
  the training loop from memory, silent-bug catalog
- AI Systems Design: 10 visual lessons (~3.5h): designing AI agents and AI
  systems for interviews (serving, RAG, agent loops, memory, evals,
  contact-center capstone, back-office task agents, a 7-diagram
  architecture gallery with walkthroughs, a classical recommender design, and
  a deep dive on designing the evaluator itself, and defending an eval platform
  from abuse)
- Pipeline Craft: 4 visual lessons (~2h): reviewing and improving Python data
  pipelines (principles + messy records and PyTorch examples fixed stage by
  stage + the live-review method); pairs with pipeline_examples/ files
- Reddit Coding Interview: 6 visual lessons (~1.5h): messy-requirements-to-
  clean-models coding prep (state machines, composition, event replay, trees,
  throttling, plus a 20-prompt pattern-recognition drill), each paired with a hands-on drill
- LLM Training at Scale: 8 visual lessons (~3h): tokenization, embeddings,
  transformer LMs + LoRA, the memory wall, data/tensor/pipeline parallelism,
  ZeRO/FSDP, GPU efficiency (MFU, FlashAttention), tied to safety ML at scale
- Coding With AI: 13 visual lessons (~4h): a thinking framework for driving
  AI to build software (decompose, spec, review, verify, iterate) plus the
  live multi-LLM build interview (pattern library, layering, driving the
  agent live, back-office document tailoring, five practice scenarios), with two worked examples
- Spanish Quest (Kids): 3 quiz-game lessons (animals, colors, numbers) with
  coins, streaks, and the arcade platformer reward

**October 2026 refresh:**
- Graphite theme with charcoal text, consistent gray course-row fills and subtle
  shadows. Larger typography, tighter spacing, aligned desktop columns and shared
  audio controls. The header pairs a plain wordmark with the approved house-and-book mark.
  No course icons, decorative arrows or marketing taglines.
- Distinct loading, empty, error and retry states for courses/lessons, with
  cancellation of stale route responses and useful not-found states.
- Browser resume happens once after metadata and progress arrive; later saves
  cannot pull playback backwards. Mouse, touch and keyboard share seek handling.
- Shared progress state serializes saves, waits for initial progress and preserves
  completed lessons during replays; progress failures are visible.
- Native control state ignores stale ticks during a seek and supports the version
  2 shell's seek acknowledgements, with compatibility for the installed version 1.
  The companion native shell branch also prepares matching icon/splash assets.

**In progress:**

- Handwriting (`writing-print`) has 28 short tracing lessons for digits, capitals,
  lowercase letters and mixed practice. To enable it on an existing installation,
  run the updated `scripts/setup_lesson_types.sql`, then `scripts/seed_handwriting.sql`.
  Refresh `scripts/setup_lesson_agent.sql` for the three-minute estimate in Home Base.
  Assign Handwriting to selected children and add it to their plan if desired.
  No finger paths are saved. Try `/preview.html?lesson=writing-print/lesson_01`
  on the local development server.
- Business Communication course: 11 visual lessons (pyramid principle, MECE,
  impromptu speaking, vocal delivery, SCQA presentations, business writing,
  meetings/feedback, Q&A, persuasion, data storytelling, remote presence)
  + 3 new widgets (before-after, word-hunt, practice-timer). Content is in
  the repo; to go live: `vercel --prod`, then run
  `scripts/seed_communication_course.sql` in the Supabase SQL editor


- **Second grade homeschool build-out** (`SECOND_GRADE_PLAN.md`, workstreams A
  to P plus a second round of practice, reviews and printables), in `main`
  with the core school-day plan, learning path and Math Facts functionality
  deployed. Individual course content, SQL seed/migration coverage, offline
  assignments and parent review readiness must be verified separately; a web
  release does not prove every course or fixture below is available to a child.
  See [the setup guide](scripts/README.md) for required database steps.
  - Courses (content in `public/content/`): `reading-2` (120 passages with
    evidence questions, tappable glossary words, no read-aloud),
    `reading-skills` (Reading Detective, 13), `math-ideas`
    (52 kid visual lessons), `math-practice` (85 generated sets),
    `math-strategies`, `times-tables`, `word-work-2` (36), `grammar-2` (36),
    `grammar-ideas` (17), `writing-2` (42, parent review queue), `science-2`
    (20), `science-practice` (31), `social-2` (20), `social-practice` (33),
    `mind-quest` (12), `typing-1` (16), `money-smart` (6), `checkups` (4)
  - Platform: skill map and mastery (`docs/SKILLS.md`, kid path at `/path`),
    configurable daily plan (only Math Facts slots pay), streak, weekly quest,
    badges, reading log, fluency check, parent weekly report and records
    (`docs/PARENT_GUIDE.md`), placement check and six-week check-ups
  - Weekly parent summary (`src/components/family/summary`): one page per
    child and week that prints, copies as text and opens the share sheet; no
    new SQL (it reads what the reports, review queue and plan already keep)
  - Hard words are tappable with sound in passages, check-ups and kid visual
    lessons (`docs/KID_WIDGETS.md`); taps are saved for the parent page by
    `scripts/setup_word_taps.sql`. The native shell has no speak message yet,
    so the sound is the web view's own voice (`src/lib/speech.js`)
  - Parent progress (`src/components/family/progress/`): course pace against
    the semester dates (`lib/planForecast.js` walks the plan), skills
    drill-down, and a lesson library with answer keys (`lib/lessonKey.js`) and
    a preview that records nothing. Saving semester dates needs
    `scripts/setup_semester.sql`. Checks: `node tests/semester-db.mjs`,
    `node tests/progress-browser.mjs`
  - Checks: `npm test` (all unit and content tests), the PGlite suites
    `node tests/<name>-db.mjs` (full-setup, daily-plan-v2, plan-order, skills,
    checkpoint, wallet, review, reports, engagement, investigation, weekly-summary, word-taps), and the browser suites
    `node tests/profiles-serve.mjs` then `node tests/<name>-browser.mjs`
    (all pass, including `printables-browser`)
  - Paper work by photo: pictures of handwriting, stories and science drawings
    (`src/components/kid/PaperPhoto.jsx`, `src/lib/photoOutbox.js`) go to the
    review queue, the weekly summary and a parent portfolio that prints
    (`src/components/family/portfolio/`). Needs `scripts/setup_paper_photos.sql`,
    which makes the private `paper-work` storage bucket. Checks:
    `node tests/paper-photos-db.mjs`, `node tests/paper-photos-browser.mjs`
  - Printables (weekly plan checklist, practice sheets) are at `/parent/print`.
    Not built: audio stories. A parent should skim lesson text
    before each unit is used
- Second grade default day (new pace, round 4): placement check-up until it is
  done, at any time of the day; four paid Math Facts sets; Math Ideas four days
  and Math Practice every day; reading (Reading Detective Mon, Wed, Fri until
  done, then passages, with chapter stories once `reading-stories` is seeded);
  review; words (Mon, Wed Word Work; Tue, Fri Grammar); Writing Tue and Thu;
  explore (Mon, Tue Science; Wed, Thu Social Studies; Fri Mind Quest, Typing or
  Spanish Quest in turn); book log and handwriting cards. About 40 to 50
  minutes a day in the app. By the Progress section's own forecast every second
  grade skill gets its idea lesson and practice by May 7
  (`tests/plan-pace.test.js`); lesson order is `lessons.plan_order`
  (`src/lib/planOrder.js`, `scripts/setup_plan_order.sql`). The plan editor
  shows minutes per weekday, the pace, and a reset to the recommended plan; the
  parent page suggests Times Tables when he is ready. Production needs the
  changed functions of `scripts/daily_plan_v2.sql` (listed in
  `scripts/README.md`) and a re-run of `scripts/setup_plan_order.sql`.

**Next up** (see CLAUDE.md for details):
- Verify background audio on a physical device; iOS TestFlight build; create a
  Play Console app record so Android can move from sideloaded APK to internal testing
- Offline lesson downloads and Google sign-in in the shell (`expo-auth-session`)
- Pre-generated Spanish TTS audio for kids' questions (replacing browser TTS)
- Atomic coin-increment RPC for arcade coins (the wallet already has one)
- More ML lessons/widgets (backprop, eval metrics, transformer end-to-end)
- Vercel auto-deploy on push to `main` (currently manual `vercel --prod`)

## Features

- Email/password and Google OAuth authentication
- Course dashboard with progress tracking
- Audio lesson player with speed control and position saving
- **Visual lessons**: step-through interactive explainers with live widgets
  (tokenizer playground, log-loss explorer, gradient descent, attention heatmap, ...)
- **Kids quiz game**: Duolingo-style Spanish question rounds (audio prompts,
  picture matching) that earn coins, spendable on a 2D arcade platformer round
- Vocabulary/concepts viewer per lesson
- Resume from where you left off
- Mobile-friendly responsive design

See `VISUAL_LESSONS_PLAN.md` for the visual-lesson architecture and content format.

## Tech Stack

- **Frontend**: React (Vite) + Tailwind CSS
- **Auth & Database**: Supabase (Postgres + Auth)
- **File Storage**: Supabase Storage (audio MP3s + vocabulary markdown)

## Setup

### 1. Clone and install
```bash
git clone https://github.com/steelferguson/home-scholar.git
cd home-scholar
npm install
```

### 2. Create a Supabase project
- Go to [supabase.com](https://supabase.com) and create a new project
- Copy your Project URL and anon key

### 3. Configure environment
```bash
cp .env.example .env
# Edit .env with your Supabase credentials
```

### 4. Set up the database
The full ordered list (production catch-up and a fresh database) is in
`scripts/README.md`. The original four, in the Supabase SQL Editor, in order:
1. `scripts/setup_db.sql` — tables, RLS, seed courses
2. `scripts/migrate_visual_lessons.sql` — visual/quiz lesson support
3. `scripts/seed_visual_lessons.sql` — registers the visual/quiz lessons
4. `scripts/seed_communication_course.sql` — Business Communication course

Visual and quiz lesson content ships with the app (`public/content/`) — no
storage upload needed. (`scripts/upload_visual.py` exists for optionally
hosting content in Supabase Storage instead.)

### 5. Upload audio content
```bash
pip install supabase python-dotenv
python scripts/upload_audio.py    # audio lessons (MP3s + vocab)
```

To preview visual/quiz lesson content locally, run `npm run dev` and open
`http://localhost:5173/preview.html`.

### 6. Run the app
```bash
npm run dev
```

## Curriculum inventory

The [ordered setup](scripts/README.md) registers 781 bundled lessons. The
fresh-database check in `tests/full-setup-db.mjs` compares every content
directory, lesson number, URL and player type with the resulting catalog.
These counts describe the repository. A family’s installed seeds, selected
courses and saved plans determine availability.

| Area | Child courses and lesson counts |
|---|---|
| Math | Math Facts 8, Math Strategies 7, Times Tables 14, Math Ideas 52, Math Practice 85, Easy Math 2, Money Smart 6 |
| Reading | Reading 120, Reading Detective 13, Chapter Stories 30, Sight Words 8 |
| Language arts | Word Work 36, Grammar 36, Grammar Ideas 17, Writing 42, Handwriting 28 |
| Science and social studies | Science 20, Science Practice 31, Social Studies 20, Social Studies Practice 33 |
| Languages and enrichment | Spanish Quest 3, Easy Spanish 4, Mind Quest 12, Typing 16, Jiu Jitsu 34 |
| Placement and review | Checkups 4 |

The 26 child courses contain 681 lessons. The other 100 bundled lessons
belong to 11 adult courses in communication, software, ML and guitar.
Preview material for the learner under Parent → Progress. Keep answer keys
with the adult. Handwriting and Jiu Jitsu have separate enrollment steps.

For paper work, use [Parent → Plan → Add worksheet](docs/PARENT_GUIDE.md#assign-a-worksheet).
The printed weekly checklist covers all seven days. A check on paper has no
effect on the saved plan until a parent confirms the work.

### Separately uploaded audio

These durations and lesson totals assume the audio uploads are complete.
A fresh setup creates the first three course records. Harmony requires
the separate `harmony-1` record before running `scripts/upload_harmony.py`.


| Course | Lessons | Duration |
|--------|---------|----------|
| Czech — Unit 2 | 30 | ~12.5 hours |
| Spanish — Unit 1 | 30 | ~10 hours |
| English Connect 1 | 14 | ~5.3 hours |
| Harmony & Music Theory | 40 | ~20 hours |
| **Total** | **114** | **~48 hours** |

## Project Structure

```
home-scholar/
├── src/
│   ├── App.jsx              # Router and auth
│   ├── supabaseClient.js    # Supabase connection
│   ├── preview.jsx          # Dev-only local content preview (preview.html)
│   ├── hooks/
│   │   ├── useAuth.js       # Authentication hook
│   │   ├── useProgress.js   # Progress tracking hook
│   │   └── usePlayerState.js # Kids game coins + streak
│   ├── components/
│   │   ├── visual/          # Step player, step renderer, widget registry
│   │   │   └── widgets/     # Interactive ML concept widgets
│   │   └── game/            # Kids quiz round + arcade platformer
│   └── pages/
│       ├── Login.jsx        # Login/signup
│       ├── Dashboard.jsx    # Course list with progress
│       ├── Course.jsx       # Lesson list
│       └── Lesson.jsx       # Player switch: audio / visual / quiz game
├── content/                 # Visual + quiz lesson JSONs (uploaded to storage)
├── scripts/
│   ├── setup_db.sql         # Database schema + seed data
│   ├── migrate_visual_lessons.sql # Visual lessons migration
│   ├── upload_audio.py      # Upload MP3s to Supabase Storage
│   ├── upload_harmony.py    # Upload harmony course
│   └── upload_visual.py     # Upload visual/quiz lesson content
├── PLAN.md                  # Original app design document
└── VISUAL_LESSONS_PLAN.md   # Visual lessons design document
```

## License

MIT

## Verifying the UI/audio refresh locally

No production credentials or data are needed:

```bash
node --test tests/*.test.js src/lib/cog/tests/*.test.js
npm run build
npm run lint
node tests/serve.mjs
```

The fixture server binds only `127.0.0.1:5187`, disables env-file loading and
substitutes an in-memory Supabase fixture. Open `/` for the course dashboard,
`/?scenario=loading`, `/?scenario=empty`, `/?scenario=error`, and
`/?scenario=progress-error` for failure/empty states. The fixture toolbar can
release held loading or repair a failed backend before pressing **Try again**.
`/course/spanish/lesson/2?native=1` simulates the version 2 audio bridge and
intentionally sends stale status before each seek acknowledgement.

Open `/tests/audio-regression.html` and click **Run audio regression checks**
for five checks using a real browser audio element and local WAV data.
`/tests/mobile.html?width=320` or `width=390` renders the app inside a phone-width
iframe; `width=1100` provides a scaled desktop layout; `&path=/course/spanish/lesson/2&native=1` renders the native player.
Fixtures are development-only and are not Vite production entry points.

The 2026-10-16 run passed 44 Node checks, five browser-media checks, build and
lint. The companion shell passed eight seek checks and iOS/Android JS exports.
Native background audio and lock-screen behavior still need a physical device;
these checks make no claim about device execution or a production release.

Theme exploration lives only in the local fixture: `/?embed=1&themes=1` offers
Navy & Paper, Graphite and Clay & Linen. Steel selected Graphite, which is now the
base product theme. Steel approved the simplified blue/ivory house-and-book
artwork without the sprout. It supplies the header, favicon and native assets.
The Home Scholar wordmark has no text shadow; course rows retain prominent
bottom-left shadows.
