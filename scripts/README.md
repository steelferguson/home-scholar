# Database scripts: what to run, in what order

Every `.sql` file here is pasted into the Supabase SQL Editor by hand. This
page is the one ordered list. `tests/full-setup-db.mjs` applies both lists
below, in this order, twice, on an offline Postgres (PGlite) and checks the
result, so keep this page and that test in step: the test reads the numbered
lists from this file.

Run once means the script is not safe to run again (it creates tables or
policies without `IF NOT EXISTS`, or, for `daily_plan.sql`, it would undo a
later script). Everything else is safe to re-run.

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
- **`free_choice.sql` needs the family's profiles** (Rush and Zinc) to exist
  the first time, and `seed_jett_courses.sql` needs Rush. On a fresh database,
  sign in and add the children on the parent page before running them.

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

The second grade seeds assign their courses to every child profile **on a
daily plan**, that is, not on free choice (`is_planned_child()` in
`setup_lesson_types.sql`, the same line the app draws in
`src/lib/courseAccess.js`). A free-choice child (Jett, 5, and Zinc) sees every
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
- `free_choice.sql`, `seed_jett_courses.sql`, `daily_plan.sql` (the five-slot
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
3. `setup_reading.sql` - reading responses
4. `daily_plan_v2.sql` - configurable plan; keeps today's five-slot day
5. `setup_skills.sql` - skill progress, the Review slot
6. `setup_checkpoints.sql` - check-ups, placement, reading start
7. `setup_review.sql` - parent review queue
8. `setup_review_rating.sql` - parent rating of reviewed work feeds mastery
9. `setup_investigation_log.sql` - science log work items
10. `setup_paper_photos.sql` - photos of paper work: private storage bucket, `paper` work items
11. `setup_engagement.sql` - streaks, weekly quest, reading log, fluency
12. `setup_reports.sql` - reports, child settings, screen time
13. `setup_semester.sql` - semester dates for the Progress section (after `setup_reports.sql`)
14. `setup_word_taps.sql` - words he tapped to hear
15. `setup_cog.sql` - Mind Quest progress
16. `seed_math_facts_2.sql`
17. `seed_math_ideas.sql`
18. `seed_math_ideas_2.sql`
19. `seed_math_practice.sql`
20. `seed_math_practice_2.sql` - math practice 51 to 85
21. `seed_reading.sql`
22. `seed_reading_2.sql`
23. `seed_reading_3.sql`
24. `seed_reading_4.sql`
25. `seed_reading_5.sql`
26. `seed_reading_6.sql` - passages 91 to 120
27. `seed_reading_skills.sql` - Reading Detective
28. `seed_reading_stories.sql` - Chapter Stories
29. `seed_word_work.sql`
30. `seed_grammar_writing.sql`
31. `seed_grammar_writing_2.sql` - grammar 19 to 36, writing 37 to 42, Grammar Ideas
32. `seed_science.sql`
33. `seed_social.sql`
34. `seed_science_social_practice.sql` - Science Practice, Social Studies Practice
35. `seed_enrichment.sql`
36. `seed_checkups.sql`
37. `setup_plan_order.sql` - where appended lessons come in the plan
38. `seed_communication_course.sql` - adult course (README: in progress)
39. `seed_jiu_jitsu.sql` - Jiu Jitsu: White Belt, assigned to Rush (written by `scripts/jiu_jitsu/build.mjs`)
40. `seed_guitar.sql` - Guitar: Chords, Songs and Theory, adult course (pages in `public/guitar`)

## B. A fresh database

1. `setup_db.sql` (run once) - courses, lessons, progress
2. `migrate_visual_lessons.sql` (run once) - lesson types, quiz results, player state
3. `seed_visual_lessons.sql`
4. `setup_profiles.sql` (not in this repo) - July script, branch `profiles-flashcards-wip`
5. `setup_learning_plans.sql` (not in this repo) - July script, same branch
6. `migrate_child_profiles.sql` - family profiles
7. `seed_kids_course_assignments.sql`
8. `seed_math_facts.sql`
9. `setup_wallet.sql`
10. `free_choice.sql` - needs the Rush and Zinc profiles
11. `seed_jett_courses.sql` - needs the Rush profile
12. `daily_plan.sql` (run once) - never again after `daily_plan_v2.sql`
13. `setup_fact_speed.sql`
14. `setup_lesson_types.sql`
15. `setup_reading.sql`
16. `daily_plan_v2.sql`
17. `setup_skills.sql`
18. `setup_checkpoints.sql`
19. `setup_review.sql`
20. `setup_review_rating.sql`
21. `setup_investigation_log.sql`
22. `setup_paper_photos.sql`
23. `setup_engagement.sql`
24. `setup_reports.sql`
25. `setup_semester.sql`
26. `setup_word_taps.sql`
27. `setup_cog.sql`
28. `seed_math_facts_2.sql`
29. `seed_math_ideas.sql`
30. `seed_math_ideas_2.sql`
31. `seed_math_practice.sql`
32. `seed_math_practice_2.sql`
33. `seed_reading.sql`
34. `seed_reading_2.sql`
35. `seed_reading_3.sql`
36. `seed_reading_4.sql`
37. `seed_reading_5.sql`
38. `seed_reading_6.sql`
39. `seed_reading_skills.sql`
40. `seed_reading_stories.sql`
41. `seed_word_work.sql`
42. `seed_grammar_writing.sql`
43. `seed_grammar_writing_2.sql`
44. `seed_science.sql`
45. `seed_social.sql`
46. `seed_science_social_practice.sql`
47. `seed_enrichment.sql`
48. `seed_checkups.sql`
49. `setup_plan_order.sql`
50. `seed_communication_course.sql`
51. `seed_ai_systems_design.sql`
52. `seed_coding_with_ai.sql`
53. `seed_llm_training_scale.sql`
54. `seed_mle_coding_refresh.sql`
55. `seed_pipeline_craft.sql`
56. `seed_practical_python.sql`
57. `seed_pytorch_speedrun.sql`
58. `seed_reddit_coding.sql`
59. `seed_jiu_jitsu.sql` - needs the Rush profile to assign it
60. `seed_guitar.sql`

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
