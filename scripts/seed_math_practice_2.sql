-- Math Practice, part 2: lessons 51 to 85. New generated practice for the
-- second grade skills that had none (cents and dollars notation, adding three
-- or four numbers, estimating length, area with squares, solid shapes,
-- building and cutting shapes, comparing fractions, and money smarts:
-- earning, saving, deposits, borrowing, producers), then one cumulative
-- review per six-week block and a spiral review per strand.
-- Run in the Supabase SQL Editor AFTER scripts/seed_math_practice.sql, after
-- the release that ships the new generators and /content/math-practice
-- lessons 51 to 85. Safe to re-run. Re-running seed_math_practice.sql does
-- not touch lesson_count (it never updates an existing course row).
BEGIN;

-- 1. Course: make sure it exists and counts every lesson (never lowers it).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('math-practice', 'Math Practice', 'Short sets of second grade math: place value, adding and subtracting big numbers, story problems, time, money, measuring, graphs, fractions and shapes.', 'English', 'English', 85, 'kids', 6)
ON CONFLICT (slug) DO UPDATE
  SET lesson_count = GREATEST(public.courses.lesson_count, EXCLUDED.lesson_count);

-- 2. Practice sets. Content JSON ships with the app at /content/math-practice/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'skill_practice', v.url
FROM public.courses c
JOIN (VALUES
  (51, 'Cents Sign', '/content/math-practice/lesson_51.json'),
  (52, 'Dollar Sign and Decimal Point', '/content/math-practice/lesson_52.json'),
  (53, 'Dollars to Cents', '/content/math-practice/lesson_53.json'),
  (54, 'Add Three Numbers', '/content/math-practice/lesson_54.json'),
  (55, 'Three Numbers with Regrouping', '/content/math-practice/lesson_55.json'),
  (56, 'Add Four Numbers', '/content/math-practice/lesson_56.json'),
  (57, 'Guess the Length', '/content/math-practice/lesson_57.json'),
  (58, 'About How Long?', '/content/math-practice/lesson_58.json'),
  (59, 'Pick the Right Unit', '/content/math-practice/lesson_59.json'),
  (60, 'Cover with Squares', '/content/math-practice/lesson_60.json'),
  (61, 'Bigger Rectangles', '/content/math-practice/lesson_61.json'),
  (62, 'Rows of Squares', '/content/math-practice/lesson_62.json'),
  (63, 'Roll or Slide', '/content/math-practice/lesson_63.json'),
  (64, 'Solids All Around', '/content/math-practice/lesson_64.json'),
  (65, 'Faces, Edges, Vertices', '/content/math-practice/lesson_65.json'),
  (66, 'Shapes Inside Shapes', '/content/math-practice/lesson_66.json'),
  (67, 'Put Shapes Together', '/content/math-practice/lesson_67.json'),
  (68, 'Cut Shapes Apart', '/content/math-practice/lesson_68.json'),
  (69, 'Bigger Parts, Smaller Parts', '/content/math-practice/lesson_69.json'),
  (70, 'Which Part Is Bigger?', '/content/math-practice/lesson_70.json'),
  (71, 'Equal Parts or Not', '/content/math-practice/lesson_71.json'),
  (72, 'Money Smart: Earn, Save, Bank', '/content/math-practice/lesson_72.json'),
  (73, 'Money Smart: Count the Dollars', '/content/math-practice/lesson_73.json'),
  (74, 'Money Smart: Plan Ahead', '/content/math-practice/lesson_74.json'),
  (75, 'Review: Weeks 1 to 6', '/content/math-practice/lesson_75.json'),
  (76, 'Review: Weeks 7 to 12', '/content/math-practice/lesson_76.json'),
  (77, 'Review: Weeks 13 to 18', '/content/math-practice/lesson_77.json'),
  (78, 'Spiral: Place Value', '/content/math-practice/lesson_78.json'),
  (79, 'Spiral: Add and Subtract', '/content/math-practice/lesson_79.json'),
  (80, 'Spiral: Story Problems', '/content/math-practice/lesson_80.json'),
  (81, 'Spiral: Groups and Patterns', '/content/math-practice/lesson_81.json'),
  (82, 'Spiral: Time and Money', '/content/math-practice/lesson_82.json'),
  (83, 'Spiral: Measuring', '/content/math-practice/lesson_83.json'),
  (84, 'Spiral: Shapes', '/content/math-practice/lesson_84.json'),
  (85, 'Spiral: Fractions and Graphs', '/content/math-practice/lesson_85.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-practice'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Every child on a daily plan already has the course from seed_math_practice.sql; this keeps
-- it true for children added since.
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'math-practice'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.lesson_count, count(l.id) AS lessons
FROM public.courses c LEFT JOIN public.lessons l ON l.course_id = c.id
WHERE c.slug = 'math-practice' GROUP BY c.lesson_count;
