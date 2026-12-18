-- Grammar and Writing, part 2, and Grammar Ideas.
--   grammar-2 rounds 19 to 36: a second pass over every grammar skill at
--     rising difficulty (level 2, then level 3), with "fix the sentence"
--     editing rounds and an Editor's Challenge (lesson 36).
--   writing-2 prompts 37 to 42: sentence building (write.sentences) and
--     making a piece better (write.revise).
--   grammar-ideas 1 to 17: short kid concept lessons, one per grammar skill;
--     the path lists them under Learn.
-- Run in the Supabase SQL Editor AFTER scripts/seed_grammar_writing.sql (and
-- what it needs: setup_lesson_types.sql, setup_review.sql), after the release
-- that ships the new content. Safe to re-run. Re-running
-- seed_grammar_writing.sql does not lower the lesson counts set here.
BEGIN;

-- 1. Courses: grammar-2 and writing-2 grow (never lowered); grammar-ideas is new.
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES
  ('grammar-2', 'Grammar', 'Short rounds about sentences, capitals, end marks, nouns, verbs and more. Fix it, sort it, pick the word.', 'English', 'English', 36, 'kids', 6),
  ('writing-2', 'Writing', 'Two writing prompts a week: stories, facts, letters, poems. Plan it, write it on paper or type it, then check it.', 'English', 'English', 42, 'kids', 7),
  ('grammar-ideas', 'Grammar Ideas', 'Short picture lessons that show what each grammar idea means: sentences, nouns, verbs, capitals, commas and more.', 'English', 'English', 17, 'kids', 6)
ON CONFLICT (slug) DO UPDATE
  SET lesson_count = GREATEST(public.courses.lesson_count, EXCLUDED.lesson_count);

-- 2. Grammar rounds 19 to 36. Content JSON ships with the app at /content/grammar-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'quiz_game', v.url
FROM public.courses c
JOIN (VALUES
  (19, 'Sentences and End Marks, Level 2', '/content/grammar-2/lesson_19.json'),
  (20, 'Nouns: One, Many and Names', '/content/grammar-2/lesson_20.json'),
  (21, 'Capital Letters, Level 2', '/content/grammar-2/lesson_21.json'),
  (22, 'Verbs and Tense, Level 2', '/content/grammar-2/lesson_22.json'),
  (23, 'Verbs That Match, Level 2', '/content/grammar-2/lesson_23.json'),
  (24, 'Apostrophes and End Marks', '/content/grammar-2/lesson_24.json'),
  (25, 'Describing Words, Level 2', '/content/grammar-2/lesson_25.json'),
  (26, 'Commas, Level 2', '/content/grammar-2/lesson_26.json'),
  (27, 'Pronouns and Where Words', '/content/grammar-2/lesson_27.json'),
  (28, 'Joining Words, Level 2', '/content/grammar-2/lesson_28.json'),
  (29, 'Sentence Detective, Level 3', '/content/grammar-2/lesson_29.json'),
  (30, 'Nouns, Level 3', '/content/grammar-2/lesson_30.json'),
  (31, 'Tricky Past Tense, Level 3', '/content/grammar-2/lesson_31.json'),
  (32, 'Contractions and Capitals, Level 3', '/content/grammar-2/lesson_32.json'),
  (33, 'Describing Words, Level 3', '/content/grammar-2/lesson_33.json'),
  (34, 'Commas and Letters, Level 3', '/content/grammar-2/lesson_34.json'),
  (35, 'Little Words, Level 3', '/content/grammar-2/lesson_35.json'),
  (36, 'Editor''s Challenge', '/content/grammar-2/lesson_36.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'grammar-2'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 3. Writing prompts 37 to 42. Content JSON ships with the app at /content/writing-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'writing_prompt', v.url
FROM public.courses c
JOIN (VALUES
  (37, 'Build a Sentence', '/content/writing-2/lesson_37.json'),
  (38, 'Make It Bigger', '/content/writing-2/lesson_38.json'),
  (39, 'Join Two Sentences', '/content/writing-2/lesson_39.json'),
  (40, 'Fix Up a Draft', '/content/writing-2/lesson_40.json'),
  (41, 'Make My Story Better', '/content/writing-2/lesson_41.json'),
  (42, 'Add Juicy Details', '/content/writing-2/lesson_42.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'writing-2'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 4. Grammar Ideas: kid visual lessons. Content JSON ships with the app at /content/grammar-ideas/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'What Makes a Sentence?', '/content/grammar-ideas/lesson_01.json'),
  (2, 'End Marks', '/content/grammar-ideas/lesson_02.json'),
  (3, 'Nouns Name Things', '/content/grammar-ideas/lesson_03.json'),
  (4, 'Special Names', '/content/grammar-ideas/lesson_04.json'),
  (5, 'One and More Than One', '/content/grammar-ideas/lesson_05.json'),
  (6, 'Capital Letters', '/content/grammar-ideas/lesson_06.json'),
  (7, 'Verbs Are Action Words', '/content/grammar-ideas/lesson_07.json'),
  (8, 'Past, Present, Future', '/content/grammar-ideas/lesson_08.json'),
  (9, 'Words That Match', '/content/grammar-ideas/lesson_09.json'),
  (10, 'Contractions', '/content/grammar-ideas/lesson_10.json'),
  (11, 'Adjectives Describe', '/content/grammar-ideas/lesson_11.json'),
  (12, 'Adverbs Tell How, When and Where', '/content/grammar-ideas/lesson_12.json'),
  (13, 'Commas in a List', '/content/grammar-ideas/lesson_13.json'),
  (14, 'Commas in Dates and Letters', '/content/grammar-ideas/lesson_14.json'),
  (15, 'Pronouns', '/content/grammar-ideas/lesson_15.json'),
  (16, 'Where Words', '/content/grammar-ideas/lesson_16.json'),
  (17, 'Joining Words', '/content/grammar-ideas/lesson_17.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'grammar-ideas'
ON CONFLICT (course_id, lesson_number) DO UPDATE
  SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;

-- 5. Every child on a daily plan (not free choice) gets all three courses
-- (grammar-2 and writing-2 already, from seed_grammar_writing.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('grammar-2', 'writing-2', 'grammar-ideas')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check.
SELECT c.slug, c.lesson_count, count(l.id) AS lessons
FROM public.courses c LEFT JOIN public.lessons l ON l.course_id = c.id
WHERE c.slug IN ('grammar-2', 'writing-2', 'grammar-ideas') GROUP BY c.slug, c.lesson_count ORDER BY c.slug;
