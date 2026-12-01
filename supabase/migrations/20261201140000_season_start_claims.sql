-- target-db: general
-- Season start claims: at the start of a Guild Raid season each member picks
-- one of the opening (Uncommon, Rare, Epic) bosses so the guild does not
-- double up. One row is one claimed boss slot. Guild members read their own
-- guild's claims; a member adds and removes their own claim; officers and
-- leaders also assign and clear any current member of their guild.
-- Membership comes from public._pm_caller_policy_rows(), the same helper the
-- shared War Room team policies use.
-- Rollback: supabase/snippets/20261201140000_rollback_season_start_claims.sql
-- (additive; safe to leave applied if the application change is reverted).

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
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.season_start_claims (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_code      text NOT NULL,
  season          integer NOT NULL,
  -- 1 Uncommon, 2 Rare, 3 Epic; set is zero based; encounter 0 is the boss.
  tier            smallint NOT NULL,
  set_index       smallint NOT NULL,
  encounter_index smallint NOT NULL DEFAULT 0,
  -- The member the slot is for: their game player id within the guild.
  player_id       text NOT NULL,
  -- Who made the claim: the member, or the officer who assigned it.
  claimed_by      uuid NOT NULL DEFAULT auth.uid()
                    REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT season_start_claims_guild_check
    CHECK (guild_code = btrim(guild_code) AND char_length(guild_code) BETWEEN 1 AND 64),
  CONSTRAINT season_start_claims_season_check CHECK (season > 0),
  CONSTRAINT season_start_claims_tier_check CHECK (tier BETWEEN 1 AND 3),
  CONSTRAINT season_start_claims_set_check CHECK (set_index BETWEEN 0 AND 4),
  CONSTRAINT season_start_claims_encounter_check
    CHECK (encounter_index BETWEEN 0 AND 2),
  CONSTRAINT season_start_claims_player_check
    CHECK (player_id = btrim(player_id) AND char_length(player_id) BETWEEN 1 AND 128),
  -- A boss slot has one claimant, and a member holds one slot per season.
  CONSTRAINT season_start_claims_slot_key
    UNIQUE (guild_code, season, tier, set_index, encounter_index),
  CONSTRAINT season_start_claims_player_key
    UNIQUE (guild_code, season, player_id)
);

COMMENT ON TABLE public.season_start_claims IS
  'Season start board: one claimed opening boss slot per row. Readable by the guild; written by the member for themselves, or by an officer or leader of that guild.';

-- The claimed_by foreign key needs its own leading-column index.
CREATE INDEX IF NOT EXISTS idx_season_start_claims_claimed_by
  ON public.season_start_claims (claimed_by);

ALTER TABLE public.season_start_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS season_start_claims_guild_read ON public.season_start_claims;
CREATE POLICY season_start_claims_guild_read
  ON public.season_start_claims
  FOR SELECT TO authenticated
  USING (
    guild_code IN (
      SELECT pm.guild_code
      FROM public._pm_caller_policy_rows() AS pm
      WHERE pm.is_current = true
        AND pm.guild_code IS NOT NULL
    )
  );

-- A member claims for themselves; an officer or leader of the guild may claim
-- for any player id in it (the API checks the id against the current roster;
-- policies here never read player_mapping directly). claimed_by must be the
-- caller either way.
DROP POLICY IF EXISTS season_start_claims_insert ON public.season_start_claims;
CREATE POLICY season_start_claims_insert
  ON public.season_start_claims
  FOR INSERT TO authenticated
  WITH CHECK (
    claimed_by = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public._pm_caller_policy_rows() AS pm
      WHERE pm.is_current = true
        AND pm.guild_code = season_start_claims.guild_code
        AND (
          pm.player_id = season_start_claims.player_id
          OR lower(pm.role::text) IN ('officer', 'leader')
        )
    )
  );

-- A member removes their own claim; an officer or leader clears any claim in
-- their guild. There is no UPDATE: moving to another slot is a delete and an
-- insert, so the slot and member keys are always re-checked.
DROP POLICY IF EXISTS season_start_claims_delete ON public.season_start_claims;
CREATE POLICY season_start_claims_delete
  ON public.season_start_claims
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public._pm_caller_policy_rows() AS pm
      WHERE pm.is_current = true
        AND pm.guild_code = season_start_claims.guild_code
        AND (
          pm.player_id = season_start_claims.player_id
          OR lower(pm.role::text) IN ('officer', 'leader')
        )
    )
  );

REVOKE ALL ON TABLE public.season_start_claims FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.season_start_claims TO authenticated;
GRANT ALL ON public.season_start_claims TO service_role;

DO $verify$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class
           WHERE oid = 'public.season_start_claims'::regclass) THEN
    RAISE EXCEPTION 'season_start_claims must enable row level security';
  END IF;
  IF has_table_privilege('anon', 'public.season_start_claims', 'SELECT')
     OR has_table_privilege('anon', 'public.season_start_claims', 'INSERT') THEN
    RAISE EXCEPTION 'season_start_claims must not be reachable by anon';
  END IF;
  IF (SELECT count(*) FROM pg_policy
       WHERE polrelid = 'public.season_start_claims'::regclass) <> 3 THEN
    RAISE EXCEPTION 'season_start_claims expects exactly three policies';
  END IF;
END;
$verify$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261201140000', 'season_start_claims')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
