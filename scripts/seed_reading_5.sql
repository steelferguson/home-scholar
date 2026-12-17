-- Reading course, batch 5: passages 71 to 90 (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_71.json to lesson_90.json. Safe to re-run, and
-- safe to run before or after the other reading seeds.

-- 1. Course row, same as scripts/seed_reading.sql. If it already exists, only
--    raise lesson_count; GREATEST keeps it from going down if a later batch
--    already raised it.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 90, 'kids', 4)
ON CONFLICT (slug) DO UPDATE SET lesson_count = GREATEST(public.courses.lesson_count, 90);

-- 2. Twenty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (71, 'Eight Fair Slices', '/content/reading-2/lesson_71.json'),
  (72, 'From Egg to Butterfly', '/content/reading-2/lesson_72.json'),
  (73, 'The Tortoise and the Hare', '/content/reading-2/lesson_73.json'),
  (74, 'Frogs: An Article and a Poem', '/content/reading-2/lesson_74.json'),
  (75, 'How to Do a Research Project', '/content/reading-2/lesson_75.json'),
  (76, 'The Puppy Name Vote', '/content/reading-2/lesson_76.json'),
  (77, 'Four Seasons on Our Street', '/content/reading-2/lesson_77.json'),
  (78, 'Why Do We Have Seasons?', '/content/reading-2/lesson_78.json'),
  (79, 'The Boy Who Cried Wolf', '/content/reading-2/lesson_79.json'),
  (80, 'Mae Jemison, Doctor in Space', '/content/reading-2/lesson_80.json'),
  (81, 'Inventors Solve Problems', '/content/reading-2/lesson_81.json'),
  (82, 'The One That Got Away', '/content/reading-2/lesson_82.json'),
  (83, 'Symbols of Texas', '/content/reading-2/lesson_83.json'),
  (84, 'Our Town Needs a Bike Path', '/content/reading-2/lesson_84.json'),
  (85, 'Helpers Who Keep a City Running', '/content/reading-2/lesson_85.json'),
  (86, 'The Sock-Finder 3000', '/content/reading-2/lesson_86.json'),
  (87, 'Dogs or Cats? Two Opinions', '/content/reading-2/lesson_87.json'),
  (88, 'Why the Bear Has a Short Tail', '/content/reading-2/lesson_88.json'),
  (89, 'The Sunflower''s Year', '/content/reading-2/lesson_89.json'),
  (90, 'The Last Day of Second Grade', '/content/reading-2/lesson_90.json')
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
WHERE c.slug = 'reading-2' AND l.lesson_number BETWEEN 71 AND 90
ORDER BY l.lesson_number;
