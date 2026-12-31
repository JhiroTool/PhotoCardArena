-- PhotoCard Arena: Supabase schema and access rules.
-- This file matches the live database (project vldekswybolnvesdsuav).

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Profiles table: one row per account. `stats` holds XP, wins, losses, streak,
-- best streak, battle count and the daily pack date for cross-phone sync.
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT,
  avatar_url TEXT,
  xp INTEGER DEFAULT 0,
  level INTEGER DEFAULT 1,
  stats JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS stats JSONB;

-- Cards table: stores user's photo cards.
-- id is a UUID and the full card lives in data (JSONB object).
CREATE TABLE IF NOT EXISTS cards (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  data JSONB,
  name TEXT NOT NULL,
  number INTEGER NOT NULL DEFAULT 0,
  type TEXT NOT NULL,
  power INTEGER NOT NULL DEFAULT 0,
  rarity TEXT NOT NULL DEFAULT 'common',
  tier TEXT NOT NULL DEFAULT 'C',
  image_url TEXT,
  width INTEGER DEFAULT 0,
  height INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Battles table: local battle record (the app keeps the full log on the phone).
CREATE TABLE IF NOT EXISTS battles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  opponent_id UUID,
  winner TEXT NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE battles ENABLE ROW LEVEL SECURITY;

-- Remove older public read policies so users only see their own data
DROP POLICY IF EXISTS "Cards are viewable by everyone" ON cards;
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON profiles;

-- Profiles: users can read and write their own profile
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;
CREATE POLICY "Users can insert own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Cards: users can read and write their own cards
DROP POLICY IF EXISTS "Users can view own cards" ON cards;
CREATE POLICY "Users can view own cards" ON cards
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own cards" ON cards;
CREATE POLICY "Users can insert own cards" ON cards
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own cards" ON cards;
CREATE POLICY "Users can update own cards" ON cards
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own cards" ON cards;
CREATE POLICY "Users can delete own cards" ON cards
  FOR DELETE USING (auth.uid() = user_id);

-- Deleted cards: markers so a deleted card stays gone on every phone
CREATE TABLE IF NOT EXISTS deleted_cards (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, card_id)
);

ALTER TABLE deleted_cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own deleted cards" ON deleted_cards;
CREATE POLICY "Users manage own deleted cards" ON deleted_cards
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON deleted_cards TO authenticated;

-- Battles: users can read and write their own battles
DROP POLICY IF EXISTS "Users can view own battles" ON battles;
CREATE POLICY "Users can view own battles" ON battles
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own battles" ON battles;
CREATE POLICY "Users can insert own battles" ON battles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Enable realtime for profiles and cards (skip when already added)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'profiles'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE profiles;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'cards'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE cards;
  END IF;
END $$;

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'email');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Storage bucket for card photos (public read by link, each user writes only own folder)
INSERT INTO storage.buckets (id, name, public)
VALUES ('card-art', 'card-art', true)
ON CONFLICT (id) DO NOTHING;

-- Listing and API reads are owner-only. A direct public photo link still opens
-- the image, because the bucket is public.
DROP POLICY IF EXISTS "Card art is publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "Users can read own card art" ON storage.objects;
CREATE POLICY "Users can read own card art" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'card-art'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Users can upload card art" ON storage.objects;
CREATE POLICY "Users can upload card art" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'card-art'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Users can update own card art" ON storage.objects;
CREATE POLICY "Users can update own card art" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'card-art'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  ) WITH CHECK (
    bucket_id = 'card-art'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Users can delete own card art" ON storage.objects;
CREATE POLICY "Users can delete own card art" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'card-art'
    AND (auth.uid())::text = (storage.foldername(name))[1]
  );

-- Account progress sync. Both phones send their local copy; the function keeps
-- the larger counter and the active streak from the newer copy, then returns
-- the merged row to the caller.
CREATE OR REPLACE FUNCTION public.merge_profile_stats(p_stats JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  cur JSONB;
  merged JSONB;
  local_at BIGINT := COALESCE((p_stats->>'at')::BIGINT, 0);
  cloud_at BIGINT;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;
  INSERT INTO public.profiles (id) VALUES (uid) ON CONFLICT (id) DO NOTHING;
  SELECT stats INTO cur FROM public.profiles WHERE id = uid FOR UPDATE;
  cur := COALESCE(cur, '{}'::JSONB);
  cloud_at := COALESCE((cur->>'at')::BIGINT, 0);
  merged := jsonb_build_object(
    'xp', GREATEST(COALESCE((cur->>'xp')::INT, 0), COALESCE((p_stats->>'xp')::INT, 0)),
    'wins', GREATEST(COALESCE((cur->>'wins')::INT, 0), COALESCE((p_stats->>'wins')::INT, 0)),
    'losses', GREATEST(COALESCE((cur->>'losses')::INT, 0), COALESCE((p_stats->>'losses')::INT, 0)),
    'battles', GREATEST(COALESCE((cur->>'battles')::INT, 0), COALESCE((p_stats->>'battles')::INT, 0)),
    'bestStreak', GREATEST(COALESCE((cur->>'bestStreak')::INT, 0), COALESCE((p_stats->>'bestStreak')::INT, 0)),
    'lastPackDate', GREATEST(COALESCE(cur->>'lastPackDate', ''), COALESCE(p_stats->>'lastPackDate', '')),
    'streak', CASE WHEN local_at >= cloud_at THEN COALESCE((p_stats->>'streak')::INT, 0) ELSE COALESCE((cur->>'streak')::INT, 0) END,
    'at', GREATEST(local_at, cloud_at)
  );
  UPDATE public.profiles
     SET stats = merged,
         xp = (merged->>'xp')::INT
   WHERE id = uid;
  RETURN merged;
END;
$$;
REVOKE ALL ON FUNCTION public.merge_profile_stats(JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.merge_profile_stats(JSONB) TO authenticated;

-- Online friend battles: a room is created by the host, joined by code, then
-- both players store moves and the result for each other to read.
CREATE TABLE IF NOT EXISTS battle_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  host_name TEXT,
  host_card JSONB NOT NULL,
  guest_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  guest_name TEXT,
  guest_card JSONB,
  status TEXT NOT NULL DEFAULT 'waiting',
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE battle_rooms ENABLE ROW LEVEL SECURITY;

-- Only the host and the guest can read a room. A waiting room is visible to
-- the host only; the guest joins with the code through join_battle_room().
DROP POLICY IF EXISTS battle_rooms_select_authenticated ON battle_rooms;
DROP POLICY IF EXISTS battle_rooms_select_participant ON battle_rooms;
CREATE POLICY battle_rooms_select_participant ON battle_rooms
  FOR SELECT TO authenticated
  USING (auth.uid() = host_id OR auth.uid() = guest_id);

DROP POLICY IF EXISTS battle_rooms_insert_host ON battle_rooms;
CREATE POLICY battle_rooms_insert_host ON battle_rooms
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = host_id);

DROP POLICY IF EXISTS battle_rooms_update_participant ON battle_rooms;
CREATE POLICY battle_rooms_update_participant ON battle_rooms
  FOR UPDATE TO authenticated
  USING (auth.uid() = host_id OR auth.uid() = guest_id)
  WITH CHECK (auth.uid() = host_id OR auth.uid() = guest_id);

DROP POLICY IF EXISTS battle_rooms_delete_host ON battle_rooms;
CREATE POLICY battle_rooms_delete_host ON battle_rooms
  FOR DELETE TO authenticated USING (auth.uid() = host_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON battle_rooms TO authenticated;

-- Join a waiting room with its code. Runs as the function owner, so no user
-- needs to list or read rooms they are not part of.
CREATE OR REPLACE FUNCTION public.join_battle_room(
  p_code TEXT,
  p_guest_name TEXT,
  p_guest_card JSONB
)
RETURNS public.battle_rooms
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  r public.battle_rooms;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;
  SELECT * INTO r FROM public.battle_rooms
   WHERE code = upper(trim(p_code)) AND status = 'waiting' AND guest_id IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Room not found. Check the code.';
  END IF;
  IF r.host_id = uid THEN
    RAISE EXCEPTION 'That is your own room. Share the code with a friend.';
  END IF;
  UPDATE public.battle_rooms
     SET guest_id = uid,
         guest_name = p_guest_name,
         guest_card = p_guest_card,
         status = 'ready',
         updated_at = NOW()
   WHERE id = r.id
   RETURNING * INTO r;
  RETURN r;
END;
$$;
REVOKE ALL ON FUNCTION public.join_battle_room(TEXT, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_battle_room(TEXT, TEXT, JSONB) TO authenticated;

-- Remove old rooms: waiting rooms after one day, finished rooms after one week.
CREATE OR REPLACE FUNCTION public.cleanup_old_battle_rooms()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;
  DELETE FROM public.battle_rooms
   WHERE (status = 'waiting' AND created_at < NOW() - INTERVAL '1 day')
      OR (status = 'done' AND updated_at < NOW() - INTERVAL '7 days');
END;
$$;
REVOKE ALL ON FUNCTION public.cleanup_old_battle_rooms() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_old_battle_rooms() TO authenticated;

-- Delete the signed-in account and all of its data.
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  uid UUID := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first.';
  END IF;
  DELETE FROM storage.objects
   WHERE bucket_id = 'card-art'
     AND (storage.foldername(name))[1] = uid::TEXT;
  DELETE FROM public.battle_rooms WHERE host_id = uid OR guest_id = uid;
  DELETE FROM public.cards WHERE user_id = uid;
  DELETE FROM public.deleted_cards WHERE user_id = uid;
  DELETE FROM public.battles WHERE user_id = uid;
  DELETE FROM public.profiles WHERE id = uid;
  DELETE FROM auth.users WHERE id = uid;
END;
$$;
REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;
