-- Reading course, batch 6: passages 91 to 120 (reading_passage lessons).
-- A top level past the 90-passage semester: 250 to 360 words, about 580L to
-- 700L. Targets setting, predicting and point of view, and every passage has
-- an "It does not say" question whose tempting answer is a made-up fact.
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_91.json to lesson_120.json. Safe to re-run, and
-- safe to run before or after the other reading seeds.

-- 1. Course row, same as scripts/seed_reading.sql. If it already exists, only
--    raise lesson_count; GREATEST keeps it from going down if a later batch
--    already raised it.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 120, 'kids', 4)
ON CONFLICT (slug) DO UPDATE SET lesson_count = GREATEST(public.courses.lesson_count, 120);

-- 2. Thirty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (91, 'The Night the Lights Went Out', '/content/reading-2/lesson_91.json'),
  (92, 'Caves Under Texas', '/content/reading-2/lesson_92.json'),
  (93, 'The Fox and the Grapes', '/content/reading-2/lesson_93.json'),
  (94, 'Thunder on the Porch', '/content/reading-2/lesson_94.json'),
  (95, 'The Garden Thief', '/content/reading-2/lesson_95.json'),
  (96, 'How Seeds Travel', '/content/reading-2/lesson_96.json'),
  (97, 'The Lemonade Stand', '/content/reading-2/lesson_97.json'),
  (98, 'The New Kid From Monterrey', '/content/reading-2/lesson_98.json'),
  (99, 'Mary Anning, Fossil Hunter', '/content/reading-2/lesson_99.json'),
  (100, 'How to Make a Sundial', '/content/reading-2/lesson_100.json'),
  (101, 'The Mitten', '/content/reading-2/lesson_101.json'),
  (102, 'Prairie Dog Towns', '/content/reading-2/lesson_102.json'),
  (103, 'Tamales With Tía Rosa', '/content/reading-2/lesson_103.json'),
  (104, 'Our School Needs a Garden', '/content/reading-2/lesson_104.json'),
  (105, 'Fireflies: A Poem and an Article', '/content/reading-2/lesson_105.json'),
  (106, 'Lost at the State Fair', '/content/reading-2/lesson_106.json'),
  (107, 'Why Leaves Change Color', '/content/reading-2/lesson_107.json'),
  (108, 'The Cardinal at the Feeder', '/content/reading-2/lesson_108.json'),
  (109, 'The Milkmaid and Her Pail', '/content/reading-2/lesson_109.json'),
  (110, 'Peanut Goes Missing', '/content/reading-2/lesson_110.json'),
  (111, 'Wind Power on the Plains', '/content/reading-2/lesson_111.json'),
  (112, 'A Letter From Big Bend', '/content/reading-2/lesson_112.json'),
  (113, 'The Pumpkin Contest', '/content/reading-2/lesson_113.json'),
  (114, 'The Week I Lost My Voice', '/content/reading-2/lesson_114.json'),
  (115, 'Sea Turtles on Padre Island', '/content/reading-2/lesson_115.json'),
  (116, 'The Clever Rabbit and the Lion', '/content/reading-2/lesson_116.json'),
  (117, 'One Snow Day, Two Stories', '/content/reading-2/lesson_117.json'),
  (118, 'The Swimming Hole', '/content/reading-2/lesson_118.json'),
  (119, 'How Bees Make Honey', '/content/reading-2/lesson_119.json'),
  (120, 'The Birthday Clue Hunt', '/content/reading-2/lesson_120.json')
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
WHERE c.slug = 'reading-2' AND l.lesson_number BETWEEN 91 AND 120
ORDER BY l.lesson_number;
