-- Reading Detective (reading-skills): 13 short kid-theme visual lessons that
-- TEACH the comprehension moves the reading-2 passages practice: the text
-- says versus I think, proof sentences, question words, right there versus
-- think and search, main idea, order words, feelings from clues, figuring it
-- out versus making it up, setting, predicting, who is telling, word clues
-- and text features. Built for a reader who sometimes imagines facts instead
-- of finding them. No read-aloud: no step carries "say".
-- Lessons are lesson_type 'visual'; the content's "theme": "kid" switches the
-- player to the full-screen kid look, so no schema change is needed.
-- Run in the Supabase SQL Editor after setup_lesson_types.sql (it defines
-- is_planned_child) and after the release that ships /content/reading-skills.
-- Safe to re-run.
BEGIN;

-- 1. Course (kids audience: hidden from children until assigned). The slug
--    starts with "reading", so reports file it under Reading.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('reading-skills', 'Reading Detective', 'Short lessons on how good readers find proof: what the text says versus what I think, proof sentences, question words, clues for feelings and setting, predictions, who is telling, word clues and text features.', 'English', 'English', 13, 'kids', 5)
ON CONFLICT (slug) DO UPDATE
  SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count, audience = EXCLUDED.audience;

-- 2. Lessons. Content JSON ships with the app at /content/reading-skills/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'The Text Says, or I Think?', '/content/reading-skills/lesson_01.json'),
  (2, 'Find the Proof Sentence', '/content/reading-skills/lesson_02.json'),
  (3, 'Question Words', '/content/reading-skills/lesson_03.json'),
  (4, 'Right There or Think and Search', '/content/reading-skills/lesson_04.json'),
  (5, 'Main Idea and Details', '/content/reading-skills/lesson_05.json'),
  (6, 'First, Next, Then, Last', '/content/reading-skills/lesson_06.json'),
  (7, 'Feelings From Clues', '/content/reading-skills/lesson_07.json'),
  (8, 'Figure It Out, Don''t Make It Up', '/content/reading-skills/lesson_08.json'),
  (9, 'Where and When: Setting', '/content/reading-skills/lesson_09.json'),
  (10, 'Predict, Then Check', '/content/reading-skills/lesson_10.json'),
  (11, 'Who Is Telling?', '/content/reading-skills/lesson_11.json'),
  (12, 'Word Clues', '/content/reading-skills/lesson_12.json'),
  (13, 'Text Features', '/content/reading-skills/lesson_13.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'reading-skills'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Give every child on a daily plan (not free choice) the course (same shape as seed_science.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'reading-skills'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'reading-skills' ORDER BY l.lesson_number;
