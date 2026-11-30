-- target-db: general
-- War Room: nullable "Use against" line on shared guild teams (max 200 chars,
-- matching app/api/guild-war/war-room/route.ts). Existing grants and RLS cover it.
-- Rollback: deploy the previous image, then DROP CONSTRAINT
-- guild_war_meta_teams_use_against_length and DROP COLUMN use_against.

BEGIN;

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION
      'This migration targets the General database only; refusing to run on %',
      current_database();
  END IF;
END;
$guard$;

SET LOCAL lock_timeout = '5s';

ALTER TABLE public.guild_war_meta_teams
  ADD COLUMN IF NOT EXISTS use_against text;

-- NOT VALID: the column was just added, so every existing row is NULL.
ALTER TABLE public.guild_war_meta_teams
  DROP CONSTRAINT IF EXISTS guild_war_meta_teams_use_against_length;
ALTER TABLE public.guild_war_meta_teams
  ADD CONSTRAINT guild_war_meta_teams_use_against_length
  CHECK (use_against IS NULL OR char_length(use_against) <= 200) NOT VALID;

COMMENT ON COLUMN public.guild_war_meta_teams.use_against IS
  'Free text: which enemy teams this comp is meant to attack or hold against. Shown as the "Use against" column in the War Room. NULL = not set.';

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261130060000', 'war_room_meta_team_use_against')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
