-- Jiu Jitsu: White Belt. 34 kid-theme visual lessons drawn by the figure rig (docs/GRAPPLE.md).
-- Written by scripts/jiu_jitsu/build.mjs; do not edit by hand.
-- Run in the Supabase SQL Editor after the release that ships /content/jiu-jitsu. Safe to re-run.
-- Parents see every course. Rush is assigned this one; other children are untouched.
BEGIN;

INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order) VALUES
  ('jiu-jitsu', 'Jiu Jitsu: White Belt', 'Moving pictures for every white belt basic: where your hands, knees and hips go, and what to do when you are stuck.', 'English', 'English', 34, 'kids', 24)
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Welcome to the Mat', '/content/jiu-jitsu/lesson_01.json'),
  (2, 'Falling Safely', '/content/jiu-jitsu/lesson_02.json'),
  (3, 'Stand Up in Base', '/content/jiu-jitsu/lesson_03.json'),
  (4, 'The Shrimp', '/content/jiu-jitsu/lesson_04.json'),
  (5, 'The Bridge', '/content/jiu-jitsu/lesson_05.json'),
  (6, 'Rolling', '/content/jiu-jitsu/lesson_06.json'),
  (7, 'The Map, Part 1: Guards', '/content/jiu-jitsu/lesson_07.json'),
  (8, 'The Map, Part 2: Pins', '/content/jiu-jitsu/lesson_08.json'),
  (9, 'The Map, Part 3: The Back', '/content/jiu-jitsu/lesson_09.json'),
  (10, 'Stay Safe on the Bottom', '/content/jiu-jitsu/lesson_10.json'),
  (11, 'Review Cards: Basics and Positions', '/content/jiu-jitsu/lesson_11.json'),
  (12, 'Escape the Mount 1: Trap and Roll', '/content/jiu-jitsu/lesson_12.json'),
  (13, 'Escape the Mount 2: Elbow and Knee', '/content/jiu-jitsu/lesson_13.json'),
  (14, 'Escape Side Control', '/content/jiu-jitsu/lesson_14.json'),
  (15, 'Escape the Back', '/content/jiu-jitsu/lesson_15.json'),
  (16, 'Escape a Headlock', '/content/jiu-jitsu/lesson_16.json'),
  (17, 'Review Cards: Escapes', '/content/jiu-jitsu/lesson_17.json'),
  (18, 'Closed Guard: Break Their Posture', '/content/jiu-jitsu/lesson_18.json'),
  (19, 'Scissor Sweep', '/content/jiu-jitsu/lesson_19.json'),
  (20, 'Hip Bump Sweep', '/content/jiu-jitsu/lesson_20.json'),
  (21, 'Half Guard and Keeping Your Guard', '/content/jiu-jitsu/lesson_21.json'),
  (22, 'Inside Their Guard: Posture', '/content/jiu-jitsu/lesson_22.json'),
  (23, 'Open the Guard', '/content/jiu-jitsu/lesson_23.json'),
  (24, 'Pass the Guard', '/content/jiu-jitsu/lesson_24.json'),
  (25, 'Review Cards: Guard', '/content/jiu-jitsu/lesson_25.json'),
  (26, 'Stay on Top', '/content/jiu-jitsu/lesson_26.json'),
  (27, 'Take the Back', '/content/jiu-jitsu/lesson_27.json'),
  (28, 'Arm Locks: Americana and Kimura', '/content/jiu-jitsu/lesson_28.json'),
  (29, 'The Armbar', '/content/jiu-jitsu/lesson_29.json'),
  (30, 'Chokes', '/content/jiu-jitsu/lesson_30.json'),
  (31, 'Takedowns 1: Grips, Balance and Sprawl', '/content/jiu-jitsu/lesson_31.json'),
  (32, 'Takedowns 2: Bring Them Down', '/content/jiu-jitsu/lesson_32.json'),
  (33, 'Review Cards: On Top and Attacks', '/content/jiu-jitsu/lesson_33.json'),
  (34, 'The Big Cheat Sheet', '/content/jiu-jitsu/lesson_34.json')
) AS v(n, title, url) ON c.slug = 'jiu-jitsu'
ON CONFLICT (course_id, lesson_number) DO UPDATE SET title = EXCLUDED.title, content_url = EXCLUDED.content_url, lesson_type = EXCLUDED.lesson_type;

INSERT INTO public.course_assignments (profile_id, course_id)
SELECT p.id, c.id FROM public.profiles p
JOIN public.courses c ON c.slug = 'jiu-jitsu'
WHERE lower(trim(p.name)) = 'rush' AND p.role = 'child' AND public.is_family_account(p.user_id)
ON CONFLICT (profile_id, course_id) DO NOTHING;

COMMIT;

-- Check: the course, its lesson count, and who it is assigned to.
SELECT c.title, c.lesson_count, (SELECT count(*) FROM public.lessons l WHERE l.course_id = c.id) AS lessons,
  (SELECT string_agg(p.name, ', ') FROM public.course_assignments a JOIN public.profiles p ON p.id = a.profile_id WHERE a.course_id = c.id) AS assigned_to
FROM public.courses c WHERE c.slug = 'jiu-jitsu';
