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
--   writing-2 37 to 42      by the content's week: sentence building at the
--                            start of weeks 1 to 3, revising after weeks 6, 9, 12.
--   grammar-ideas 1 to 17   just before the first grammar-2 round that uses the
--                            skill. The default plan pairs grammar-2 with
--                            grammar-ideas, so these are on grammar-2's
--                            lesson_number scale.
-- A value of 12.5 means after lesson 12, before lesson 13.
--
-- Run in the Supabase SQL Editor AFTER scripts/daily_plan_v2.sql (it adds the
-- column; this file adds it too, so the order between them does not matter)
-- and AFTER the seeds of the courses it orders: seed_math_practice_2.sql and
-- seed_grammar_writing_2.sql. Safe to re-run; re-run it after re-running any
-- of those seeds. It owns plan_order for the three courses: lessons of those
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
  ('writing-2', 38, 2.5),
  ('writing-2', 39, 4.5),
  ('writing-2', 40, 12.5),
  ('writing-2', 41, 18.5),
  ('writing-2', 42, 24.5),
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
  ('grammar-ideas', 17, 12.1)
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
WHERE c.slug IN ('math-practice', 'writing-2', 'grammar-ideas')
GROUP BY c.slug ORDER BY c.slug;
