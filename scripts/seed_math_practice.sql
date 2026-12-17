-- Math Practice course: generated practice sets beyond single facts
-- (lesson type skill_practice: place value, two-digit add and subtract, word
-- problems, time, money, measuring, graphs, fractions, shapes). Each lesson
-- names a skill and level; the problems come from src/lib/mathgen.
-- Run in the Supabase SQL Editor AFTER scripts/setup_lesson_types.sql (which
-- allows the skill_practice lesson type) and after the release that ships
-- /content/math-practice. Safe to re-run.

-- 1. Course row (kids audience so it is hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('math-practice', 'Math Practice', 'Short sets of second grade math: place value, adding and subtracting big numbers, story problems, time, money, measuring, graphs, fractions and shapes.', 'English', 'English', 50, 'kids', 6)
ON CONFLICT (slug) DO NOTHING;

-- 2. Practice sets. Content JSON ships with the app at /content/math-practice/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'skill_practice', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Tens and Ones Blocks', '/content/math-practice/lesson_01.json'),
  (2, 'Hundreds Blocks', '/content/math-practice/lesson_02.json'),
  (3, 'Greater or Less', '/content/math-practice/lesson_03.json'),
  (4, 'Number Line Jumps', '/content/math-practice/lesson_04.json'),
  (5, 'Add Without Trading', '/content/math-practice/lesson_05.json'),
  (6, 'Add Two Big Numbers', '/content/math-practice/lesson_06.json'),
  (7, 'Take Away Without Trading', '/content/math-practice/lesson_07.json'),
  (8, 'Subtract Two Big Numbers', '/content/math-practice/lesson_08.json'),
  (9, 'Even or Odd Pairs', '/content/math-practice/lesson_09.json'),
  (10, 'Skip Count by 2s and 10s', '/content/math-practice/lesson_10.json'),
  (11, 'Make a New Ten', '/content/math-practice/lesson_11.json'),
  (12, 'Add and Regroup', '/content/math-practice/lesson_12.json'),
  (13, 'Number Words', '/content/math-practice/lesson_13.json'),
  (14, 'Compare Big Numbers', '/content/math-practice/lesson_14.json'),
  (15, '10 More, 10 Less', '/content/math-practice/lesson_15.json'),
  (16, 'Trade a Ten', '/content/math-practice/lesson_16.json'),
  (17, 'Subtract and Regroup', '/content/math-practice/lesson_17.json'),
  (18, 'Find the Missing Number', '/content/math-practice/lesson_18.json'),
  (19, 'Story Problems', '/content/math-practice/lesson_19.json'),
  (20, 'Review: Add, Subtract, Compare', '/content/math-practice/lesson_20.json'),
  (21, 'Count Coins', '/content/math-practice/lesson_21.json'),
  (22, 'Coins with Quarters', '/content/math-practice/lesson_22.json'),
  (23, 'Hour and Half Hour', '/content/math-practice/lesson_23.json'),
  (24, 'Quarter Hours', '/content/math-practice/lesson_24.json'),
  (25, 'Put Numbers in Order', '/content/math-practice/lesson_25.json'),
  (26, 'Number Line by Ones', '/content/math-practice/lesson_26.json'),
  (27, 'More Story Problems', '/content/math-practice/lesson_27.json'),
  (28, 'Missing Numbers Any Place', '/content/math-practice/lesson_28.json'),
  (29, 'Skip Count by 5s', '/content/math-practice/lesson_29.json'),
  (30, 'Picture Graphs', '/content/math-practice/lesson_30.json'),
  (31, 'Bar Graphs', '/content/math-practice/lesson_31.json'),
  (32, 'Measure in Inches', '/content/math-practice/lesson_32.json'),
  (33, 'Measure in Centimeters', '/content/math-practice/lesson_33.json'),
  (34, 'Halves and Fourths', '/content/math-practice/lesson_34.json'),
  (35, 'Find the Fraction', '/content/math-practice/lesson_35.json'),
  (36, 'Count the Sides', '/content/math-practice/lesson_36.json'),
  (37, 'Sides and Vertices', '/content/math-practice/lesson_37.json'),
  (38, 'Equal Groups', '/content/math-practice/lesson_38.json'),
  (39, 'Sharing Equally', '/content/math-practice/lesson_39.json'),
  (40, 'Review: Money, Time, Graphs', '/content/math-practice/lesson_40.json'),
  (41, 'Add Past 100', '/content/math-practice/lesson_41.json'),
  (42, 'Subtract from Hundreds', '/content/math-practice/lesson_42.json'),
  (43, '100 More, 100 Less', '/content/math-practice/lesson_43.json'),
  (44, 'Time to 5 Minutes', '/content/math-practice/lesson_44.json'),
  (45, 'Count to a Dollar', '/content/math-practice/lesson_45.json'),
  (46, 'Two-Step Story Problems', '/content/math-practice/lesson_46.json'),
  (47, 'Solids and Shapes', '/content/math-practice/lesson_47.json'),
  (48, 'Fractions of a Whole', '/content/math-practice/lesson_48.json'),
  (49, 'Review: Big Mix', '/content/math-practice/lesson_49.json'),
  (50, 'Challenge: Big Numbers to 1,200', '/content/math-practice/lesson_50.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-practice'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'math-practice'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'math-practice' ORDER BY l.lesson_number;
