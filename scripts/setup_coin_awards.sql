-- Game coins (gems) are added and spent in the database, not read and then
-- written by the browser. Run in the Supabase SQL Editor BEFORE the app
-- release that calls these functions. Safe to re-run.
--
-- award_coins() adds coins at most once per key. The app makes one key for
-- each finished lesson or round and sends the same key when it retries, so a
-- lost response cannot pay twice. The key's receipt is kept in coin_awards.
BEGIN;
CREATE TABLE IF NOT EXISTS public.coin_awards (
  key uuid PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  coins int NOT NULL CHECK (coins > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS coin_awards_profile ON public.coin_awards(profile_id);
-- No policies and no grants: only award_coins() touches the receipts.
ALTER TABLE public.coin_awards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coin_awards FROM PUBLIC, anon, authenticated;

-- Returns the balance, whether or not this call added the coins. The largest
-- award the app can make today is 24 (a 12 question round at 2 coins each).
CREATE OR REPLACE FUNCTION public.award_coins(p_profile_id uuid, p_coins int, p_key uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid;
  v_balance int;
BEGIN
  SELECT p.user_id INTO v_user FROM public.profiles p WHERE p.id = p_profile_id AND p.user_id = auth.uid();
  IF v_user IS NULL THEN RAISE EXCEPTION 'not your profile'; END IF;
  IF p_coins IS NULL OR p_coins NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'invalid coin amount'; END IF;
  IF p_key IS NULL THEN RAISE EXCEPTION 'missing award key'; END IF;
  INSERT INTO public.coin_awards (key, profile_id, coins) VALUES (p_key, p_profile_id, p_coins)
    ON CONFLICT (key) DO NOTHING;
  IF FOUND THEN
    INSERT INTO public.player_state AS s (user_id, profile_id, coins) VALUES (v_user, p_profile_id, p_coins)
      ON CONFLICT (user_id, profile_id) DO UPDATE SET coins = s.coins + excluded.coins
      RETURNING s.coins INTO v_balance;
    RETURN v_balance;
  END IF;
  IF NOT EXISTS (SELECT FROM public.coin_awards a WHERE a.key = p_key AND a.profile_id = p_profile_id) THEN
    RAISE EXCEPTION 'award key already used';
  END IF;
  SELECT s.coins INTO v_balance FROM public.player_state s WHERE s.user_id = v_user AND s.profile_id = p_profile_id;
  RETURN coalesce(v_balance, 0);
END $$;

-- Takes coins only when there are enough. Returns the new balance, or NULL
-- (nothing taken) when there are not.
CREATE OR REPLACE FUNCTION public.spend_coins(p_profile_id uuid, p_coins int)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_balance int;
BEGIN
  IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = p_profile_id AND p.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'not your profile';
  END IF;
  IF p_coins IS NULL OR p_coins <= 0 THEN RAISE EXCEPTION 'invalid coin amount'; END IF;
  UPDATE public.player_state s SET coins = s.coins - p_coins
    WHERE s.user_id = auth.uid() AND s.profile_id = p_profile_id AND s.coins >= p_coins
    RETURNING s.coins INTO v_balance;
  RETURN v_balance;
END $$;

REVOKE ALL ON FUNCTION public.award_coins(uuid, int, uuid), public.spend_coins(uuid, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_coins(uuid, int, uuid), public.spend_coins(uuid, int) TO authenticated;
COMMIT;
