-- Second grade math facts: five more Math Facts sets (facts to 20, missing
-- numbers and facts within ten), a Math Strategies course and a Times Tables course. All are
-- math_practice lessons; the content JSONs ship with the app under /content/.
-- Run in the Supabase SQL Editor after seed_math_facts.sql. Safe to re-run.
-- Lessons 1 to 3 of math-facts are not touched (the daily plan uses them).
-- Every set keeps its per-fact stats in the existing math-facts deck, so a
-- fact like 8+5 has one record whichever course asked it. Times and division
-- facts use their own keys (3x4, 12/4), so no new deck is needed.

-- 1. Courses (kids audience).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES
  ('math-strategies', 'Math Strategies', 'Fact tricks: plus 0 and 1, doubles, near doubles, make ten, plus 9, plus 10 and fact families. A miss shows the trick.', 'English', 'English', 7, 'kids', 6),
  ('times-tables', 'Times Tables', 'Multiplication and division facts, one table at a time. Type the answer on the keypad.', 'English', 'English', 14, 'kids', 7)
ON CONFLICT (slug) DO NOTHING;
UPDATE public.courses SET lesson_count = 8 WHERE slug = 'math-facts' AND lesson_count < 8;

-- 2. Lessons.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'math_practice', v.url
FROM public.courses c
JOIN (VALUES
  (4, 'Adding to 20', '/content/math-facts/lesson_04.json'),
  (5, 'Subtracting from 20', '/content/math-facts/lesson_05.json'),
  (6, 'Missing Numbers', '/content/math-facts/lesson_06.json'),
  (7, 'Easy Addition', '/content/math-facts/lesson_07.json'),
  (8, 'Easy Subtraction', '/content/math-facts/lesson_08.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-facts'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'math_practice', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Plus 0 and Plus 1', '/content/math-strategies/lesson_01.json'),
  (2, 'Doubles', '/content/math-strategies/lesson_02.json'),
  (3, 'Near Doubles', '/content/math-strategies/lesson_03.json'),
  (4, 'Make Ten', '/content/math-strategies/lesson_04.json'),
  (5, 'Plus 9', '/content/math-strategies/lesson_05.json'),
  (6, 'Plus 10', '/content/math-strategies/lesson_06.json'),
  (7, 'Fact Families', '/content/math-strategies/lesson_07.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'math-strategies'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'math_practice', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Times 2', '/content/times-tables/lesson_01.json'),
  (2, 'Times 5', '/content/times-tables/lesson_02.json'),
  (3, 'Times 10', '/content/times-tables/lesson_03.json'),
  (4, 'Mixed 2, 5 and 10', '/content/times-tables/lesson_04.json'),
  (5, 'Times 3', '/content/times-tables/lesson_05.json'),
  (6, 'Times 4', '/content/times-tables/lesson_06.json'),
  (7, 'Times 6', '/content/times-tables/lesson_07.json'),
  (8, 'Times 7', '/content/times-tables/lesson_08.json'),
  (9, 'Times 8', '/content/times-tables/lesson_09.json'),
  (10, 'Times 9', '/content/times-tables/lesson_10.json'),
  (11, 'All Times Tables', '/content/times-tables/lesson_11.json'),
  (12, 'Divide by 2, 5 and 10', '/content/times-tables/lesson_12.json'),
  (13, 'All Division', '/content/times-tables/lesson_13.json'),
  (14, 'Multiply and Divide', '/content/times-tables/lesson_14.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'times-tables'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Give every child on a daily plan (not free choice) the two new courses (same shape as seed_math_facts.sql).
--    A parent can untick them on the parent page.
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('math-strategies', 'times-tables')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT c.slug, l.lesson_number, l.title, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug IN ('math-facts', 'math-strategies', 'times-tables')
ORDER BY c.sort_order, l.lesson_number;
