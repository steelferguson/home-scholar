-- Math Ideas: 17 kid-theme visual concept lessons (what adding, subtracting,
-- multiplying and dividing mean, with hands-on widgets). Lessons are
-- lesson_type 'visual'; the content's "theme": "kid" switches the player to
-- the full-screen kid look, so no schema change is needed.
-- Run in the Supabase SQL Editor after the release that ships
-- /content/math-ideas. Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('math-ideas', 'Math Ideas', 'See and move what adding, subtracting, multiplying and dividing mean: ten frames, number lines, blocks, arrays and fair shares.', 'English', 'English', 17, 'kids', 9)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/math-ideas/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'What Adding Means', '/content/math-ideas/lesson_01.json'),
  (2, 'Make Ten', '/content/math-ideas/lesson_02.json'),
  (3, 'Adding on a Number Line', '/content/math-ideas/lesson_03.json'),
  (4, 'Adding Tens and Ones', '/content/math-ideas/lesson_04.json'),
  (5, 'Regrouping: Trade Ten Ones for a Ten', '/content/math-ideas/lesson_05.json'),
  (6, 'What Subtracting Means', '/content/math-ideas/lesson_06.json'),
  (7, 'Subtracting on a Number Line', '/content/math-ideas/lesson_07.json'),
  (8, 'Subtracting as Comparing', '/content/math-ideas/lesson_08.json'),
  (9, 'Breaking a Ten to Subtract', '/content/math-ideas/lesson_09.json'),
  (10, 'Fact Families', '/content/math-ideas/lesson_10.json'),
  (11, 'Equal Groups', '/content/math-ideas/lesson_11.json'),
  (12, 'Arrays', '/content/math-ideas/lesson_12.json'),
  (13, 'Skip Counting', '/content/math-ideas/lesson_13.json'),
  (14, 'Multiplying by 2, 5 and 10', '/content/math-ideas/lesson_14.json'),
  (15, 'Sharing Fairly', '/content/math-ideas/lesson_15.json'),
  (16, 'Making Groups', '/content/math-ideas/lesson_16.json'),
  (17, 'Multiplication and Division Are Partners', '/content/math-ideas/lesson_17.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-ideas'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'math-ideas'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'math-ideas' ORDER BY l.lesson_number;
