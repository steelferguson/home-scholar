-- The line between the family and everyone else. Safe to re-run.
-- A family account (a row in family_accounts) sees every course, as today.
-- Any other signed-in account sees only the free courses (courses.tier =
-- 'free') and their lessons, and can assign only those courses to its own
-- children. Flashcard decks have the same tiers: only the math-facts deck is
-- free. Full order: scripts/README.md.
--
-- This file adds nobody to family_accounts. Right after running it, run this
-- once with your own user id (Authentication > Users in the dashboard), or the
-- family account sees only the free courses too:
--   INSERT INTO public.family_accounts (user_id) VALUES ('<your user id>') ON CONFLICT DO NOTHING;
-- Then run this read-only check. The result must be exactly the family's
-- sign-in email or emails, nothing else:
--   select u.email from public.family_accounts f join auth.users u on u.id = f.user_id;

-- 1. Who is family. Row security on and no policies or grants: only
--    is_family_account() and the SQL editor read it. A signed-in caller can
--    only ask about itself (any other id answers false); with no signed-in
--    user (the SQL editor, the seeds) it answers for any id.
CREATE TABLE IF NOT EXISTS public.family_accounts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
ALTER TABLE public.family_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.family_accounts FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_family_account(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN auth.uid() IS NOT NULL AND p_user_id IS DISTINCT FROM auth.uid() THEN false
    ELSE EXISTS (SELECT FROM public.family_accounts f WHERE f.user_id = p_user_id) END
$$;
REVOKE ALL ON FUNCTION public.is_family_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_family_account(uuid) TO authenticated;

-- 2. Course tiers. Every course is family unless named free here; no course
--    is paid in this release.
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'family'
  CHECK (tier IN ('free', 'paid', 'family'));
UPDATE public.courses SET tier = 'free'
WHERE slug IN ('math-facts', 'times-tables', 'easy-math', 'spanish-kids-1', 'spanish-easy') AND tier <> 'free';

-- On a fresh database some of the five are seeded after this file runs
-- (scripts/README.md list B), so a new row with one of these slugs starts free.
CREATE OR REPLACE FUNCTION public.courses_free_tier()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.slug IN ('math-facts', 'times-tables', 'easy-math', 'spanish-kids-1', 'spanish-easy') THEN NEW.tier := 'free'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.courses_free_tier() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS courses_free_tier ON public.courses;
CREATE TRIGGER courses_free_tier BEFORE INSERT ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.courses_free_tier();

-- Decks have a tier too (nothing in the database links a deck to a course).
-- Only math-facts is free: every free math course keeps its miss counts there.
ALTER TABLE public.flashcard_decks ADD COLUMN IF NOT EXISTS tier text NOT NULL DEFAULT 'family'
  CHECK (tier IN ('free', 'paid', 'family'));
UPDATE public.flashcard_decks SET tier = 'free' WHERE slug = 'math-facts' AND tier <> 'free';

-- On a fresh database the deck is seeded after this file runs.
CREATE OR REPLACE FUNCTION public.decks_free_tier()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.slug = 'math-facts' THEN NEW.tier := 'free'; END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.decks_free_tier() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS decks_free_tier ON public.flashcard_decks;
CREATE TRIGGER decks_free_tier BEFORE INSERT ON public.flashcard_decks
  FOR EACH ROW EXECUTE FUNCTION public.decks_free_tier();

-- 3. What a signed-in account can read. Signed-out visitors read nothing
--    (the app shows nothing before sign-in).
DROP POLICY IF EXISTS courses_public_read ON public.courses;
DROP POLICY IF EXISTS courses_read_by_tier ON public.courses;
CREATE POLICY courses_read_by_tier ON public.courses FOR SELECT TO authenticated
  USING (tier = 'free' OR (SELECT public.is_family_account()));

-- A lesson is readable when its course is (the courses policy applies inside).
DROP POLICY IF EXISTS lessons_public_read ON public.lessons;
DROP POLICY IF EXISTS lessons_read_by_tier ON public.lessons;
CREATE POLICY lessons_read_by_tier ON public.lessons FOR SELECT TO authenticated
  USING (course_id IN (SELECT c.id FROM public.courses c));

-- Free Math Facts needs its deck to steer practice by misses. Decks have no
-- write policy, so no app account can change a tier.
DROP POLICY IF EXISTS decks_public_read ON public.flashcard_decks;
DROP POLICY IF EXISTS decks_family_read ON public.flashcard_decks;
DROP POLICY IF EXISTS decks_signed_in_read ON public.flashcard_decks;
DROP POLICY IF EXISTS decks_read_by_tier ON public.flashcard_decks;
CREATE POLICY decks_read_by_tier ON public.flashcard_decks FOR SELECT TO authenticated
  USING (tier = 'free' OR (SELECT public.is_family_account()));

-- 4. Assign only a course you can read, to your own child.
DROP POLICY IF EXISTS assignments_insert_own ON public.course_assignments;
CREATE POLICY assignments_insert_own ON public.course_assignments FOR INSERT
  WITH CHECK (profile_id IN (SELECT id FROM public.profiles WHERE user_id = auth.uid())
    AND course_id IN (SELECT id FROM public.courses));

-- Check: the five free courses, the one free deck, and the family accounts.
SELECT slug, tier FROM public.courses WHERE tier <> 'family' ORDER BY slug;
SELECT slug, tier FROM public.flashcard_decks WHERE tier <> 'family' ORDER BY slug;
SELECT count(*) AS family_accounts FROM public.family_accounts;
