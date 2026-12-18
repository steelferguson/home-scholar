-- Plan order: where the daily plan serves a lesson inside its course, for
-- lessons appended after a course's original numbering (lessons.plan_order;
-- plan_next_lesson() and rotations order unfinished lessons by
-- coalesce(plan_order, lesson_number)). The Course page and the path stay in
-- lesson_number order. Values (src/lib/planOrder.js is the same table, with
-- the reason for each; tests/plan-order.test.js checks they agree):
--   math-practice 51 to 77  gap skills next to the practice of their strand,
--                            at the week SECOND_GRADE_PLAN.md section 5 teaches
--                            them; each block review right after the last
--                            practice of a skill it reviews (its block's end).
--                            78 to 85 (strand spirals) stay at the end.
--   writing-2 37 to 42      one writing day a week in the default plan:
--                            sentence building on writing days 1, 3, 5;
--                            revising on writing days 7, 12, 17.
--   grammar-ideas 1 to 17   just before the first grammar-2 round that uses the
--                            skill. The default plan pairs grammar-2 with
--                            grammar-ideas, so these are on grammar-2's
--                            lesson_number scale.
--   science-practice 1 to 31,
--   social-practice 1 to 33  round N right after concept lesson 2N (2N + 0.5):
--                            two concept lessons, then a round, so the 20
--                            concept lessons fit the semester. Paired with
--                            science-2 and social-2, same scale.
-- A value of 12.5 means after lesson 12, before lesson 13.
--
-- Run in the Supabase SQL Editor AFTER scripts/daily_plan_v2.sql (it adds the
-- column; this file adds it too, so the order between them does not matter)
-- and AFTER the seeds of the courses it orders: seed_math_practice_2.sql,
-- seed_grammar_writing_2.sql and seed_science_social_practice.sql. Safe to re-run; re-run it after re-running any
-- of those seeds. It owns plan_order for the five courses: lessons of those
-- courses not in the table are set back to NULL (lesson_number order).
BEGIN;

ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS plan_order numeric;

CREATE TEMP TABLE plan_order_values (course text, lesson_number integer, plan_order numeric) ON COMMIT DROP;
INSERT INTO plan_order_values VALUES
  ('math-practice', 51, 22.1),
  ('math-practice', 52, 45.1),
  ('math-practice', 53, 45.2),
  ('math-practice', 54, 48.1),
  ('math-practice', 55, 48.2),
  ('math-practice', 56, 48.3),
  ('math-practice', 57, 33.1),
  ('math-practice', 58, 33.2),
  ('math-practice', 59, 33.3),
  ('math-practice', 60, 33.4),
  ('math-practice', 61, 33.5),
  ('math-practice', 62, 33.6),
  ('math-practice', 63, 37.1),
  ('math-practice', 64, 37.2),
  ('math-practice', 65, 37.3),
  ('math-practice', 66, 37.4),
  ('math-practice', 67, 37.5),
  ('math-practice', 68, 37.6),
  ('math-practice', 69, 35.1),
  ('math-practice', 70, 35.2),
  ('math-practice', 71, 35.3),
  ('math-practice', 72, 45.3),
  ('math-practice', 73, 45.4),
  ('math-practice', 74, 45.5),
  ('math-practice', 75, 26.5),
  ('math-practice', 76, 46.5),
  ('math-practice', 77, 48.9),
  ('writing-2', 37, 0.5),
  ('writing-2', 38, 1.5),
  ('writing-2', 39, 2.5),
  ('writing-2', 40, 3.5),
  ('writing-2', 41, 7.5),
  ('writing-2', 42, 11.5),
  ('grammar-ideas', 1, 0.1),
  ('grammar-ideas', 2, 0.2),
  ('grammar-ideas', 3, 1.1),
  ('grammar-ideas', 4, 2.1),
  ('grammar-ideas', 5, 15.1),
  ('grammar-ideas', 6, 0.3),
  ('grammar-ideas', 7, 3.1),
  ('grammar-ideas', 8, 3.2),
  ('grammar-ideas', 9, 5.1),
  ('grammar-ideas', 10, 7.1),
  ('grammar-ideas', 11, 8.1),
  ('grammar-ideas', 12, 9.1),
  ('grammar-ideas', 13, 13.1),
  ('grammar-ideas', 14, 14.1),
  ('grammar-ideas', 15, 10.1),
  ('grammar-ideas', 16, 11.1),
  ('grammar-ideas', 17, 12.1),
  ('science-practice', 1, 2.5),
  ('science-practice', 2, 4.5),
  ('science-practice', 3, 6.5),
  ('science-practice', 4, 8.5),
  ('science-practice', 5, 10.5),
  ('science-practice', 6, 12.5),
  ('science-practice', 7, 14.5),
  ('science-practice', 8, 16.5),
  ('science-practice', 9, 18.5),
  ('science-practice', 10, 20.5),
  ('science-practice', 11, 22.5),
  ('science-practice', 12, 24.5),
  ('science-practice', 13, 26.5),
  ('science-practice', 14, 28.5),
  ('science-practice', 15, 30.5),
  ('science-practice', 16, 32.5),
  ('science-practice', 17, 34.5),
  ('science-practice', 18, 36.5),
  ('science-practice', 19, 38.5),
  ('science-practice', 20, 40.5),
  ('science-practice', 21, 42.5),
  ('science-practice', 22, 44.5),
  ('science-practice', 23, 46.5),
  ('science-practice', 24, 48.5),
  ('science-practice', 25, 50.5),
  ('science-practice', 26, 52.5),
  ('science-practice', 27, 54.5),
  ('science-practice', 28, 56.5),
  ('science-practice', 29, 58.5),
  ('science-practice', 30, 60.5),
  ('science-practice', 31, 62.5),
  ('social-practice', 1, 2.5),
  ('social-practice', 2, 4.5),
  ('social-practice', 3, 6.5),
  ('social-practice', 4, 8.5),
  ('social-practice', 5, 10.5),
  ('social-practice', 6, 12.5),
  ('social-practice', 7, 14.5),
  ('social-practice', 8, 16.5),
  ('social-practice', 9, 18.5),
  ('social-practice', 10, 20.5),
  ('social-practice', 11, 22.5),
  ('social-practice', 12, 24.5),
  ('social-practice', 13, 26.5),
  ('social-practice', 14, 28.5),
  ('social-practice', 15, 30.5),
  ('social-practice', 16, 32.5),
  ('social-practice', 17, 34.5),
  ('social-practice', 18, 36.5),
  ('social-practice', 19, 38.5),
  ('social-practice', 20, 40.5),
  ('social-practice', 21, 42.5),
  ('social-practice', 22, 44.5),
  ('social-practice', 23, 46.5),
  ('social-practice', 24, 48.5),
  ('social-practice', 25, 50.5),
  ('social-practice', 26, 52.5),
  ('social-practice', 27, 54.5),
  ('social-practice', 28, 56.5),
  ('social-practice', 29, 58.5),
  ('social-practice', 30, 60.5),
  ('social-practice', 31, 62.5),
  ('social-practice', 32, 64.5),
  ('social-practice', 33, 66.5)
;

UPDATE public.lessons l SET plan_order = v.plan_order
FROM public.courses c, plan_order_values v
WHERE c.id = l.course_id AND c.slug = v.course AND l.lesson_number = v.lesson_number
  AND l.plan_order IS DISTINCT FROM v.plan_order;

UPDATE public.lessons l SET plan_order = NULL
FROM public.courses c
WHERE c.id = l.course_id AND c.slug IN (SELECT DISTINCT v.course FROM plan_order_values v)
  AND l.plan_order IS NOT NULL
  AND NOT EXISTS (SELECT FROM plan_order_values v WHERE v.course = c.slug AND v.lesson_number = l.lesson_number);

COMMIT;

-- Check: the order the plan serves, per course.
SELECT c.slug, string_agg(l.lesson_number::text, ' ' ORDER BY coalesce(l.plan_order, l.lesson_number), l.lesson_number) AS plan_sequence
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug IN ('math-practice', 'writing-2', 'grammar-ideas', 'science-practice', 'social-practice')
GROUP BY c.slug ORDER BY c.slug;
