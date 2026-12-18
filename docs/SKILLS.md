# Skills, mastery and the path

How Home Scholar knows what a child can do (SECOND_GRADE_PLAN.md 6.1 and 6.2).

| Piece | Where |
|---|---|
| Skill map (content) | `public/content/skills/grade2.json` |
| Rules (pure, tested) | `src/lib/skills.js`, `tests/skills.test.js` |
| Database | `scripts/setup_skills.sql` (after `daily_plan_v2.sql`), `tests/skills-db.mjs` |
| Reporting from a lesson | `src/lib/recordSkills.js`; summary converters in `src/lib/skillResults.js` (`tests/skill-results.test.js`) |
| Reading progress in React | `src/hooks/useSkills.js` |
| Kid path screen | `src/pages/Path.jsx`, route `/path` |
| Linking lessons to skills | `scripts/link_content_sources.mjs`, `tests/skill-content.test.js` |

## Reporting results from a lesson type (one call)

When a lesson finishes, call this once per finished attempt, without awaiting:

```js
import { recordSkillResults } from '../../lib/recordSkills'

void recordSkillResults(active?.id, lesson.id, [
  { skill: 'pv.compare', correct: 7, attempts: 8 },
])
```

- `correct` is how many questions on that skill were right the FIRST time;
  `attempts` is how many questions on that skill were asked (a question that
  comes back after a miss counts once). Whole numbers, 1 to 200 attempts.
- One entry per skill is enough; the same skill twice is summed.
- A skill id may be a map id or any alias in the map (`aliases`), so content
  can keep its own ids (math-ideas uses `mult.concept.equal-groups`). Results
  on a skill also credit every skill that lists it in `credited_by`.
- It never throws and never blocks finishing: a parent profile, missing
  tables or a network error just return `null`. Do not put it in the payment
  path; call it next to where the lesson saves its own results.
- Call it for the first finished attempt only if a replay would repeat the
  exact same questions (reading passages do this); generated sets (Math
  Facts, skill_practice) report every set.

## What reports

Each lesson type turns its own summary into results with a pure function,
then makes the one call above next to where it saves its own results (never
awaited, never in the payment path).

| Lesson type | Component | Results from | When |
|---|---|---|---|
| `reading_passage` | `ReadingLesson` | `readingSkillResults(summary)` (skills.js) | first finish per visit |
| `math_practice` | `MathPractice` via MathSet `onResults` | `factSkillResults(content, summary)` (skills.js) | every set |
| `skill_practice` | `SkillPracticeLesson` | `skillPracticeResults(summary)`: the session summary's `bySkill` first tries | every set (generated); a retried save does not repeat it |
| `word_work` | `WordWorkLesson` | `wordWorkSkillResults(summary)`: each answer's skill is the word's own `skill` if it has one (`spell.hfw`), else the activity's (`wordWorkSkillFor`, set in `WordWork`'s tracker) | first finish per visit (a replay repeats the activities) |
| `quiz_game` | `QuizGame` | `quizSkillResults(answers)`: `QuestionRound` passes `{ skill, firstTry }` per question as the 4th `onRoundEnd` argument; questions without a `skill` (Spanish) report nothing | first finished round per visit (Practice again repeats the questions) |
| `visual` with `"theme": "kid"` (math-ideas, science, social, grammar-ideas) | `VisualLessonPlayer` -> `KidLessonPlayer` `onSkillResults` | `kidLessonSkillResults(steps, firstTries)`: the first answer on each `quiz` and `number` step that carries a `skill` this visit (`KidStep` calls `onAnswer`) | first Finish per visit ("Look again" and a second Finish do not repeat it). The reporter is loaded on demand, so `/preview.html` never needs Supabase |

Not reported:

- `writing_prompt` does not report from the lesson: a piece has no right or
  wrong first try. Its results come from the parent instead (next section).
- `cog_practice` (Mind Quest) and `typing_practice`: enrichment, kept off the
  map. Their own progress (levels, speed) is stored as before.

## Parent ratings (writing and typed answers)

The parent review queue (`ReviewQueue.jsx`, `docs/PARENT_GUIDE.md`) lets a
parent rate a reviewed piece on its skill: **Got it** (4 of 4), **Getting
there** (2 of 4) or **Needs help** (0 of 4) (`RATINGS` in
`src/lib/workItems.js`, `rating_correct()` in SQL). The piece's skill is the
writing prompt's `skill`, saved on the work item (`work_items.skill`, sent by
`workItemFor`); for a typed reading answer it is the question's `skill`.
`rateItem()` resolves aliases with the map and calls

`rate_work_item(p_id uuid, p_rating text, p_skill text)` in
`scripts/setup_review_rating.sql` (after `setup_review.sql` and
`setup_skills.sql`), which returns `(work_item_id, rating, skill_id, state,
newly_mastered)`:

- One result per work item, on the school day the child did the work (the
  work item's `created_at`, Chicago), through `skill_step()` like any lesson
  result, logged in `skill_events` with the prompt's lesson. The event id is
  kept on the work item (`rating_event_id`).
- Rating the same piece again changes that event and rebuilds the skill's
  progress by replaying all its events in order (`skill_rebuild()`), so a
  change of mind never counts twice; `p_rating` null takes the rating back.
  The replay equals the incremental result (`tests/review-db.mjs` checks it
  against `applySession`). A skill a check-up placed (`placement` set) is not
  replayed: its first rating counts, a change is refused.
- Only a reviewed item of a child profile of the signed-in family; `p_skill`
  is used only when the item has no skill of its own, and a rated item keeps
  its skill until the rating is taken back.

With 4 questions a piece, the window rule masters a writing skill after
three Got it pieces on three school days. Because writing skills can now
move, `write.sentences` (now with lessons) gates the other writing skills
on the path, as the map's prereqs say.

## Linking lessons to skills

`node scripts/link_content_sources.mjs` reads every course under
`public/content/`, then

1. fills `course` and `lesson_number` into the map's `{generator, level}`
   sources from the `skill_practice` lessons that play them, and
2. adds a source for every skill id the content carries (`"skill"` or
   `"skills"` at any depth: questions, steps, activities, words), by map id or
   alias: visual lessons as `concept`, every other type as `practice`.
   Existing sources stay; concept sources come first.

It fails, writing nothing, on a skill id the map does not know. Run it
whenever lessons are added (`--check` only reports), then commit the map.
`tests/skill-content.test.js` fails if a content id is unknown or the
committed map is not linked.

Content ids and map ids: map ids use `[a-z0-9_]` parts (the database checks
the same pattern), so content ids with hyphens are aliases of the underscore
id (`sci.matter.heat-cool` -> `sci.matter.heat_cool`). Science and social
studies use their course's ids; money-smart's `money.earn` and friends are
aliases of the plan's `fin.*` skills; math-ideas concept ids
(`facts.add.make10`, `frac.equal_parts`, ...) are aliases of the skills they
introduce. `recordSkillResults` resolves aliases before the database sees
them.

## The map

```jsonc
{
  "version": 1, "grade": 2,
  "subjects": [{ "id": "math", "name": "Math" }, ...],      // math reading words grammar writing science social
  "units": [{ "id": "math-1", "subject": "math", "title": "Facts to 20", "weeks": "1-2", "skills": ["facts.add.within10", ...] }],
  "skills": [{
    "id": "facts.strategy.make_ten",       // plan section 4 families, [a-z0-9_] parts
    "name": "Make ten",                    // kid-facing, 32 letters at most
    "description": "Fill a ten first, then add the rest.",
    "subject": "math", "strand": "facts",
    "teks": "2.4A",                        // only where confident
    "prereqs": ["facts.add.within10"],     // unlock when all are at least practicing
    "aliases": ["facts.add.make10"],       // optional: other ids content uses
    "credited_by": ["wp.equal_groups"],    // optional: results on these also count here
    "sources": [                           // concept first, then practice
      { "course": "math-ideas", "lesson_number": 2, "role": "concept" },
      { "course": "math-strategies", "lesson_number": 4, "role": "practice" },
      { "generator": "pv.read", "level": 1, "role": "practice" }   // playable once linked to a lesson
    ]
  }]
}
```

Units follow the 18-week sequence, so path order is unit order. Skills with
no sources are placeholders for full coverage (shown as "coming soon"). A
source whose course or lesson does not exist is ignored everywhere: the path
hides it, a skill with no playable source shows as coming soon, and such a
skill never locks the skills after it. `validateSkillMap()` (run by the
tests) checks ids, prereqs exist, no cycles, every skill in exactly one unit
of its subject, and that a prereq in the same subject comes earlier.

## The mastery rule (same in `skills.js` applySession and SQL skill_step)

States: `locked` (worked out from the map, never stored), `learning`,
`practicing`, `mastered`.

- **Practicing** after one good session: 85 percent or better first try (session
  rule: with at least 5 questions on the skill).
- **Mastered**, session rule (`facts.add.`, `facts.sub.`, `facts.strategy.`,
  `pv.`, `add2.`, `sub2.`, `alg.`, `wp.`, `time.`, `money.`, `meas.`, `data.`,
  `frac.`, `geo.`, `spell.`, `phon.`, `fin.`): good sessions of 5+ questions on
  3 different school days.
- **Mastered**, window rule (everything else: reading, grammar, writing,
  concept skills, times and divide facts): going back from the newest session,
  the shortest run that holds 12+ questions on 3+ school days is 85 percent
  or better. Reading passages ask one or two questions per skill, so a
  per-session minimum would never be met; the window gathers them across
  days instead. Times and divide facts use it because a mixed set spreads 20
  questions over many tables.
- **Reviews** 3 days after mastery, then 7, 21, and every 60 days. Practice
  before the due day only adds to the counts. From the due day, results
  gather until 4 questions; 70 percent or better passes (next interval),
  below that the skill goes back to practicing with its sessions cleared.
- The progress row keeps the newest 20 sessions; `skill_events` keeps all.
- Days are Chicago school days, like the wallet.

## Database

`record_skill_results(p_profile_id uuid, p_lesson_id uuid, p_results jsonb)`
returns `(skill_id, state, mastered_at, next_review, newly_mastered)` per
skill touched. `skill_progress_for(p_profile_id uuid)` returns every stored
row. Both are child profiles of the signed-in family only. The tables are
closed to clients.

The plan's `review` slot plans, for the skill most overdue for review, the
lesson it was practiced with least recently (from `skill_events`), never one
already in that day's plan, unpaid, labelled "Review". With nothing due the
slot is skipped. If `daily_plan_v2.sql` is re-run, re-run `setup_skills.sql`.

## Path lessons and the plan

Path links carry `?from=path`. For a child on a daily plan, `ChildPlan`
treats such a lesson as today's step if it is the step that may start now
(it counts and pays as before); otherwise it is unpaid extra practice
(`finishPlan` returns 0 cents, no wallet row, no plan step finished) and
exits back to `/path`. Only kids courses open this way. Without
`?from=path`, the plan-order rule is unchanged.
