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
- **`seed_reading.sql` to `seed_reading_5.sql` in number order**, after
  `setup_reading.sql`.
- **`setup_engagement.sql` after `daily_plan_v2.sql`, `setup_skills.sql`,
  `setup_review.sql` and `setup_reading.sql`.** `setup_reports.sql` after
  `daily_plan_v2.sql` (and `setup_skills.sql`).
- **`free_choice.sql` needs the family's profiles** (Rush and Zinc) to exist
  the first time, and `seed_jett_courses.sql` needs Rush. On a fresh database,
  sign in and add the children on the parent page before running them.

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
WHERE c.slug IN ('math-strategies', 'times-tables', 'math-ideas', 'math-practice', 'reading-2', 'word-work-2',
  'grammar-2', 'writing-2', 'science-2', 'social-2', 'mind-quest', 'typing-1', 'money-smart', 'checkups');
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
8. `setup_engagement.sql` - streaks, weekly quest, reading log, fluency
9. `setup_reports.sql` - reports, child settings, screen time
10. `setup_cog.sql` - Mind Quest progress
11. `seed_math_facts_2.sql`
12. `seed_math_ideas.sql`
13. `seed_math_ideas_2.sql`
14. `seed_math_practice.sql`
15. `seed_reading.sql`
16. `seed_reading_2.sql`
17. `seed_reading_3.sql`
18. `seed_reading_4.sql`
19. `seed_reading_5.sql`
20. `seed_word_work.sql`
21. `seed_grammar_writing.sql`
22. `seed_science.sql`
23. `seed_social.sql`
24. `seed_enrichment.sql`
25. `seed_checkups.sql`
26. `seed_communication_course.sql` - adult course (README: in progress)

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
20. `setup_engagement.sql`
21. `setup_reports.sql`
22. `setup_cog.sql`
23. `seed_math_facts_2.sql`
24. `seed_math_ideas.sql`
25. `seed_math_ideas_2.sql`
26. `seed_math_practice.sql`
27. `seed_reading.sql`
28. `seed_reading_2.sql`
29. `seed_reading_3.sql`
30. `seed_reading_4.sql`
31. `seed_reading_5.sql`
32. `seed_word_work.sql`
33. `seed_grammar_writing.sql`
34. `seed_science.sql`
35. `seed_social.sql`
36. `seed_enrichment.sql`
37. `seed_checkups.sql`
38. `seed_communication_course.sql`
39. `seed_ai_systems_design.sql`
40. `seed_coding_with_ai.sql`
41. `seed_llm_training_scale.sql`
42. `seed_mle_coding_refresh.sql`
43. `seed_pipeline_craft.sql`
44. `seed_practical_python.sql`
45. `seed_pytorch_speedrun.sql`
46. `seed_reddit_coding.sql`

Also create the public `visual` storage bucket if you host content there
(`migrate_visual_lessons.sql` header); the app serves `/content/...` itself.

## Not in either list

- `diagnose_2026_11_14.sql` - read-only checks, paste when a hand-off script fails.
- `link_reading_sources.mjs`, `link_skill_sources.mjs` - content tools that
  edit `public/content/skills/grade2.json`; no database.
- `upload_*.py` - audio and visual uploads to Supabase Storage.

## Checks

    node tests/full-setup-db.mjs /abs/path/package.json   # with @electric-sql/pglite

The per-script PGlite tests (`tests/*-db.mjs`) check each script in detail.
