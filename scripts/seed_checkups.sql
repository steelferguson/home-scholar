-- Check-ups course: the week 1 placement check and the six-week checkpoints
-- (lesson type checkpoint, SECOND_GRADE_PLAN.md 7.9). Each lesson is a JSON
-- definition read by src/lib/checkpoint.js; answers go to checkpoint_runs.
-- Run in the Supabase SQL Editor AFTER scripts/setup_lesson_types.sql (which
-- allows the checkpoint lesson type), scripts/setup_checkpoints.sql, and the
-- release that ships /content/checkups. Safe to re-run.

-- 1. Course row (kids audience so it is hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('checkups', 'Check-ups', 'Short checks that show what you know, so your lessons start in the right place. Not a test you pass or fail.', 'English', 'English', 4, 'kids', 3)
ON CONFLICT (slug) DO NOTHING;

UPDATE public.courses SET lesson_count = GREATEST(COALESCE(lesson_count, 0), 4) WHERE slug = 'checkups';

-- 2. The check-ups. Content JSON ships with the app at /content/checkups/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'checkpoint', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Getting Started Check-up', '/content/checkups/lesson_01.json'),
  (2, 'Week 6 Check-up', '/content/checkups/lesson_02.json'),
  (3, 'Week 12 Check-up', '/content/checkups/lesson_03.json'),
  (4, 'Week 18 Check-up', '/content/checkups/lesson_04.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'checkups'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'checkups'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'checkups' ORDER BY l.lesson_number;
