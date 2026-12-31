-- One place for the lessons.lesson_type check. Safe to re-run. Run this before
-- any second grade seed script. It lists every lesson type the second grade
-- plan uses, so later seed scripts never need to touch the constraint. It also
-- defines is_planned_child(), which those seeds use to pick who gets their
-- courses (see the end of this file). Full order: scripts/README.md.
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
    'cog_practice', 'typing_practice', 'handwriting', 'checkpoint'));

-- Who the second grade seed scripts assign their courses to: child profiles
-- that follow a daily plan, that is, not on free choice
-- (free_choice_profiles, scripts/free_choice.sql). The app draws the same
-- line (src/lib/courseAccess.js hasFreeChoice): a free-choice child sees every
-- assigned course on the dashboard and is paid for finishing it, so a
-- second grade course assigned to the five year old would be both clutter and
-- pay. A parent can still tick any course for any child on the parent page.
-- Works before free_choice.sql has run (then every child follows a plan).
-- Once setup_public_access.sql has run, only a family account's children
-- (family_accounts) count: a public account never gets a second grade course.
CREATE OR REPLACE FUNCTION public.is_planned_child(p_profile_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = p_profile_id AND p.role = 'child') THEN RETURN false; END IF;
  IF to_regclass('public.family_accounts') IS NOT NULL THEN
    IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = p_profile_id AND public.is_family_account(p.user_id)) THEN RETURN false; END IF;
  END IF;
  IF to_regclass('public.free_choice_profiles') IS NULL THEN RETURN true; END IF;
  RETURN NOT EXISTS (SELECT FROM public.free_choice_profiles f WHERE f.profile_id = p_profile_id);
END $$;
REVOKE ALL ON FUNCTION public.is_planned_child(uuid) FROM PUBLIC, anon, authenticated;
