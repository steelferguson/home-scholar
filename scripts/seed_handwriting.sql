-- Run after setup_lesson_types.sql. Parents choose learners and plan slots.
BEGIN;
INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order)
VALUES ('writing-print', 'Handwriting', 'Trace numbers, capitals and lowercase letters with your finger. Follow the dot and learn one stroke at a time.', 'English', 'English', 28, 'kids', 8)
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'handwriting', v.url
FROM public.courses c
CROSS JOIN (VALUES
  (1, 'Down and across · 1 4 7', '/content/writing-print/lesson_01.json'),
  (2, 'Curved tops · 2 3', '/content/writing-print/lesson_02.json'),
  (3, 'Round numbers · 0 6 9', '/content/writing-print/lesson_03.json'),
  (4, 'Bends and loops · 5 8', '/content/writing-print/lesson_04.json'),
  (5, 'Tall lines · L T I', '/content/writing-print/lesson_05.json'),
  (6, 'Crossbars · E F H', '/content/writing-print/lesson_06.json'),
  (7, 'Tall lines and bumps · D B P', '/content/writing-print/lesson_07.json'),
  (8, 'Legs and hooks · R J U', '/content/writing-print/lesson_08.json'),
  (9, 'Big curves · C O G', '/content/writing-print/lesson_09.json'),
  (10, 'Tails and turns · Q S', '/content/writing-print/lesson_10.json'),
  (11, 'Down the slopes · A V W', '/content/writing-print/lesson_11.json'),
  (12, 'Tall zigzags · M N K', '/content/writing-print/lesson_12.json'),
  (13, 'Slants and crosses · X Y Z', '/content/writing-print/lesson_13.json'),
  (14, 'Tall and short lines · l i t', '/content/writing-print/lesson_14.json'),
  (15, 'Hooks and cups · j u f', '/content/writing-print/lesson_15.json'),
  (16, 'Small circles · c o', '/content/writing-print/lesson_16.json'),
  (17, 'Round with a stem · a d', '/content/writing-print/lesson_17.json'),
  (18, 'Below the line · g q', '/content/writing-print/lesson_18.json'),
  (19, 'Little hills · h n m', '/content/writing-print/lesson_19.json'),
  (20, 'Down then around · r b p', '/content/writing-print/lesson_20.json'),
  (21, 'Across and around · e k', '/content/writing-print/lesson_21.json'),
  (22, 'Slopes and turns · v s w', '/content/writing-print/lesson_22.json'),
  (23, 'Small zigzags · x y z', '/content/writing-print/lesson_23.json'),
  (24, 'Count from zero to nine', '/content/writing-print/lesson_24.json'),
  (25, 'Which way around?', '/content/writing-print/lesson_25.json'),
  (26, 'Look at the height', '/content/writing-print/lesson_26.json'),
  (27, 'Trace two words · cat, sun', '/content/writing-print/lesson_27.json'),
  (28, 'Start with a capital · Dog, Fish', '/content/writing-print/lesson_28.json')
) AS v(n, title, url)
WHERE c.slug = 'writing-print'
ON CONFLICT (course_id, lesson_number) DO UPDATE
SET title = EXCLUDED.title, lesson_type = EXCLUDED.lesson_type, content_url = EXCLUDED.content_url;
COMMIT;
