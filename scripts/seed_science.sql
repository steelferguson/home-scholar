-- Science (second grade): 20 kid-theme visual lessons in four units
-- (matter; force, motion and sound; Earth and space; living things), with
-- science widgets (sort bins, food chain, life cycle, weather chart, label a
-- diagram, change matter) and a Try it at home activity card at the end of
-- each lesson. Lessons are lesson_type 'visual'; the content's
-- "theme": "kid" switches the player to the full-screen kid look, so no
-- schema change is needed.
-- Run in the Supabase SQL Editor after the release that ships
-- /content/science-2. Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('science-2', 'Science', 'Second grade science in short picture lessons: matter, pushes and pulls, sound, the Sun and Moon, rocks, weather, and living things. Each lesson ends with a hands-on idea to try at home.', 'English', 'English', 20, 'kids', 10)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/science-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'What Is It Like?', '/content/science-2/lesson_01.json'),
  (2, 'Solids and Liquids', '/content/science-2/lesson_02.json'),
  (3, 'Heating and Cooling', '/content/science-2/lesson_03.json'),
  (4, 'Cut, Fold and Sand', '/content/science-2/lesson_04.json'),
  (5, 'Build With Materials', '/content/science-2/lesson_05.json'),
  (6, 'Pushes and Pulls', '/content/science-2/lesson_06.json'),
  (7, 'Bigger Push, Bigger Change', '/content/science-2/lesson_07.json'),
  (8, 'Ramps and Rough Roads', '/content/science-2/lesson_08.json'),
  (9, 'Sound Is Shaking', '/content/science-2/lesson_09.json'),
  (10, 'Loud, Soft, High and Low', '/content/science-2/lesson_10.json'),
  (11, 'Our Star, the Sun', '/content/science-2/lesson_11.json'),
  (12, 'The Moon and the Night Sky', '/content/science-2/lesson_12.json'),
  (13, 'Rocks Rock', '/content/science-2/lesson_13.json'),
  (14, 'Water Shapes the Land', '/content/science-2/lesson_14.json'),
  (15, 'Weather Watchers', '/content/science-2/lesson_15.json'),
  (16, 'What Living Things Need', '/content/science-2/lesson_16.json'),
  (17, 'Food Chains', '/content/science-2/lesson_17.json'),
  (18, 'Plant Parts', '/content/science-2/lesson_18.json'),
  (19, 'Body Parts That Help Animals', '/content/science-2/lesson_19.json'),
  (20, 'Life Cycles', '/content/science-2/lesson_20.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'science-2'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_ideas.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'science-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'science-2' ORDER BY l.lesson_number;
