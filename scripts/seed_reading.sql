-- Reading course: ten second grade passages (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2. Safe to re-run.

-- 1. Course row (kids audience so it is hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 10, 'kids', 4)
ON CONFLICT (slug) DO NOTHING;

-- 2. Ten passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'The Pancake Surprise', '/content/reading-2/lesson_01.json'),
  (2, 'Armadillos: Little Armored Ones', '/content/reading-2/lesson_02.json'),
  (3, 'The Lion and the Mouse', '/content/reading-2/lesson_03.json'),
  (4, 'The Blanket Fort', '/content/reading-2/lesson_04.json'),
  (5, 'Where Does Rain Come From?', '/content/reading-2/lesson_05.json'),
  (6, 'Snow in Texas', '/content/reading-2/lesson_06.json'),
  (7, 'How to Plant a Bean Seed', '/content/reading-2/lesson_07.json'),
  (8, 'Stone Soup', '/content/reading-2/lesson_08.json'),
  (9, 'How a Bike Moves', '/content/reading-2/lesson_09.json'),
  (10, 'The Wiggly Tooth', '/content/reading-2/lesson_10.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' ORDER BY l.lesson_number;
