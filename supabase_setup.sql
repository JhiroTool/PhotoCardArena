-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Profiles table: stores user profile data
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT,
  avatar_url TEXT,
  xp INTEGER DEFAULT 0,
  level INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Cards table: stores user's photo cards
-- Matches the live database: id is a UUID and the full card lives in data (JSONB object).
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

-- Battles table: stores battle results
CREATE TABLE IF NOT EXISTS battles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  card_a_id TEXT,
  card_b_id TEXT,
  winner_id TEXT,
  round INTEGER DEFAULT 0,
  outcome TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE battles ENABLE ROW LEVEL SECURITY;

-- Remove older public read policies so users only see their own data
DROP POLICY IF EXISTS "Cards are viewable by everyone" ON cards;
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON profiles;

-- Profiles RLS: users can read/write their own profile
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON profiles;
CREATE POLICY "Users can insert own profile" ON profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

-- Cards RLS: users can read/write their own cards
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

-- Battles RLS: users can read/write their own battles
DROP POLICY IF EXISTS "Users can view own battles" ON battles;
CREATE POLICY "Users can view own battles" ON battles
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own battles" ON battles;
CREATE POLICY "Users can insert own battles" ON battles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Enable realtime for profiles and cards
ALTER PUBLICATION supabase_realtime ADD TABLE profiles;
ALTER PUBLICATION supabase_realtime ADD TABLE cards;

-- Function to set updated_at timestamp
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'email');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Storage bucket for card photos (public read, each user writes only own folder)
INSERT INTO storage.buckets (id, name, public)
VALUES ('card-art', 'card-art', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Card art is publicly readable" ON storage.objects;
CREATE POLICY "Card art is publicly readable" ON storage.objects
  FOR SELECT USING (bucket_id = 'card-art');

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

-- Online friend battles: a room is created by the host, joined by code, then
-- the host stores the battle result for both players to read.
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

DROP POLICY IF EXISTS battle_rooms_select_authenticated ON battle_rooms;
CREATE POLICY battle_rooms_select_authenticated ON battle_rooms
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS battle_rooms_insert_host ON battle_rooms;
CREATE POLICY battle_rooms_insert_host ON battle_rooms
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = host_id);

DROP POLICY IF EXISTS battle_rooms_update_participant ON battle_rooms;
CREATE POLICY battle_rooms_update_participant ON battle_rooms
  FOR UPDATE TO authenticated
  USING (auth.uid() = host_id OR auth.uid() = guest_id OR guest_id IS NULL)
  WITH CHECK (auth.uid() = host_id OR auth.uid() = guest_id);

DROP POLICY IF EXISTS battle_rooms_delete_host ON battle_rooms;
CREATE POLICY battle_rooms_delete_host ON battle_rooms
  FOR DELETE TO authenticated USING (auth.uid() = host_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON battle_rooms TO authenticated;
