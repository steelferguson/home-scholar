-- Word Work course: 18 weeks of spelling, phonics and vocabulary, two
-- word_work lessons a week (odd numbers teach the pattern, even numbers are
-- the spelling check plus vocabulary). Run in the Supabase SQL Editor AFTER
-- scripts/setup_lesson_types.sql (which already allows 'word_work') and after
-- the release that ships /content/word-work-2. Safe to re-run.

-- 1. Course row (kids audience so it is hidden from children until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('word-work-2', 'Word Work', 'Spelling, phonics and word meanings. Sort, build and spell the pattern of the week.', 'English', 'English', 36, 'kids', 6)
ON CONFLICT (slug) DO NOTHING;

-- 2. Thirty-six lessons. Content JSON ships with the app at /content/word-work-2/.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'word_work', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Vowel teams: ai and ay', '/content/word-work-2/lesson_01.json'),
  (2, 'Spelling check: ai and ay', '/content/word-work-2/lesson_02.json'),
  (3, 'Vowel teams: ee, ea and oa', '/content/word-work-2/lesson_03.json'),
  (4, 'Spelling check: ee, ea and oa', '/content/word-work-2/lesson_04.json'),
  (5, 'Bossy r: ar and or', '/content/word-work-2/lesson_05.json'),
  (6, 'Spelling check: ar and or', '/content/word-work-2/lesson_06.json'),
  (7, 'Bossy r: er, ir and ur', '/content/word-work-2/lesson_07.json'),
  (8, 'Spelling check: er, ir and ur', '/content/word-work-2/lesson_08.json'),
  (9, 'Silent e makes the vowel say its name', '/content/word-work-2/lesson_09.json'),
  (10, 'Spelling check: silent e', '/content/word-work-2/lesson_10.json'),
  (11, 'Syllables: closed, open and -le', '/content/word-work-2/lesson_11.json'),
  (12, 'Spelling check: syllables: closed, open and -le', '/content/word-work-2/lesson_12.json'),
  (13, 'Compound words: two words in one', '/content/word-work-2/lesson_13.json'),
  (14, 'Spelling check: compound words', '/content/word-work-2/lesson_14.json'),
  (15, 'Contractions: two words made short', '/content/word-work-2/lesson_15.json'),
  (16, 'Spelling check: contractions', '/content/word-work-2/lesson_16.json'),
  (17, 'Prefixes: un-, re- and dis-', '/content/word-work-2/lesson_17.json'),
  (18, 'Spelling check: prefixes un-, re- and dis-', '/content/word-work-2/lesson_18.json'),
  (19, 'Endings: -s, -es, -ed, -ing, -er and -est', '/content/word-work-2/lesson_19.json'),
  (20, 'Spelling check: endings -s, -es, -ed, -ing, -er, -est', '/content/word-work-2/lesson_20.json'),
  (21, 'Synonyms and antonyms', '/content/word-work-2/lesson_21.json'),
  (22, 'Spelling check: synonyms and antonyms', '/content/word-work-2/lesson_22.json'),
  (23, 'Opposites and word clues', '/content/word-work-2/lesson_23.json'),
  (24, 'Spelling check: more synonyms, antonyms and context clues', '/content/word-work-2/lesson_24.json'),
  (25, 'Clap the syllables', '/content/word-work-2/lesson_25.json'),
  (26, 'Spelling check: two-syllable words', '/content/word-work-2/lesson_26.json'),
  (27, 'Two syllables: -le and -y endings', '/content/word-work-2/lesson_27.json'),
  (28, 'Spelling check: words that end in -le and -y', '/content/word-work-2/lesson_28.json'),
  (29, 'Homographs: same spelling, different meaning', '/content/word-work-2/lesson_29.json'),
  (30, 'Spelling check: homographs', '/content/word-work-2/lesson_30.json'),
  (31, 'More homographs, and idioms', '/content/word-work-2/lesson_31.json'),
  (32, 'Spelling check: homographs and idioms', '/content/word-work-2/lesson_32.json'),
  (33, 'Review: vowel teams, bossy r and silent e', '/content/word-work-2/lesson_33.json'),
  (34, 'Spelling check: review: vowel teams, bossy r, silent e', '/content/word-work-2/lesson_34.json'),
  (35, 'Review: word parts and long words', '/content/word-work-2/lesson_35.json'),
  (36, 'Spelling check: review: word parts and long words', '/content/word-work-2/lesson_36.json')
) AS v(n, title, url) ON TRUE
WHERE c.slug = 'word-work-2'
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- 3. Deck that holds per-child spelling stats in flashcard_progress
--    (card_key = the word; missed words come up more often).
INSERT INTO public.flashcard_decks (slug, title, description, category, card_count, sort_order)
VALUES ('spelling-2', 'Spelling (grade 2)', 'Word Work spelling words: weekly pattern words and high-frequency words', 'spelling', 180, 1)
ON CONFLICT (slug) DO NOTHING;

-- 4. Give every child on a daily plan (not free choice) the course (same shape as seed_math_facts.sql).
INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p JOIN public.courses c ON c.slug = 'word-work-2'
WHERE p.role = 'child' AND public.is_planned_child(p.id) -- not free choice (setup_lesson_types.sql)
ON CONFLICT (profile_id, course_id) DO NOTHING;

-- Check.
SELECT l.lesson_number, l.title, l.lesson_type, l.content_url
FROM public.lessons l JOIN public.courses c ON c.id = l.course_id
WHERE c.slug = 'word-work-2' ORDER BY l.lesson_number;
