-- Grammar and Writing courses for second grade (plan section 7.6).
-- Grammar: 18 quiz_game rounds (fix the sentence, sort the words, choose the
-- word, sentence or not, build the sentence). Writing: 36 writing_prompt
-- lessons, two a week for 18 weeks; finished pieces land in the parent review
-- queue (scripts/setup_review.sql).
-- Run in the Supabase SQL Editor AFTER scripts/setup_lesson_types.sql (which
-- allows writing_prompt), scripts/setup_review.sql, and after the release that
-- ships /content/grammar-2 and /content/writing-2. Safe to re-run.

-- 1. Course rows (kids audience so they are hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES
  ('grammar-2', 'Grammar', 'Short rounds about sentences, capitals, end marks, nouns, verbs and more. Fix it, sort it, pick the word.', 'English', 'English', 18, 'kids', 6),
  ('writing-2', 'Writing', 'Two writing prompts a week: stories, facts, letters, poems. Plan it, write it on paper or type it, then check it.', 'English', 'English', 36, 'kids', 7)
ON CONFLICT (slug) DO NOTHING;

-- 2. Grammar rounds. Content JSON ships with the app at /content/grammar-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'quiz_game', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Complete Sentences', '/content/grammar-2/lesson_01.json'),
  (2, 'Nouns and Capitals', '/content/grammar-2/lesson_02.json'),
  (3, 'Names, Days and Months', '/content/grammar-2/lesson_03.json'),
  (4, 'Verbs: Now and Before', '/content/grammar-2/lesson_04.json'),
  (5, 'Verbs: Past, Present, Future', '/content/grammar-2/lesson_05.json'),
  (6, 'Verbs That Match', '/content/grammar-2/lesson_06.json'),
  (7, 'End Marks', '/content/grammar-2/lesson_07.json'),
  (8, 'Apostrophes in Contractions', '/content/grammar-2/lesson_08.json'),
  (9, 'Adjectives', '/content/grammar-2/lesson_09.json'),
  (10, 'Adverbs', '/content/grammar-2/lesson_10.json'),
  (11, 'Pronouns', '/content/grammar-2/lesson_11.json'),
  (12, 'Prepositions', '/content/grammar-2/lesson_12.json'),
  (13, 'Conjunctions', '/content/grammar-2/lesson_13.json'),
  (14, 'Commas in a List', '/content/grammar-2/lesson_14.json'),
  (15, 'Commas in Dates and Letters', '/content/grammar-2/lesson_15.json'),
  (16, 'Plural Nouns', '/content/grammar-2/lesson_16.json'),
  (17, 'Grammar Review 1', '/content/grammar-2/lesson_17.json'),
  (18, 'Grammar Review 2', '/content/grammar-2/lesson_18.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'grammar-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Writing prompts. Content JSON ships with the app at /content/writing-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'writing_prompt', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'The Day My Shoes Could Talk', '/content/writing-2/lesson_01.json'),
  (2, 'A Dinosaur in the Backyard', '/content/writing-2/lesson_02.json'),
  (3, 'The Runaway Soccer Ball', '/content/writing-2/lesson_03.json'),
  (4, 'The Best Blanket Fort', '/content/writing-2/lesson_04.json'),
  (5, 'My Best Day Ever', '/content/writing-2/lesson_05.json'),
  (6, 'If My Dog Could Drive', '/content/writing-2/lesson_06.json'),
  (7, 'Retell a Favorite Story', '/content/writing-2/lesson_07.json'),
  (8, 'The Robot Who Made Pancakes', '/content/writing-2/lesson_08.json'),
  (9, 'All About an Animal', '/content/writing-2/lesson_09.json'),
  (10, 'All About Me', '/content/writing-2/lesson_10.json'),
  (11, 'Pushes and Pulls', '/content/writing-2/lesson_11.json'),
  (12, 'My Favorite Sport', '/content/writing-2/lesson_12.json'),
  (13, 'The New Kid', '/content/writing-2/lesson_13.json'),
  (14, 'Good Citizens', '/content/writing-2/lesson_14.json'),
  (15, 'The Case of the Missing Cookies', '/content/writing-2/lesson_15.json'),
  (16, 'The Best House Rule', '/content/writing-2/lesson_16.json'),
  (17, 'Write a Fable', '/content/writing-2/lesson_17.json'),
  (18, 'Weather Watch', '/content/writing-2/lesson_18.json'),
  (19, 'A Fable About Sharing', '/content/writing-2/lesson_19.json'),
  (20, 'Lost in Space', '/content/writing-2/lesson_20.json'),
  (21, 'A Rhyming Animal Poem', '/content/writing-2/lesson_21.json'),
  (22, 'My Timeline', '/content/writing-2/lesson_22.json'),
  (23, 'A Noisy Poem', '/content/writing-2/lesson_23.json'),
  (24, 'My Name Poem', '/content/writing-2/lesson_24.json'),
  (25, 'A Letter to Grandma or Grandpa', '/content/writing-2/lesson_25.json'),
  (26, 'Try My Favorite Food!', '/content/writing-2/lesson_26.json'),
  (27, 'A Thank-You Note', '/content/writing-2/lesson_27.json'),
  (28, 'A Letter to a Helper', '/content/writing-2/lesson_28.json'),
  (29, 'Goods and Services', '/content/writing-2/lesson_29.json'),
  (30, 'How to Fold a Paper Airplane', '/content/writing-2/lesson_30.json'),
  (31, 'Saving Up', '/content/writing-2/lesson_31.json'),
  (32, 'How to Build Something Cool', '/content/writing-2/lesson_32.json'),
  (33, 'Research Project, Part 1: Ask Questions', '/content/writing-2/lesson_33.json'),
  (34, 'Research Project, Part 2: Share What I Learned', '/content/writing-2/lesson_34.json'),
  (35, 'A Letter to Third Grade Me', '/content/writing-2/lesson_35.json'),
  (36, 'Summer Is Coming', '/content/writing-2/lesson_36.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'writing-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 4. Give every child on a daily plan (not free choice) both courses (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug IN ('grammar-2', 'writing-2')
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT c.slug, l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug IN ('grammar-2', 'writing-2') ORDER BY c.slug, l.lesson_number;
