-- Enrichment courses for second grade (SECOND_GRADE_PLAN.md 7.8):
--   mind-quest   Mind Quest: reasoning puzzles from the lib/cog engine (cog_practice)
--   typing-1     Typing: home row to sentences on a real keyboard (typing_practice)
--   money-smart  Money Smart: kid visual lessons tied to the app wallet (visual, theme kid)
-- Run in the Supabase SQL Editor after scripts/setup_lesson_types.sql (it
-- allows cog_practice and typing_practice) and, for stored Mind Quest levels,
-- scripts/setup_cog.sql. Safe to re-run.
BEGIN;

-- 1. Mind Quest
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('mind-quest', 'Mind Quest', 'Thinking puzzles: number patterns, word pairs, picture puzzles, shape families and paper folding.', 'English', 'English', 12, 'kids', 20)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, v.lesson_type, v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Number Patterns', 'cog_practice', '/content/mind-quest/lesson_01.json'),
  (2, 'Word Pairs', 'cog_practice', '/content/mind-quest/lesson_02.json'),
  (3, 'Picture Puzzles', 'cog_practice', '/content/mind-quest/lesson_03.json'),
  (4, 'Word Families', 'cog_practice', '/content/mind-quest/lesson_04.json'),
  (5, 'Finish the Sentence', 'cog_practice', '/content/mind-quest/lesson_05.json'),
  (6, 'Number Pairs', 'cog_practice', '/content/mind-quest/lesson_06.json'),
  (7, 'Number Puzzles', 'cog_practice', '/content/mind-quest/lesson_07.json'),
  (8, 'Shape Families', 'cog_practice', '/content/mind-quest/lesson_08.json'),
  (9, 'Paper Folding', 'cog_practice', '/content/mind-quest/lesson_09.json'),
  (10, 'Mixed Numbers', 'cog_practice', '/content/mind-quest/lesson_10.json'),
  (11, 'Mixed Words', 'cog_practice', '/content/mind-quest/lesson_11.json'),
  (12, 'Mixed Shapes', 'cog_practice', '/content/mind-quest/lesson_12.json')
) AS v(n, title, lesson_type, url) ON TRUE
WHERE c.slug = 'mind-quest'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 2. Typing
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('typing-1', 'Typing', 'Learn to type on a real keyboard: home row, top row, bottom row, words, then sentences.', 'English', 'English', 16, 'kids', 21)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, v.lesson_type, v.url
FROM public.courses c
JOIN (VALUES
  (1, 'F and J', 'typing_practice', '/content/typing-1/lesson_01.json'),
  (2, 'D and K', 'typing_practice', '/content/typing-1/lesson_02.json'),
  (3, 'S and L', 'typing_practice', '/content/typing-1/lesson_03.json'),
  (4, 'A and ;', 'typing_practice', '/content/typing-1/lesson_04.json'),
  (5, 'Home Row Together', 'typing_practice', '/content/typing-1/lesson_05.json'),
  (6, 'G and H', 'typing_practice', '/content/typing-1/lesson_06.json'),
  (7, 'E and I', 'typing_practice', '/content/typing-1/lesson_07.json'),
  (8, 'R and U', 'typing_practice', '/content/typing-1/lesson_08.json'),
  (9, 'T and Y', 'typing_practice', '/content/typing-1/lesson_09.json'),
  (10, 'W, O, Q and P', 'typing_practice', '/content/typing-1/lesson_10.json'),
  (11, 'V, B, N and M', 'typing_practice', '/content/typing-1/lesson_11.json'),
  (12, 'C, X, Z, Comma, Period', 'typing_practice', '/content/typing-1/lesson_12.json'),
  (13, 'Short Words', 'typing_practice', '/content/typing-1/lesson_13.json'),
  (14, 'More Words', 'typing_practice', '/content/typing-1/lesson_14.json'),
  (15, 'Capital Letters', 'typing_practice', '/content/typing-1/lesson_15.json'),
  (16, 'Sentences', 'typing_practice', '/content/typing-1/lesson_16.json')
) AS v(n, title, lesson_type, url) ON TRUE
WHERE c.slug = 'typing-1'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Money Smart
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('money-smart', 'Money Smart', 'Earning, saving, spending, deposits and withdrawals, borrowing, and producers and consumers, with your own wallet.', 'English', 'English', 6, 'kids', 22)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, v.lesson_type, v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Earning Money by Working', 'visual', '/content/money-smart/lesson_01.json'),
  (2, 'Saving for a Goal', 'visual', '/content/money-smart/lesson_02.json'),
  (3, 'Spending and Choices', 'visual', '/content/money-smart/lesson_03.json'),
  (4, 'Deposit and Withdrawal', 'visual', '/content/money-smart/lesson_04.json'),
  (5, 'Borrowing and Lending', 'visual', '/content/money-smart/lesson_05.json'),
  (6, 'Producers and Consumers', 'visual', '/content/money-smart/lesson_06.json')
) AS v(n, title, lesson_type, url) ON TRUE
WHERE c.slug = 'money-smart'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 4. Give every child on a daily plan (not free choice) the three courses (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('mind-quest', 'typing-1', 'money-smart')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.slug, l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug IN ('mind-quest', 'typing-1', 'money-smart') ORDER BY c.slug, l.lesson_number;
