-- Chapter Stories (reading-stories): six stories of five chapters each, 30
-- reading_passage lessons. Each chapter after the first starts with what
-- happened earlier (from memory, then "The story so far"); chapters 1 to 4 end
-- with a prediction the next chapter answers; every chapter has "prove it"
-- questions and one "It does not say". No read-aloud: he does the reading.
-- Run in the Supabase SQL Editor after setup_lesson_types.sql (it defines
-- is_planned_child and allows reading_passage), setup_reading.sql, and after
-- the release that ships /content/reading-stories. Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned). The slug
--    starts with "reading", so reports file it under Reading.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-stories', 'Chapter Stories', 'Six stories with five chapters each: a dog who will not stay home, a mixed-up camping trip, a bathtub race car, a real monarch, a missing bell and a bone in a creek. Remember what happened, predict what comes next, and prove it from the text.', 'English', 'English', 30, 'kids', 5)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/reading-stories/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'reading_passage', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'The Dog Who Would Not Stay 1: Turbo Gets Out', '/content/reading-stories/lesson_01.json'),
  (2, 'The Dog Who Would Not Stay 2: The Hole Behind the Bush', '/content/reading-stories/lesson_02.json'),
  (3, 'The Dog Who Would Not Stay 3: Up and Over', '/content/reading-stories/lesson_03.json'),
  (4, 'The Dog Who Would Not Stay 4: The Blue Door', '/content/reading-stories/lesson_04.json'),
  (5, 'The Dog Who Would Not Stay 5: Good Dog, Turbo', '/content/reading-stories/lesson_05.json'),
  (6, 'Camp Cattywampus 1: Everything We Need', '/content/reading-stories/lesson_06.json'),
  (7, 'Camp Cattywampus 2: Something Went Crunch', '/content/reading-stories/lesson_07.json'),
  (8, 'Camp Cattywampus 3: The Cookie Bandits', '/content/reading-stories/lesson_08.json'),
  (9, 'Camp Cattywampus 4: Up the Hill', '/content/reading-stories/lesson_09.json'),
  (10, 'Camp Cattywampus 5: The Best Worst Trip', '/content/reading-stories/lesson_10.json'),
  (11, 'The Great Bathtub Derby 1: Four Wheels and a Brake', '/content/reading-stories/lesson_11.json'),
  (12, 'The Great Bathtub Derby 2: One Nut Too Many', '/content/reading-stories/lesson_12.json'),
  (13, 'The Great Bathtub Derby 3: Check It Twice', '/content/reading-stories/lesson_13.json'),
  (14, 'The Great Bathtub Derby 4: Down Muddy Hill', '/content/reading-stories/lesson_14.json'),
  (15, 'The Great Bathtub Derby 5: The Golden Duck', '/content/reading-stories/lesson_15.json'),
  (16, 'Pearl the Monarch 1: A Dot on a Leaf', '/content/reading-stories/lesson_16.json'),
  (17, 'Pearl the Monarch 2: Eat, Eat, Eat', '/content/reading-stories/lesson_17.json'),
  (18, 'Pearl the Monarch 3: The Green Case', '/content/reading-stories/lesson_18.json'),
  (19, 'Pearl the Monarch 4: Wet Wings', '/content/reading-stories/lesson_19.json'),
  (20, 'Pearl the Monarch 5: The Long Way South', '/content/reading-stories/lesson_20.json'),
  (21, 'The Case of the Missing Bell 1: No Bong Today', '/content/reading-stories/lesson_21.json'),
  (22, 'The Case of the Missing Bell 2: Squeak, Squeak, Squeak', '/content/reading-stories/lesson_22.json'),
  (23, 'The Case of the Missing Bell 3: Clunk', '/content/reading-stories/lesson_23.json'),
  (24, 'The Case of the Missing Bell 4: Sparks at the Metal Shop', '/content/reading-stories/lesson_24.json'),
  (25, 'The Case of the Missing Bell 5: Bong!', '/content/reading-stories/lesson_25.json'),
  (26, 'The Bone in Dry Creek 1: Not a Rock', '/content/reading-stories/lesson_26.json'),
  (27, 'The Bone in Dry Creek 2: Dr. Okoye Says Wait', '/content/reading-stories/lesson_27.json'),
  (28, 'The Bone in Dry Creek 3: The Storm Night', '/content/reading-stories/lesson_28.json'),
  (29, 'The Bone in Dry Creek 4: Brushes and String', '/content/reading-stories/lesson_29.json'),
  (30, 'The Bone in Dry Creek 5: Found by Ruthie and Cole', '/content/reading-stories/lesson_30.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-stories'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_science.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-stories'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-stories' ORDER BY l.lesson_number;
