-- Reading course, batch 4: passages 51 to 70 (reading_passage lessons).
-- Run in the Supabase SQL Editor AFTER scripts/setup_reading.sql (which adds
-- the reading_passage lesson type) and after the release that ships
-- /content/reading-2/lesson_51.json to lesson_70.json. Safe to re-run, and
-- safe to run before or after the other reading seeds.

-- 1. Course row, same as scripts/seed_reading.sql. If it already exists, only
--    raise lesson_count; GREATEST keeps it from going down if a later batch
--    already raised it.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-2', 'Reading', 'A short story, poem or article each day. Read it, then answer questions by looking back at the text.', 'English', 'English', 70, 'kids', 4)
ON CONFLICT (slug) DO UPDATE SET lesson_count = GREATEST(public.courses.lesson_count, 70);

-- 2. Twenty passages. Content JSON ships with the app at /content/reading-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (51, 'The Saving Jar, Part 1', '/content/reading-2/lesson_51.json'),
  (52, 'The Saving Jar, Part 2', '/content/reading-2/lesson_52.json'),
  (53, 'Beaks, Feet, and Tails', '/content/reading-2/lesson_53.json'),
  (54, 'The Elves and the Shoemaker', '/content/reading-2/lesson_54.json'),
  (55, 'What the Barn Owl Has', '/content/reading-2/lesson_55.json'),
  (56, 'Telling Time, Then and Now', '/content/reading-2/lesson_56.json'),
  (57, 'The Pizza Timer', '/content/reading-2/lesson_57.json'),
  (58, 'Coins in Your Pocket', '/content/reading-2/lesson_58.json'),
  (59, 'Three Tacos, Four Cousins', '/content/reading-2/lesson_59.json'),
  (60, 'How to Measure a Room with Your Feet', '/content/reading-2/lesson_60.json'),
  (61, 'Who Made My Breakfast?', '/content/reading-2/lesson_61.json'),
  (62, 'The Town Mouse and the Country Mouse', '/content/reading-2/lesson_62.json'),
  (63, 'Mutton Busting', '/content/reading-2/lesson_63.json'),
  (64, 'Let Kids Help Cook Dinner', '/content/reading-2/lesson_64.json'),
  (65, 'Shapes That Hold Up Buildings', '/content/reading-2/lesson_65.json'),
  (66, 'Saturday at the Farmers Market', '/content/reading-2/lesson_66.json'),
  (67, 'Bessie Coleman Takes to the Sky', '/content/reading-2/lesson_67.json'),
  (68, 'A Food Chain in the Gulf', '/content/reading-2/lesson_68.json'),
  (69, 'The Lizard in the Laundry', '/content/reading-2/lesson_69.json'),
  (70, 'Rabbit and Coyote at the Pond', '/content/reading-2/lesson_70.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Lesson 31 was rewritten: it repeated the fable in lesson 27 and is now
--    "The Crow and the Pitcher" (same file, /content/reading-2/lesson_31.json).
--    A database seeded with the old title gets the new one here.
UPDATE public.lessons l SET title = 'The Crow and the Pitcher'
FROM public.courses c
WHERE c.id = l.course_id AND c.slug = 'reading-2' AND l.lesson_number = 31
  AND l.title IS DISTINCT FROM 'The Crow and the Pitcher';

-- 4. Give every child on a daily plan (not free choice) the course (same shape as seed_reading.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-2' AND (l.lesson_number = 31 OR l.lesson_number BETWEEN 51 AND 70)
ORDER BY l.lesson_number;
