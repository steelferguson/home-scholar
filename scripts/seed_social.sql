-- Social Studies (second grade, Texas): 20 kid-theme visual lessons in four
-- units of five. Unit 1 maps and geography (lessons 1 to 5), unit 2 citizens
-- and government, including good citizenship (6 to 10), unit 3 history (11 to
-- 15), unit 4 economics (16 to 20). Lessons are lesson_type 'visual'; the
-- content's "theme": "kid" switches the player to the full-screen kid look,
-- so no schema change is needed. Widgets: docs/KID_WIDGETS.md, Social Studies.
-- Run in the Supabase SQL Editor after the release that ships
-- /content/social-2. Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('social-2', 'Social Studies', 'Maps and geography, good citizens and government, history and holidays, and money choices: short lessons with maps, timelines, symbols and a tiny shop.', 'English', 'English', 20, 'kids', 11)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/social-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'What Is a Map?', '/content/social-2/lesson_01.json'),
  (2, 'Using a Map', '/content/social-2/lesson_02.json'),
  (3, 'Continents and Oceans', '/content/social-2/lesson_03.json'),
  (4, 'Landforms and Water', '/content/social-2/lesson_04.json'),
  (5, 'Where We Live', '/content/social-2/lesson_05.json'),
  (6, 'Good Citizens', '/content/social-2/lesson_06.json'),
  (7, 'Rules and Laws', '/content/social-2/lesson_07.json'),
  (8, 'Government and Community Helpers', '/content/social-2/lesson_08.json'),
  (9, 'Mayor, Governor, President', '/content/social-2/lesson_09.json'),
  (10, 'Symbols, Pledges, and Voting', '/content/social-2/lesson_10.json'),
  (11, 'Past, Present, and Future', '/content/social-2/lesson_11.json'),
  (12, 'Timelines', '/content/social-2/lesson_12.json'),
  (13, 'Long Ago and Today', '/content/social-2/lesson_13.json'),
  (14, 'People Who Made a Difference', '/content/social-2/lesson_14.json'),
  (15, 'Holidays and Why We Celebrate', '/content/social-2/lesson_15.json'),
  (16, 'Needs and Wants', '/content/social-2/lesson_16.json'),
  (17, 'Goods and Services', '/content/social-2/lesson_17.json'),
  (18, 'Producers and Consumers', '/content/social-2/lesson_18.json'),
  (19, 'Work, Earning, and Income', '/content/social-2/lesson_19.json'),
  (20, 'Scarcity, Choices, and Saving', '/content/social-2/lesson_20.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'social-2'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_ideas.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'social-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'social-2' ORDER BY l.lesson_number;
