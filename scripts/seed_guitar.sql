-- Guitar: Chords, Songs and Theory. 16 adult visual lessons; each shows one page of the
-- static course in public/guitar through the guitar-page widget.
-- Run in the Supabase SQL Editor after the release that ships /guitar and /content/guitar. Safe to re-run.
-- Adult course: parents see it, no child is assigned.
BEGIN;

INSERT INTO public.courses (slug, title, description, language_from, language_to, lesson_count, audience, sort_order) VALUES
  ('guitar', 'Guitar: Chords, Songs and Theory', 'From six months in to a solid intermediate player: strumming, power chords, barre chords and why a shape becomes a new chord when it moves, keys, CAGED, color chords and blues. 169 songs with chords and strumming patterns, 30 riffs and a tab book.', 'English', 'English', 16, 'adult', 25)
ON CONFLICT (slug) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, lesson_count = EXCLUDED.lesson_count;

INSERT INTO public.lessons (course_id, lesson_number, title, lesson_type, content_url)
SELECT c.id, v.n, v.title, 'visual', v.url
FROM public.courses c
JOIN (VALUES
  (1, 'Reading the map', '/content/guitar/lesson_01.json'),
  (2, 'The strumming engine', '/content/guitar/lesson_02.json'),
  (3, 'The fretboard and the musical alphabet', '/content/guitar/lesson_03.json'),
  (4, 'Power chords', '/content/guitar/lesson_04.json'),
  (5, 'The major scale and how chords are built', '/content/guitar/lesson_05.json'),
  (6, 'Barre chords: one shape, every chord', '/content/guitar/lesson_06.json'),
  (7, 'Keys and the number system', '/content/guitar/lesson_07.json'),
  (8, 'CAGED: five shapes for every chord', '/content/guitar/lesson_08.json'),
  (9, 'Color chords', '/content/guitar/lesson_09.json'),
  (10, 'Pentatonic and blues', '/content/guitar/lesson_10.json'),
  (11, 'Minor keys, modes and the circle of fifths', '/content/guitar/lesson_11.json'),
  (12, 'Fingerstyle, arpeggios and playing by ear', '/content/guitar/lesson_12.json'),
  (13, 'Song library', '/content/guitar/lesson_13.json'),
  (14, 'Riff workshop', '/content/guitar/lesson_14.json'),
  (15, 'Tab book', '/content/guitar/lesson_15.json'),
  (16, 'Chord finder', '/content/guitar/lesson_16.json')
) AS v(n, title, url) ON c.slug = 'guitar'
ON CONFLICT (course_id, lesson_number) DO UPDATE SET title = EXCLUDED.title, content_url = EXCLUDED.content_url, lesson_type = EXCLUDED.lesson_type;

COMMIT;

-- Check: the course and its lesson count.
SELECT c.title, c.lesson_count, (SELECT count(*) FROM public.lessons l WHERE l.course_id = c.id) AS lessons
FROM public.courses c WHERE c.slug = 'guitar';
