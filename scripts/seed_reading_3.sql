-- Reading course, batch 3: passages 31 to 50 (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_31.json to lesson_50.json. Safe to re-run, and
-- safe to run before or after the other reading seeds.

-- 1. Course row, same as scripts/seed_reading.sql. If it already exists, only
--    raise lesson_count; GREATEST keeps it from going down if a later batch
--    already raised it.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 50, 'kids', 4)
ON CONFLICT (slug) DO UPDATE SET lesson_count = GREATEST(public.courses.lesson_count, 50);

-- 2. Twenty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (31, 'The Crow and the Pitcher', '/content/reading-2/lesson_31.json'),
  (32, 'The Sun, the Moon, and the Stars', '/content/reading-2/lesson_32.json'),
  (33, 'The Stomp Rocket', '/content/reading-2/lesson_33.json'),
  (34, 'Why the Sun and the Moon Live in the Sky', '/content/reading-2/lesson_34.json'),
  (35, 'Rocks All Around', '/content/reading-2/lesson_35.json'),
  (36, 'How to Make a Rain Gauge', '/content/reading-2/lesson_36.json'),
  (37, 'Pecos Bill Rides a Tornado', '/content/reading-2/lesson_37.json'),
  (38, 'Hurricanes and Tornadoes', '/content/reading-2/lesson_38.json'),
  (39, 'Campfire Stars', '/content/reading-2/lesson_39.json'),
  (40, 'The Raccoon Who Came to Camp', '/content/reading-2/lesson_40.json'),
  (41, 'Anansi and the Pot of Wisdom', '/content/reading-2/lesson_41.json'),
  (42, 'The Case of the Missing Cookies', '/content/reading-2/lesson_42.json'),
  (43, 'Nana June''s Timeline', '/content/reading-2/lesson_43.json'),
  (44, 'A Birthday for Texas', '/content/reading-2/lesson_44.json'),
  (45, 'George Washington Carver, the Plant Doctor', '/content/reading-2/lesson_45.json'),
  (46, 'Gifts from the Earth', '/content/reading-2/lesson_46.json'),
  (47, 'Bats Make Great Neighbors', '/content/reading-2/lesson_47.json'),
  (48, 'The Roly-Poly', '/content/reading-2/lesson_48.json'),
  (49, 'Who Eats What? Food Chains', '/content/reading-2/lesson_49.json'),
  (50, 'Built for the Desert', '/content/reading-2/lesson_50.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_reading.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' AND l.lesson_number BETWEEN 31 AND 50
ORDER BY l.lesson_number;
