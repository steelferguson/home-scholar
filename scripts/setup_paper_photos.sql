-- Paper work by photo: pictures of handwriting, stories, spelling tests and
-- science drawings, kept with the piece they belong to in the parent review
-- queue (src/lib/paperPhotos.js, src/components/kid/PaperPhoto.jsx).
--
-- Run in the Supabase SQL Editor AFTER scripts/setup_review.sql and
-- scripts/setup_investigation_log.sql. Additive and safe to re-run.
--
-- What it adds
--   1. work_items may hold kind 'paper' (handwriting and other paper pieces).
--      Every older kind stays, 'investigation' included; that script's list
--      has 'paper' too, so either one can be re-run after the other.
--   2. work_items.photos: up to three { "path", "turn" } entries. `path` is the
--      file in the bucket, `turn` how far to turn it to stand upright (0, 90,
--      180 or 270). Never the picture itself.
--      A column and not a table of its own: a photo has no life apart from its
--      piece, there are never more than three, everything that reads a piece
--      already reads the whole row, and the row's own RLS covers it. A check
--      constraint keeps every path inside the piece's own folder, whoever
--      writes it; changes go through the functions below, because work_items
--      has no UPDATE policy.
--   3. attach_paper_photo, detach_paper_photo, turn_paper_photo,
--      paper_photos_ready and paper_photo_orphans.
--   4. The PRIVATE storage bucket 'paper-work' (JPEG only, 2 MB a file) and its
--      policies. Files are <profile_id>/<work_item_id>/<n>.jpg and
--      <n>_thumb.jpg; the signed-in family reaches only folders named after
--      its own profiles. The app shows them through short-lived signed links.
--      On Supabase this section always runs. It is skipped, with a NOTICE,
--      only where there is no storage schema (the offline PGlite tests).
--
-- Who may see what: parents and children share one Supabase sign-in, so the
-- database keeps families apart, not the children in one. The app only shows a child
-- the photos of the piece in front of them, and the parent lock guards the rest.
--
-- Files left behind: deleting a row cannot delete a file, because Supabase
-- removes files only through its Storage API. So paper_photo_orphans() lists
-- the family's files that no piece points to any more (older than a day), and
-- the parent's Portfolio removes them when it opens. The limit: once a child's
-- profile is deleted, their folder is nobody's and the app can no longer reach
-- it. Delete the folder named after the profile id first, in the Supabase
-- dashboard under Storage, paper-work. (The app itself never deletes a profile.)
BEGIN;

DO $$
BEGIN
  IF to_regclass('public.work_items') IS NULL THEN
    RAISE EXCEPTION 'work_items is missing: run scripts/setup_review.sql first';
  END IF;
END $$;

-- 1. The new kind.
ALTER TABLE public.work_items DROP CONSTRAINT IF EXISTS work_items_kind_check;
ALTER TABLE public.work_items ADD CONSTRAINT work_items_kind_check
  CHECK (kind IN ('writing', 'short_response', 'reading_log', 'investigation', 'paper'));

-- 2. The photos of a piece. The constraint calls this as whoever inserts, so
--    it keeps its default execute grant; it only looks at its arguments.
CREATE OR REPLACE FUNCTION public.paper_photos_ok(p_profile_id uuid, p_id uuid, p_photos jsonb)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT CASE WHEN p_photos IS NULL OR jsonb_typeof(p_photos) <> 'array' THEN false
    ELSE jsonb_array_length(p_photos) <= 3
      AND NOT EXISTS (
        SELECT FROM jsonb_array_elements(p_photos) e
        WHERE CASE WHEN jsonb_typeof(e) <> 'object' THEN true
          ELSE coalesce(e->>'path', '') !~ ('^' || p_profile_id::text || '/' || p_id::text || '/[0-9]{1,15}\.jpg$')
            OR coalesce(e->>'turn', '') NOT IN ('0', '90', '180', '270')
            OR e - 'path' - 'turn' <> '{}'::jsonb END)
      AND (SELECT count(DISTINCT e->>'path') = count(*) FROM jsonb_array_elements(p_photos) e)
    END
$$;
ALTER TABLE public.work_items ADD COLUMN IF NOT EXISTS photos jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.work_items DROP CONSTRAINT IF EXISTS work_items_photos_check;
ALTER TABLE public.work_items ADD CONSTRAINT work_items_photos_check
  CHECK (public.paper_photos_ok(profile_id, id, photos));

-- 3. Changing them. Each returns the piece's photos after the change.
--    Attaching a photo that is already there changes nothing, so an upload
--    that lost its answer can simply be sent again.
CREATE OR REPLACE FUNCTION public.attach_paper_photo(p_id uuid, p_path text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_row public.work_items;
BEGIN
  SELECT * INTO v_row FROM public.work_items w
   WHERE w.id = p_id AND w.profile_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid())
   FOR UPDATE;
  IF v_row.id IS NULL THEN RAISE EXCEPTION 'not your work item'; END IF;
  IF v_row.photos @> jsonb_build_array(jsonb_build_object('path', p_path)) THEN RETURN v_row.photos; END IF;
  IF jsonb_array_length(v_row.photos) >= 3 THEN RAISE EXCEPTION 'this piece already has 3 photos'; END IF;
  IF NOT public.paper_photos_ok(v_row.profile_id, v_row.id, jsonb_build_array(jsonb_build_object('path', p_path, 'turn', 0))) THEN
    RAISE EXCEPTION 'that photo does not belong to this piece';
  END IF;
  UPDATE public.work_items w
     SET photos = (SELECT jsonb_agg(e ORDER BY substring(e->>'path' FROM '([0-9]+)\.jpg$')::bigint)
                     FROM jsonb_array_elements(w.photos || jsonb_build_object('path', p_path, 'turn', 0)) e)
   WHERE w.id = p_id RETURNING * INTO v_row;
  RETURN v_row.photos;
END $$;

CREATE OR REPLACE FUNCTION public.detach_paper_photo(p_id uuid, p_path text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_photos jsonb;
BEGIN
  UPDATE public.work_items w
     SET photos = coalesce((SELECT jsonb_agg(e ORDER BY n) FROM jsonb_array_elements(w.photos) WITH ORDINALITY AS x(e, n)
                             WHERE e->>'path' IS DISTINCT FROM p_path), '[]'::jsonb)
   WHERE w.id = p_id AND w.profile_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid())
  RETURNING w.photos INTO v_photos;
  IF v_photos IS NULL THEN RAISE EXCEPTION 'not your work item'; END IF;
  RETURN v_photos;
END $$;

CREATE OR REPLACE FUNCTION public.turn_paper_photo(p_id uuid, p_path text, p_turn integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_photos jsonb;
BEGIN
  IF p_turn IS NULL OR p_turn NOT IN (0, 90, 180, 270) THEN RAISE EXCEPTION 'turn must be 0, 90, 180 or 270'; END IF;
  UPDATE public.work_items w
     SET photos = coalesce((SELECT jsonb_agg(CASE WHEN e->>'path' = p_path THEN jsonb_set(e, '{turn}', to_jsonb(p_turn)) ELSE e END ORDER BY n)
                              FROM jsonb_array_elements(w.photos) WITH ORDINALITY AS x(e, n)), '[]'::jsonb)
   WHERE w.id = p_id AND w.profile_id IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid())
  RETURNING w.photos INTO v_photos;
  IF v_photos IS NULL THEN RAISE EXCEPTION 'not your work item'; END IF;
  RETURN v_photos;
END $$;

-- True when photos can be taken: this script has run and the bucket exists.
CREATE OR REPLACE FUNCTION public.paper_photos_ready()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_ready boolean := false;
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN RETURN false; END IF;
  EXECUTE 'SELECT EXISTS (SELECT FROM storage.buckets WHERE id = $1)' INTO v_ready USING 'paper-work';
  RETURN v_ready;
END $$;

-- The family's files that no piece points to: the piece or the photo was
-- deleted, or an upload was never finished. A day's grace leaves uploads that
-- are still under way alone. The app removes these through the Storage API.
CREATE OR REPLACE FUNCTION public.paper_photo_orphans()
RETURNS SETOF text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN RETURN; END IF;
  RETURN QUERY EXECUTE $q$
    SELECT o.name::text FROM storage.objects o
    WHERE o.bucket_id = 'paper-work' AND o.created_at < now() - interval '1 day'
      AND split_part(o.name, '/', 1) IN (SELECT p.id::text FROM public.profiles p WHERE p.user_id = auth.uid())
      AND NOT EXISTS (
        SELECT FROM public.work_items w
        WHERE w.id::text = split_part(o.name, '/', 2) AND w.profile_id::text = split_part(o.name, '/', 1)
          AND w.photos @> jsonb_build_array(jsonb_build_object('path', regexp_replace(o.name, '_thumb\.jpg$', '.jpg'))))
    ORDER BY o.name LIMIT 200 $q$;
END $$;

REVOKE ALL ON FUNCTION public.attach_paper_photo(uuid, text), public.detach_paper_photo(uuid, text),
  public.turn_paper_photo(uuid, text, integer), public.paper_photos_ready(), public.paper_photo_orphans() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.attach_paper_photo(uuid, text), public.detach_paper_photo(uuid, text),
  public.turn_paper_photo(uuid, text, integer), public.paper_photos_ready(), public.paper_photo_orphans() TO authenticated;

-- 4. The private bucket and who may touch its files. There is no UPDATE
--    policy: a photo is never overwritten, only added or deleted.
DO $outer$
BEGIN
  IF to_regclass('storage.buckets') IS NULL OR to_regclass('storage.objects') IS NULL THEN
    RAISE NOTICE 'No storage schema here: the paper-work bucket and its policies were skipped (on Supabase they are created)';
    RETURN;
  END IF;
  EXECUTE $q$
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES ('paper-work', 'paper-work', false, 2097152, ARRAY['image/jpeg'])
    ON CONFLICT (id) DO NOTHING $q$;
  -- A bucket made by hand earlier gets the same rules; it must never be public.
  EXECUTE $q$
    UPDATE storage.buckets SET public = false, file_size_limit = 2097152, allowed_mime_types = ARRAY['image/jpeg']
    WHERE id = 'paper-work' $q$;
  EXECUTE 'DROP POLICY IF EXISTS paper_work_select_own ON storage.objects';
  EXECUTE $q$
    CREATE POLICY paper_work_select_own ON storage.objects FOR SELECT TO authenticated
      USING (bucket_id = 'paper-work' AND (storage.foldername(name))[1] IN
        (SELECT p.id::text FROM public.profiles p WHERE p.user_id = auth.uid())) $q$;
  EXECUTE 'DROP POLICY IF EXISTS paper_work_insert_own ON storage.objects';
  -- Once setup_public_access.sql has run, only a family account may add a
  -- photo: a public account's children never upload pictures.
  EXECUTE $q$
    CREATE POLICY paper_work_insert_own ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'paper-work' AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{1,15}(_thumb)?\.jpg$'
        AND (storage.foldername(name))[1] IN
        (SELECT p.id::text FROM public.profiles p WHERE p.user_id = auth.uid())$q$
    || CASE WHEN to_regclass('public.family_accounts') IS NOT NULL THEN ' AND public.is_family_account()' ELSE '' END || ')';
  EXECUTE 'DROP POLICY IF EXISTS paper_work_delete_own ON storage.objects';
  EXECUTE $q$
    CREATE POLICY paper_work_delete_own ON storage.objects FOR DELETE TO authenticated
      USING (bucket_id = 'paper-work' AND (storage.foldername(name))[1] IN
        (SELECT p.id::text FROM public.profiles p WHERE p.user_id = auth.uid())) $q$;
END $outer$;

COMMIT;

-- Check: photos_ready is true on Supabase.
SELECT public.paper_photos_ready() AS photos_ready,
  (SELECT pg_get_constraintdef(oid) FROM pg_constraint
    WHERE conrelid = 'public.work_items'::regclass AND conname = 'work_items_kind_check') AS kind_check;
