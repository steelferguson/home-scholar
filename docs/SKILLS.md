# Skills, mastery and the path

How Home Scholar knows what a child can do (SECOND_GRADE_PLAN.md 6.1 and 6.2).

| Piece | Where |
|---|---|
| Skill map (content) | `public/content/skills/grade2.json` |
| Rules (pure, tested) | `src/lib/skills.js`, `tests/skills.test.js` |
| Database | `scripts/setup_skills.sql` (after `daily_plan_v2.sql`), `tests/skills-db.mjs` |
| Reporting from a lesson | `src/lib/recordSkills.js` |
| Reading progress in React | `src/hooks/useSkills.js` |
| Kid path screen | `src/pages/Path.jsx`, route `/path` |
| Linking generator lessons | `scripts/link_skill_sources.mjs` |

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

Already wired: `ReadingLesson` (per skill from the passage summary,
`readingSkillResults(summary)`) and `MathPractice` (per fact family skill
from the set summary, `factSkillResults(content, summary)` via MathSet's
`onResults`). To wire after their branches merge:

- `skill_practice`: turn its session summary's first-try results per skill
  into `[{ skill, correct, attempts }]` and make the one call above.
  Then run `node scripts/link_skill_sources.mjs` so the map's
  `{generator, level}` sources get `course: "math-practice"` and their
  `lesson_number` (the path hides a source until it has both), and commit
  the map.
- `word_work`: per activity skill (`phon.*`, `spell.*`, `vocab.*`, ids match
  the map).
- grammar `quiz_game` rounds: per question `skill` (`gram.*`). The map's
  `gram.*` ids are placeholders; rename them or add `aliases` to match the
  content when it lands.
- math-ideas concept lessons, if their quizzes report: their content `skills`
  ids are aliases in the map already.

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
