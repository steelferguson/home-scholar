-- Reading course, batch 2: passages 11 to 30 (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_11.json to lesson_30.json. Safe to re-run, and
-- safe to run before or after scripts/seed_reading.sql.

-- 1. Course row (same as seed_reading.sql), then make sure lesson_count
--    covers this batch. GREATEST keeps a higher count from a later batch.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 30, 'kids', 4)
ON CONFLICT (slug) DO NOTHING;

UPDATE public.courses SET lesson_count = GREATEST(COALESCE(lesson_count, 0), 30)
WHERE slug = 'reading-2';

-- 2. Twenty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (11, 'The Birdhouse', '/content/reading-2/lesson_11.json'),
  (12, 'What Is Matter?', '/content/reading-2/lesson_12.json'),
  (13, 'The Ice Pop', '/content/reading-2/lesson_13.json'),
  (14, 'The Ant and the Grasshopper', '/content/reading-2/lesson_14.json'),
  (15, 'Solids, Liquids, and a Hot Day', '/content/reading-2/lesson_15.json'),
  (16, 'Camping in the Backyard', '/content/reading-2/lesson_16.json'),
  (17, 'How to Make a Map of Your Room', '/content/reading-2/lesson_17.json'),
  (18, 'Seven Continents, Five Oceans', '/content/reading-2/lesson_18.json'),
  (19, 'The Giant Turnip', '/content/reading-2/lesson_19.json'),
  (20, 'Pushes and Pulls', '/content/reading-2/lesson_20.json'),
  (21, 'The Cardboard Robot', '/content/reading-2/lesson_21.json'),
  (22, 'Something Had to Shake', '/content/reading-2/lesson_22.json'),
  (23, 'Why Can You Hear a Drum?', '/content/reading-2/lesson_23.json'),
  (24, 'The Messy Park', '/content/reading-2/lesson_24.json'),
  (25, 'Ollie at Bat', '/content/reading-2/lesson_25.json'),
  (26, 'Every Kid Needs a Library Card', '/content/reading-2/lesson_26.json'),
  (27, 'The Wind and the Sun', '/content/reading-2/lesson_27.json'),
  (28, 'Mayor, Governor, and President', '/content/reading-2/lesson_28.json'),
  (29, 'A Letter from Austin', '/content/reading-2/lesson_29.json'),
  (30, 'The Night of Shooting Stars', '/content/reading-2/lesson_30.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same as seed_reading.sql; a no-op if done).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT c.lesson_count, l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' AND l.lesson_number BETWEEN 11 AND 30 ORDER BY l.lesson_number;
