-- Starter courses with optional free choice. Safe to repeat.
BEGIN;

-- 1. Courses (kids audience: hidden from every child until assigned).
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order) VALUES
  ('easy-math', 'Easy Math', 'Adding numbers 0 to 5, ten quick questions at a time. The first set has dots to count.', 'English', 'English', 2, 'kids', 6),
  ('spanish-easy', 'Easy Spanish', 'First Spanish words: colors, numbers, family and food. Three pictures to pick from.', 'English', 'Spanish', 4, 'kids', 7),
  ('sight-words', 'Sight Words', 'Hear a word, tap it. Dolch first and second grade words.', 'English', 'English', 8, 'kids', 8)
ON CONFLICT (slug) DO NOTHING;

-- 2. Lessons.
INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, v.kind, v.url
FROM public.courses c
JOIN (VALUES
  ('easy-math', 1, 'Adding to 5 with Dots', 'math_practice', '/content/easy-math/lesson_01.json'),
  ('easy-math', 2, 'Adding to 5', 'math_practice', '/content/easy-math/lesson_02.json'),
  ('spanish-easy', 1, 'Los Colores', 'quiz_game', '/content/spanish-easy/lesson_01.json'),
  ('spanish-easy', 2, 'Los Números', 'quiz_game', '/content/spanish-easy/lesson_02.json'),
  ('spanish-easy', 3, 'La Familia', 'quiz_game', '/content/spanish-easy/lesson_03.json'),
  ('spanish-easy', 4, 'La Comida', 'quiz_game', '/content/spanish-easy/lesson_04.json'),
  ('sight-words', 1, 'First Grade Words 1', 'quiz_game', '/content/sight-words/lesson_01.json'),
  ('sight-words', 2, 'First Grade Words 2', 'quiz_game', '/content/sight-words/lesson_02.json'),
  ('sight-words', 3, 'First Grade Words 3', 'quiz_game', '/content/sight-words/lesson_03.json'),
  ('sight-words', 4, 'First Grade Words 4', 'quiz_game', '/content/sight-words/lesson_04.json'),
  ('sight-words', 5, 'Second Grade Words 1', 'quiz_game', '/content/sight-words/lesson_05.json'),
  ('sight-words', 6, 'Second Grade Words 2', 'quiz_game', '/content/sight-words/lesson_06.json'),
  ('sight-words', 7, 'Second Grade Words 3', 'quiz_game', '/content/sight-words/lesson_07.json'),
  ('sight-words', 8, 'Second Grade Words 4', 'quiz_game', '/content/sight-words/lesson_08.json')
) AS v(slug, n, title, kind, url) ON v.slug = c.slug
ON CONFLICT (course_id, lesson_number) DO NOTHING;

-- Optional enrolment by verified profile ID. See scripts/README.md.
DO $$
DECLARE target uuid := nullif(current_setting('scholar.starter_profile', true), '')::uuid;
BEGIN
  IF target IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT FROM public.profiles WHERE id = target AND role = 'child') THEN
    RAISE EXCEPTION 'Choose a child profile';
  END IF;
  -- Legacy installations predate the family allowlist.
  IF to_regclass('public.family_accounts') IS NOT NULL THEN
    IF NOT EXISTS (SELECT FROM public.profiles p JOIN public.family_accounts f ON f.user_id = p.user_id WHERE p.id = target) THEN
      RAISE EXCEPTION 'Choose a family profile';
    END IF;
  END IF;
  INSERT INTO public.free_choice_profiles (profile_id) VALUES (target) ON CONFLICT DO NOTHING;
  INSERT INTO public.course_assignments (profile_id, course_id)
  SELECT target, id FROM public.courses WHERE slug IN ('easy-math', 'spanish-easy', 'sight-words')
  ON CONFLICT DO NOTHING;
END $$;

COMMIT;
