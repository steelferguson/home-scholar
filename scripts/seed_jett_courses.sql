-- Jett's three courses (Easy Math, Easy Spanish, Sight Words) and Jett's profile on free choice.
-- Run in the Supabase SQL Editor after the release that ships /content/easy-math,
-- /content/spanish-easy and /content/sight-words. Safe to re-run.
-- Content JSON ships with the app. Only Jett is assigned these courses; Rush and Zinc are untouched.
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

-- 3 and 4. Jett, in the family of a child named Rush: created if a parent has
-- not added him yet, then his three courses and free choice (pay: 10¢ per set
-- or new lesson, 5¢ replay, 50¢ a day). Once setup_public_access.sql has run,
-- only a family account's Rush counts, so a namesake elsewhere is ignored.
DO $$
DECLARE rush_ids uuid[];
BEGIN
  EXECUTE 'SELECT coalesce(array_agg(p.id), ''{}'') FROM public.profiles p WHERE lower(trim(p.name)) = ''rush'' AND p.role = ''child'''
    || CASE WHEN to_regclass('public.family_accounts') IS NOT NULL THEN ' AND public.is_family_account(p.user_id)' ELSE '' END
  INTO rush_ids;

  INSERT INTO public.profiles (user_id, name, role)
  SELECT rush.user_id, 'Jett', 'child' FROM public.profiles rush
  WHERE rush.id = ANY(rush_ids)
    AND NOT EXISTS (SELECT FROM public.profiles j WHERE j.user_id = rush.user_id AND j.role = 'child' AND lower(trim(j.name)) = 'jett');

  INSERT INTO public.course_assignments (profile_id, course_id)
  SELECT j.id, c.id FROM public.profiles j
  JOIN public.profiles rush ON rush.user_id = j.user_id AND rush.id = ANY(rush_ids)
  JOIN public.courses c ON c.slug IN ('easy-math', 'spanish-easy', 'sight-words')
  WHERE lower(trim(j.name)) = 'jett' AND j.role = 'child'
  ON CONFLICT (profile_id, course_id) DO NOTHING;

  INSERT INTO public.free_choice_profiles (profile_id)
  SELECT j.id FROM public.profiles j
  JOIN public.profiles rush ON rush.user_id = j.user_id AND rush.id = ANY(rush_ids)
  WHERE lower(trim(j.name)) = 'jett' AND j.role = 'child'
  ON CONFLICT (profile_id) DO NOTHING;
END $$;

COMMIT;

-- Check: Jett, his three courses, and free choice.
SELECT p.name, c.title, (f.profile_id IS NOT NULL) AS free_choice
FROM public.profiles p
JOIN public.course_assignments a ON a.profile_id = p.id
JOIN public.courses c ON c.id = a.course_id
LEFT JOIN public.free_choice_profiles f ON f.profile_id = p.id
WHERE lower(trim(p.name)) = 'jett' ORDER BY c.sort_order;
