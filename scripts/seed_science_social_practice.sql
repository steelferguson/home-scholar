-- Science and social studies practice (second grade): quiz_game rounds that
-- practise every sci.* and soc.* skill after its concept lesson in science-2
-- and social-2. Per unit: practice rounds (two skills each, five or more
-- questions per skill), one mixed review and one words round. Question types:
-- pick-one, true-or-not, put-in-order, match-up (src/lib/practice.js) plus the
-- grammar types sort-words and choose-word. Round N only practises skills
-- taught by concept lessons 1 to N, so the two courses can move at the same
-- pace (tests/practice-content.test.js).
-- Run in the Supabase SQL Editor AFTER scripts/setup_lesson_types.sql (it
-- defines is_planned_child()), scripts/seed_science.sql and
-- scripts/seed_social.sql, and after the release that ships
-- /content/science-practice and /content/social-practice. Safe to re-run.
BEGIN;

-- 1. Courses (kids audience: hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES
  ('science-practice', 'Science Practice', 'Quick rounds that practise each science lesson: pick the picture, true or not, sort it, put it in order. Each unit ends with a review and a science words round.', 'English', 'English', 31, 'kids', 10),
  ('social-practice', 'Social Studies Practice', 'Quick rounds that practise each social studies lesson: maps, citizens, long ago, money and work. Each unit ends with a review and a social studies words round.', 'English', 'English', 33, 'kids', 11)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Rounds. Content JSON ships with the app at /content/science-practice/
--    and /content/social-practice/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'quiz_game', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Property Detective', '/content/science-practice/lesson_01.json'),
  (2, 'Solid, Liquid or Gas?', '/content/science-practice/lesson_02.json'),
  (3, 'Melt and Freeze', '/content/science-practice/lesson_03.json'),
  (4, 'Change the Shape', '/content/science-practice/lesson_04.json'),
  (5, 'Build It Better', '/content/science-practice/lesson_05.json'),
  (6, 'Pick the Material', '/content/science-practice/lesson_06.json'),
  (7, 'Matter Review', '/content/science-practice/lesson_07.json'),
  (8, 'Matter Words', '/content/science-practice/lesson_08.json'),
  (9, 'Push or Pull?', '/content/science-practice/lesson_09.json'),
  (10, 'Ramps and Rubbing', '/content/science-practice/lesson_10.json'),
  (11, 'Good Vibrations', '/content/science-practice/lesson_11.json'),
  (12, 'High, Low, Loud, Soft', '/content/science-practice/lesson_12.json'),
  (13, 'Sound Lab', '/content/science-practice/lesson_13.json'),
  (14, 'Force and Sound Review', '/content/science-practice/lesson_14.json'),
  (15, 'Force and Sound Words', '/content/science-practice/lesson_15.json'),
  (16, 'Sun, Moon and Stars', '/content/science-practice/lesson_16.json'),
  (17, 'Rock Hounds', '/content/science-practice/lesson_17.json'),
  (18, 'Water Moves the Land', '/content/science-practice/lesson_18.json'),
  (19, 'Weather and Rocks', '/content/science-practice/lesson_19.json'),
  (20, 'Earth Gifts', '/content/science-practice/lesson_20.json'),
  (21, 'Weather Wise', '/content/science-practice/lesson_21.json'),
  (22, 'Earth and Space Review', '/content/science-practice/lesson_22.json'),
  (23, 'Earth and Space Words', '/content/science-practice/lesson_23.json'),
  (24, 'Alive and Growing', '/content/science-practice/lesson_24.json'),
  (25, 'Who Eats What?', '/content/science-practice/lesson_25.json'),
  (26, 'Plant Parts at Work', '/content/science-practice/lesson_26.json'),
  (27, 'Animal Superpowers', '/content/science-practice/lesson_27.json'),
  (28, 'Life Cycle Loop', '/content/science-practice/lesson_28.json'),
  (29, 'Grow and Survive', '/content/science-practice/lesson_29.json'),
  (30, 'Living Things Review', '/content/science-practice/lesson_30.json'),
  (31, 'Living Things Words', '/content/science-practice/lesson_31.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'science-practice'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'quiz_game', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Map Parts Hunt', '/content/social-practice/lesson_01.json'),
  (2, 'Which Way?', '/content/social-practice/lesson_02.json'),
  (3, 'Around the World', '/content/social-practice/lesson_03.json'),
  (4, 'Land and Water', '/content/social-practice/lesson_04.json'),
  (5, 'My Place in the World', '/content/social-practice/lesson_05.json'),
  (6, 'Texas on the Map', '/content/social-practice/lesson_06.json'),
  (7, 'Maps and Places Review', '/content/social-practice/lesson_07.json'),
  (8, 'Map Words', '/content/social-practice/lesson_08.json'),
  (9, 'Good Citizens, Fair Rules', '/content/social-practice/lesson_09.json'),
  (10, 'Who Helps Our Town?', '/content/social-practice/lesson_10.json'),
  (11, 'Leaders and Good Choices', '/content/social-practice/lesson_11.json'),
  (12, 'Votes and Laws', '/content/social-practice/lesson_12.json'),
  (13, 'Symbols of Our Land', '/content/social-practice/lesson_13.json'),
  (14, 'Pledges and Helpers', '/content/social-practice/lesson_14.json'),
  (15, 'Leaders and Symbols', '/content/social-practice/lesson_15.json'),
  (16, 'Promises and Votes', '/content/social-practice/lesson_16.json'),
  (17, 'Citizens Review', '/content/social-practice/lesson_17.json'),
  (18, 'Citizen Words', '/content/social-practice/lesson_18.json'),
  (19, 'Then and Next', '/content/social-practice/lesson_19.json'),
  (20, 'Long Ago and Today', '/content/social-practice/lesson_20.json'),
  (21, 'Heroes on a Timeline', '/content/social-practice/lesson_21.json'),
  (22, 'Holidays Then and Now', '/content/social-practice/lesson_22.json'),
  (23, 'Heroes and Holidays', '/content/social-practice/lesson_23.json'),
  (24, 'Long Ago Review', '/content/social-practice/lesson_24.json'),
  (25, 'Long Ago Words', '/content/social-practice/lesson_25.json'),
  (26, 'Needs, Wants, Goods', '/content/social-practice/lesson_26.json'),
  (27, 'Makers and Buyers', '/content/social-practice/lesson_27.json'),
  (28, 'Jobs and Services', '/content/social-practice/lesson_28.json'),
  (29, 'Choices and Chains', '/content/social-practice/lesson_29.json'),
  (30, 'Earn and Save', '/content/social-practice/lesson_30.json'),
  (31, 'Spend or Save?', '/content/social-practice/lesson_31.json'),
  (32, 'Money and Work Review', '/content/social-practice/lesson_32.json'),
  (33, 'Money Words', '/content/social-practice/lesson_33.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'social-practice'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) both courses (same
--    shape as seed_science.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('science-practice', 'social-practice')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.slug, count(l.id) AS rounds
FROM public.courses c LEFT JOIN public.lessons l ON l.course_id = c.id
WHERE c.slug IN ('science-practice', 'social-practice') GROUP BY c.slug ORDER BY c.slug;
