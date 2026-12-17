-- Math Ideas, part 2: lessons 18 to 52, the rest of second grade math as
-- hands-on kid lessons (place value to 1,200, even and odd, time, money,
-- measurement and area, geometry, fractions, graphs, word problems).
-- Run in the Supabase SQL Editor AFTER scripts/seed_math_ideas.sql, after the
-- release that ships the new lessons and the strand widgets. Safe to re-run.
-- Re-running seed_math_ideas.sql resets lesson_count to 17; run this one again
-- after it.
BEGIN;

-- 1. Course: make sure it exists and counts every lesson (never lowers it).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('math-ideas', 'Math Ideas', 'See and move what adding, subtracting, multiplying and dividing mean: ten frames, number lines, blocks, arrays and fair shares.', 'English', 'English', 52, 'kids', 9)
ON CONFLICT (slug) DO UPDATE
  SET lesson_count = GREATEST(public.courses.lesson_count, EXCLUDED.lesson_count);

-- 2. Lessons. Content JSON ships with the app at /content/math-ideas/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (18, 'Hundreds, Tens and Ones', '/content/math-ideas/lesson_18.json'),
  (19, 'Expanded Form and Word Form', '/content/math-ideas/lesson_19.json'),
  (20, 'Comparing Numbers', '/content/math-ideas/lesson_20.json'),
  (21, 'Ordering Numbers and the Open Number Line', '/content/math-ideas/lesson_21.json'),
  (22, '10 More, 10 Less, 100 More, 100 Less', '/content/math-ideas/lesson_22.json'),
  (23, 'Numbers Past 1,000', '/content/math-ideas/lesson_23.json'),
  (24, 'Even and Odd', '/content/math-ideas/lesson_24.json'),
  (25, 'Hours and Half Hours', '/content/math-ideas/lesson_25.json'),
  (26, 'Quarter Past and Quarter To', '/content/math-ideas/lesson_26.json'),
  (27, 'Five-Minute Steps', '/content/math-ideas/lesson_27.json'),
  (28, 'Time to the Minute', '/content/math-ideas/lesson_28.json'),
  (29, 'A.M. and P.M.', '/content/math-ideas/lesson_29.json'),
  (30, 'The Coins', '/content/math-ideas/lesson_30.json'),
  (31, 'Counting Mixed Coins', '/content/math-ideas/lesson_31.json'),
  (32, 'Making an Amount Different Ways', '/content/math-ideas/lesson_32.json'),
  (33, 'Cents, Dollars and the Decimal Point', '/content/math-ideas/lesson_33.json'),
  (34, 'One Dollar', '/content/math-ideas/lesson_34.json'),
  (35, 'Inches and Feet', '/content/math-ideas/lesson_35.json'),
  (36, 'Centimeters and Meters', '/content/math-ideas/lesson_36.json'),
  (37, 'Estimating Length', '/content/math-ideas/lesson_37.json'),
  (38, 'Bigger Units, Fewer Units', '/content/math-ideas/lesson_38.json'),
  (39, 'Area with Square Tiles', '/content/math-ideas/lesson_39.json'),
  (40, 'Sides and Vertices', '/content/math-ideas/lesson_40.json'),
  (41, 'Naming Polygons', '/content/math-ideas/lesson_41.json'),
  (42, 'Solid Shapes', '/content/math-ideas/lesson_42.json'),
  (43, 'Putting Shapes Together and Taking Them Apart', '/content/math-ideas/lesson_43.json'),
  (44, 'Equal Parts', '/content/math-ideas/lesson_44.json'),
  (45, 'Halves, Fourths and Eighths', '/content/math-ideas/lesson_45.json'),
  (46, 'More Parts, Smaller Parts', '/content/math-ideas/lesson_46.json'),
  (47, 'Counting Past One Whole', '/content/math-ideas/lesson_47.json'),
  (48, 'Reading a Pictograph', '/content/math-ideas/lesson_48.json'),
  (49, 'Reading a Bar Graph', '/content/math-ideas/lesson_49.json'),
  (50, 'Making a Graph', '/content/math-ideas/lesson_50.json'),
  (51, 'Word Problems: Draw It', '/content/math-ideas/lesson_51.json'),
  (52, 'Two-Step Problems', '/content/math-ideas/lesson_52.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-ideas'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Every child on a daily plan already has the course from seed_math_ideas.sql; this keeps
-- it true for children added since.
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'math-ideas'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.lesson_count, count(l.id) AS lessons
FROM public.courses c LEFT JOIN public.lessons l ON l.course_id = c.id
WHERE c.slug = 'math-ideas' GROUP BY c.lesson_count;
