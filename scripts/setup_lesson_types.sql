-- One place for the lessons.lesson_type check. Safe to re-run. Run this before
-- any second grade seed script. It lists every lesson type the second grade
-- plan uses, so later seed scripts never need to touch the constraint.
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
           WHERE conrelid = 'public.lessons'::regclass AND contype = 'c'
             AND pg_get_constraintdef(oid) ILIKE '%lesson_type%'
  LOOP EXECUTE format('ALTER TABLE public.lessons DROP CONSTRAINT %I', c.conname); END LOOP;
END $$;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_lesson_type_check
  CHECK (lesson_type IN ('audio', 'visual', 'quiz_game', 'math_practice',
    'reading_passage', 'skill_practice', 'word_work', 'writing_prompt',
    'cog_practice', 'typing_practice', 'checkpoint'));
