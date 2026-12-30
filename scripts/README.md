# Database scripts: what to run, in what order

Every `.sql` file here is pasted into the Supabase SQL Editor by hand. This
page is the one ordered list. `tests/full-setup-db.mjs` applies both lists
below, in this order, twice, on an offline Postgres (PGlite) and checks the
result, so keep this page and that test in step: the test reads the numbered
lists from this file.

Run once means the script is not safe to run again (it creates tables or
policies without `IF NOT EXISTS`, or, for `daily_plan.sql`, it would undo a
later script). Everything else is safe to re-run.

### Weekly offline review history

For sites through `setup_buddy_reports.sql`, reapply only
`child_week_report` from `setup_reports.sql` and the
`offline_decisions_for_week` function and its REVOKE and GRANT from
`setup_offline_review.sql` in one transaction. Private notes require a fresh
parent password and never appear in the weekly report payload.

### Incremental rollout of offline review

For a site already through `setup_buddy_suits.sql`, run
`node scripts/offline-review-upgrade.mjs` from the repo root. Apply its SQL
output as one transaction before deploying the new app. This includes only
the new columns, changed functions and review setup. Existing completions,
grants and earnings are preserved. Older apps must refresh to report new
offline work. After replaying earlier plan, grant or ledger scripts, reapply
the upgrade, then `setup_buddy_reports.sql`. Existing links stay read-only.

### Existing Buddy connections

After `setup_buddy_reports.sql`, apply `setup_buddy_sharing.sql` before deploying the parent controls. No scopes change on upgrade.

### Active days and staged math

Apply `setup_active_days.sql` last, including after any replay of `setup_buddy_suits.sql`. For existing installations also replace only `plan_slot_lesson` from `daily_plan_v2.sql`.

## Ordering traps

- **`daily_plan.sql` is never run again after `daily_plan_v2.sql`.** v2
  replaces its functions and migrates its rows; the old file would put the
  five fixed slots back.
- **`daily_plan_v2.sql`, then `setup_skills.sql`, then
  `setup_checkpoints.sql`.** `setup_skills.sql` replaces `plan_build_steps()`
  (so the Review slot plans a lesson) and `setup_checkpoints.sql` replaces
  `plan_next_lesson()` (so the placement's reading start is honored). If
  `daily_plan_v2.sql` is ever re-run, run those two again, in that order.
- **`setup_lesson_types.sql` before any second grade seed.** It holds the full
  `lessons.lesson_type` check and defines `is_planned_child()`, which every
  second grade seed uses to pick who gets its courses. `seed_math_facts.sql`
  and `setup_reading.sql` also touch the check, but only to widen it: once
  `setup_lesson_types.sql` has run they leave it alone, so they can be
  re-run.
- **`setup_public_access.sql`, then at once the family account row.** The
  script draws the line between the family (rows in `family_accounts`) and
  everyone else, who see only the five free courses; it adds nobody, so
  until the one-line insert in its header runs, the family sees only the free
  courses too. It needs `courses`, `lessons`, `profiles` and the July tables,
  and it comes before `seed_kids_course_assignments.sql`, `seed_math_facts.sql`
  and every second grade seed, which assign courses to family children only
  (`is_family_account()`, and `is_planned_child()` once the table exists).
  On production it comes right after `setup_lesson_types.sql`; on a fresh
  database right after `migrate_child_profiles.sql`.
- **`seed_math_ideas_2.sql` after `seed_math_ideas.sql`.** Re-running the first
  puts `lesson_count` back to 17; run the second again after it.
- **`seed_reading.sql` to `seed_reading_6.sql` in number order, then
  `seed_reading_skills.sql` and `seed_reading_stories.sql`**, after
  `setup_reading.sql`.
- **`seed_math_practice_2.sql` after `seed_math_practice.sql`**, and
  **`seed_grammar_writing_2.sql` after `seed_grammar_writing.sql`**: the part 2
  seeds raise the lesson counts, the first ones never lower them.
- **`seed_science_social_practice.sql` after `seed_science.sql` and
  `seed_social.sql`.**
- **`setup_review_rating.sql` after `setup_review.sql` and `setup_skills.sql`;
  re-run it whenever either of them is re-run.** `setup_investigation_log.sql`
  after `setup_review.sql` (it widens the work item kind check; it is safe
  to re-run, and `setup_review.sql` never narrows it again).
  `setup_paper_photos.sql` after both (it adds the `paper` kind and the
  photos). It also makes the private `paper-work` storage bucket and its
  policies, so there is nothing to click in the Storage page.
- **Plan order.** `daily_plan_v2.sql` adds the nullable `lessons.plan_order`
  column and orders the plan's next lesson by it (else by `lesson_number`);
  `setup_checkpoints.sql` replaces `plan_next_lesson()` with the same order
  plus the reading start, so both must keep the `coalesce(plan_order,
  lesson_number)` ordering (and the reading start compares lesson numbers).
  `setup_plan_order.sql` sets the values and comes **after the seeds of the
  courses it orders** (math ideas, practice and strategies, money-smart,
  writing, grammar-ideas, reading-2, science and social practice, and the
  chapter stories, `reading-stories`, once they have a seed); a course that
  is not seeded yet is skipped, so re-run it after adding or re-running any
  of them. It owns plan_order for those courses (values not in its table go
  back to NULL). The Course page and the path stay in `lesson_number` order.
- **`setup_engagement.sql` after `daily_plan_v2.sql`, `setup_skills.sql`,
  `setup_review.sql` and `setup_reading.sql`.** `setup_reports.sql` after
  `daily_plan_v2.sql` (and `setup_skills.sql`). `setup_word_taps.sql` after
  `daily_plan_v2.sql`.
- **`setup_semester.sql` after `setup_reports.sql`**, and again after any
  re-run of it: it replaces `child_settings_get()` and `child_settings_set()`
  with versions that also know the semester dates.
- **Optional private enrolment.** Create the child in the parent dashboard first.
  Check the family account and child ID in the private database. For a free-choice
  learner, put `SET LOCAL scholar.choice_profile = '<profile UUID>';` immediately
  after `BEGIN;` in a private copy of `free_choice.sql`. For the three starter
  courses plus free choice, use `scholar.starter_profile` in `seed_starter_courses.sql`.
  For Jiu Jitsu, use `scholar.sport_profile` in `seed_jiu_jitsu.sql`. Run each
  complete transaction together. Never commit these values. Without a selection
  these scripts leave enrolments alone. Verify free choice before seeding grade
  courses, which are automatically assigned to learners on daily plans.
- **`setup_wallet.sql` after `setup_public_access.sql`.** The wallet
  adjustment policy is written when `setup_wallet.sql` runs: run after it,
  only a family account can adjust a wallet. The functions in
  `setup_wallet.sql`, `free_choice.sql` and `daily_plan_v2.sql` look for
  `family_accounts` each time they are called (a public account gets no
  wallet, no pay and no daily plan), so for them the order does not matter.
  The same holds for the reports (`child_week_report`, `child_records` in
  `setup_reports.sql`), check-up results (`checkpoint_runs_for` in
  `setup_checkpoints.sql`) and short-response review
  (`review_short_response` in `setup_review.sql`): not available to a public
  account. Their positions above are unchanged.
- **`setup_coin_awards.sql` before the app release that calls it.** The
  release adds and spends game coins only through `award_coins()` and
  `spend_coins()`; without them no coins are saved. The older app keeps
  working after the script has run.

## Production already runs `daily_plan_v2.sql`: the round 4 change

Only these functions of `daily_plan_v2.sql` changed. Paste these blocks alone
(not the whole file, which would undo `setup_skills.sql` and
`setup_checkpoints.sql`), then re-run `setup_plan_order.sql`:

- `default_plan_template()`, `plan_slot_payable()`, `plan_once_retired()`,
  `plan_step_free()` (new), `finish_daily_step()`
- `daily_plan()`: it returns one more column, so paste its
  `DROP FUNCTION IF EXISTS` line too, and afterwards

```sql
REVOKE ALL ON FUNCTION public.daily_plan(uuid), public.plan_step_free(uuid, date, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.daily_plan(uuid) TO authenticated;
```

Paste them in one go, `plan_step_free()` before the two that call it. A day
that is already built keeps its steps; the new default starts with the next
one. `plan_build_steps()` and `plan_next_lesson()` did not change.

## Who gets the second grade courses

The second grade seeds assign their courses to every child profile of a
family account (`family_accounts`, `setup_public_access.sql`) **on a
daily plan**, that is, not on free choice (`is_planned_child()` in
`setup_lesson_types.sql`, the same line the app draws in
`src/lib/courseAccess.js`). A free-choice child sees every
assigned course on the dashboard and is paid for finishing it, so second grade
courses there would be clutter and pay for work meant for the second grader.
Their own courses (Easy Math, Easy Spanish, Sight Words, plus Math Facts and
Spanish Quest from the older seeds) are unchanged. A parent can still tick any
course for any child on the parent page.

If an older copy of a second grade seed was already run on a database where
the free-choice children existed, they will have those courses. Check with:

```sql
SELECT p.name, c.slug FROM course_assignments a
JOIN profiles p ON p.id = a.profile_id JOIN courses c ON c.id = a.course_id
JOIN free_choice_profiles f ON f.profile_id = p.id
WHERE c.slug IN ('math-strategies', 'times-tables', 'math-ideas', 'math-practice', 'reading-2', 'reading-skills', 'reading-stories',
  'word-work-2', 'grammar-2', 'grammar-ideas', 'writing-2', 'science-2', 'science-practice', 'social-2',
  'social-practice', 'mind-quest', 'typing-1', 'money-smart', 'checkups');
```

and untick them on the parent page if they should not be there.

## A. The existing production database

Already run (July to December 2026, from the README and script headers):

- `setup_db.sql`, `migrate_visual_lessons.sql`, `seed_visual_lessons.sql`
- the July profile scripts `setup_profiles.sql` and `setup_learning_plans.sql`
  (branch `profiles-flashcards-wip`, not in this repo: they made
  `course_assignments`, `flashcard_decks` and `flashcard_progress`)
- `migrate_child_profiles.sql`, `seed_kids_course_assignments.sql`,
  `seed_math_facts.sql`, `setup_wallet.sql` (the 2026-11-14 hand-off)
- `free_choice.sql`, `seed_starter_courses.sql`, `daily_plan.sql` (the five-slot
  plan)
- the adult course seeds listed as live in the top README: `seed_ai_systems_design.sql`,
  `seed_coding_with_ai.sql`, `seed_llm_training_scale.sql`,
  `seed_mle_coding_refresh.sql`, `seed_pipeline_craft.sql`,
  `seed_practical_python.sql`, `seed_pytorch_speedrun.sql`,
  `seed_reddit_coding.sql`

Run now, in this order (all safe to re-run). Ship the app release with the
content first, so every `content_url` the seeds add already loads.

1. `setup_fact_speed.sql` - fact speed columns (if not run yet)
2. `setup_lesson_types.sql` - full lesson type check, `is_planned_child()`
3. `setup_public_access.sql` - free and family courses; then add the family account (its header)
4. `setup_wallet.sql` - again: no wallet for an account outside the family
5. `free_choice.sql` - again: public children finish free lessons with no pay
6. `setup_reading.sql` - reading responses
7. `daily_plan_v2.sql` - configurable plan; keeps today's five-slot day
8. `setup_skills.sql` - skill progress, the Review slot
9. `setup_checkpoints.sql` - check-ups, placement, reading start
10. `setup_review.sql` - parent review queue
11. `setup_review_rating.sql` - parent rating of reviewed work feeds mastery
12. `setup_investigation_log.sql` - science log work items
13. `setup_paper_photos.sql` - photos of paper work: private storage bucket, `paper` work items
14. `setup_engagement.sql` - streaks, weekly quest, reading log, fluency
15. `setup_reports.sql` - reports, child settings, screen time
16. `setup_semester.sql` - semester dates for the Progress section (after `setup_reports.sql`)
17. `setup_word_taps.sql` - words he tapped to hear
18. `setup_cog.sql` - Mind Quest progress
19. `seed_math_facts_2.sql`
20. `seed_math_ideas.sql`
21. `seed_math_ideas_2.sql`
22. `seed_math_practice.sql`
23. `seed_math_practice_2.sql` - math practice 51 to 85
24. `seed_reading.sql`
25. `seed_reading_2.sql`
26. `seed_reading_3.sql`
27. `seed_reading_4.sql`
28. `seed_reading_5.sql`
29. `seed_reading_6.sql` - passages 91 to 120
30. `seed_reading_skills.sql` - Reading Detective
31. `seed_reading_stories.sql` - Chapter Stories
32. `seed_word_work.sql`
33. `seed_grammar_writing.sql`
34. `seed_grammar_writing_2.sql` - grammar 19 to 36, writing 37 to 42, Grammar Ideas
35. `seed_science.sql`
36. `seed_social.sql`
37. `seed_science_social_practice.sql` - Science Practice, Social Studies Practice
38. `seed_enrichment.sql`
39. `seed_checkups.sql`
40. `setup_plan_order.sql` - where appended lessons come in the plan
41. `seed_communication_course.sql` - adult course (README: in progress)
42. `seed_jiu_jitsu.sql` - Jiu Jitsu: White Belt, optional assignment (written by `scripts/jiu_jitsu/build.mjs`)
43. `seed_guitar.sql` - Guitar: Chords, Songs and Theory, adult course (pages in `public/guitar`)
44. `setup_guitar_songs.sql` - songs each person marked as learned in the guitar course
45. `lock_shared_tables.sql` - locks other apps' tables in the shared production database (row security on, `true` policies dropped, no anon/authenticated access); does nothing on a database without those tables
46. `setup_account_deletion.sql` - delete account; follow the four steps in its header first (it refuses to install while `family_accounts` is empty)
47. `setup_home_base.sql` - parent-approved Home Base connections for one child’s plan and wallet
48. `setup_lesson_agent.sql` - optional per-child read access for the lesson API, disabled until a parent issues a key
49. `setup_family_ledger.sql` - parent-assigned money and stars, and explicitly approved Home Base wallet history
50. `seed_handwriting.sql` - optional Handwriting course. Update `setup_lesson_types.sql` first.
51. `setup_buddy_suits.sql` - required before Buddy reports, optional path milestones for consenting connections
52. `setup_offline_review.sql` - after the updated lesson agent and family ledger scripts, protect offline work and parent sign-off
53. `setup_buddy_reports.sql` - opt-in Buddy reports for parent review
54. `setup_buddy_sharing.sql`
55. `setup_active_days.sql`
56. `setup_coin_awards.sql` - game coins added once per finished lesson, spent in one step; run it **before** the app release that uses it

## B. A fresh database

1. `setup_db.sql` (run once) - courses, lessons, progress
2. `migrate_visual_lessons.sql` (run once) - lesson types, quiz results, player state
3. `seed_visual_lessons.sql`
4. `setup_profiles.sql` (not in this repo) - July script, branch `profiles-flashcards-wip`
5. `setup_learning_plans.sql` (not in this repo) - July script, same branch
6. `migrate_child_profiles.sql` - family profiles
7. `setup_public_access.sql` - free and family courses; then add the family account (its header)
8. `seed_kids_course_assignments.sql`
9. `seed_math_facts.sql`
10. `setup_wallet.sql`
11. `free_choice.sql` - optional free choice by ID
12. `seed_starter_courses.sql` - optional starter enrolment by ID
13. `daily_plan.sql` (run once) - never again after `daily_plan_v2.sql`
14. `setup_fact_speed.sql`
15. `setup_lesson_types.sql`
16. `setup_reading.sql`
17. `daily_plan_v2.sql`
18. `setup_skills.sql`
19. `setup_checkpoints.sql`
20. `setup_review.sql`
21. `setup_review_rating.sql`
22. `setup_investigation_log.sql`
23. `setup_paper_photos.sql`
24. `setup_engagement.sql`
25. `setup_reports.sql`
26. `setup_semester.sql`
27. `setup_word_taps.sql`
28. `setup_cog.sql`
29. `seed_math_facts_2.sql`
30. `seed_math_ideas.sql`
31. `seed_math_ideas_2.sql`
32. `seed_math_practice.sql`
33. `seed_math_practice_2.sql`
34. `seed_reading.sql`
35. `seed_reading_2.sql`
36. `seed_reading_3.sql`
37. `seed_reading_4.sql`
38. `seed_reading_5.sql`
39. `seed_reading_6.sql`
40. `seed_reading_skills.sql`
41. `seed_reading_stories.sql`
42. `seed_word_work.sql`
43. `seed_grammar_writing.sql`
44. `seed_grammar_writing_2.sql`
45. `seed_science.sql`
46. `seed_social.sql`
47. `seed_science_social_practice.sql`
48. `seed_enrichment.sql`
49. `seed_checkups.sql`
50. `setup_plan_order.sql`
51. `seed_communication_course.sql`
52. `seed_ai_systems_design.sql`
53. `seed_coding_with_ai.sql`
54. `seed_llm_training_scale.sql`
55. `seed_mle_coding_refresh.sql`
56. `seed_pipeline_craft.sql`
57. `seed_practical_python.sql`
58. `seed_pytorch_speedrun.sql`
59. `seed_reddit_coding.sql`
60. `seed_jiu_jitsu.sql` - optional assignment by ID
61. `seed_guitar.sql`
62. `setup_guitar_songs.sql`
63. `lock_shared_tables.sql` - locks other apps' tables in the shared production database (row security on, `true` policies dropped, no anon/authenticated access); does nothing on a database without those tables
64. `setup_account_deletion.sql` - needs the family account row from step 7
65. `setup_home_base.sql`
66. `setup_lesson_agent.sql`
67. `setup_family_ledger.sql`
68. `seed_handwriting.sql` - optional Handwriting course. Update `setup_lesson_types.sql` first.
69. `setup_buddy_suits.sql`
70. `setup_offline_review.sql`
71. `setup_buddy_reports.sql`
72. `setup_buddy_sharing.sql`
73. `setup_active_days.sql`
74. `setup_coin_awards.sql`

Also create the public `visual` storage bucket if you host content there
(`migrate_visual_lessons.sql` header); the app serves `/content/...` itself.

## Not in either list

- `diagnose_2026_11_14.sql` - read-only checks, paste when a hand-off script fails.
- `link_reading_sources.mjs`, `link_skill_sources.mjs` - content tools that
  edit `public/content/skills/grade2.json`; no database.
- `upload_*.py` - audio and visual uploads to Supabase Storage.

## Checks

    node tests/full-setup-db.mjs /abs/path/package.json   # with @electric-sql/pglite

The per-script PGlite tests (`tests/*-db.mjs`) check each script in detail;
`tests/plan-order-db.mjs` checks plan order and the rotation options
(`drop_finished`, `pairs`) the default day uses.
