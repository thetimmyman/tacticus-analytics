-- target-db: general
-- Saved custom teams: named custom raid line-ups (core, secondary and tertiary
-- heroes) a member builds on the Guild Meta Tracker and wants to reload later.
-- Rows belong to one account and are readable and writable only by it; there
-- is no guild read path.
-- Rollback: supabase/snippets/20261201130000_rollback_saved_custom_teams.sql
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

CREATE TABLE IF NOT EXISTS public.saved_custom_teams (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  heroes     jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT saved_custom_teams_name_check
    CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 80),
  CONSTRAINT saved_custom_teams_heroes_check
    CHECK (jsonb_typeof(heroes) = 'array'
           AND jsonb_array_length(heroes) BETWEEN 1 AND 15)
);

COMMENT ON TABLE public.saved_custom_teams IS
  'A member''s own named custom raid line-ups. Own rows only; never guild-scoped or readable by anyone else.';
COMMENT ON COLUMN public.saved_custom_teams.heroes IS
  'Array of {unitId, tier}; tier is core, secondary or tertiary. 1 to 15 entries, no repeated unitId; element shape is enforced by trigger.';

-- Case-insensitive unique name per member. Its leading column also serves the
-- user_id foreign key.
CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_custom_teams_user_name
  ON public.saved_custom_teams (user_id, lower(name));

-- A CHECK cannot inspect JSONB elements or count rows, so this trigger holds
-- the element shape, the per-member cap and the immutable columns.
CREATE OR REPLACE FUNCTION public.saved_custom_teams_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_entry jsonb;
  v_unit text;
  v_seen text[] := ARRAY[]::text[];
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'saved_custom_teams: user_id and created_at are immutable'
        USING ERRCODE = '42501';
    END IF;
    NEW.updated_at := now();
  ELSIF (
    SELECT count(*) FROM public.saved_custom_teams AS existing
     WHERE existing.user_id = NEW.user_id
  ) >= 30 THEN
    RAISE EXCEPTION 'saved_custom_teams: at most 30 saved teams per member'
      USING ERRCODE = '23514';
  END IF;

  FOR v_entry IN SELECT jsonb_array_elements(NEW.heroes) LOOP
    IF jsonb_typeof(v_entry) <> 'object'
       OR jsonb_typeof(v_entry -> 'unitId') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_entry -> 'tier') IS DISTINCT FROM 'string' THEN
      RAISE EXCEPTION 'saved_custom_teams.heroes entries must be {unitId, tier}'
        USING ERRCODE = '22023';
    END IF;

    v_unit := v_entry ->> 'unitId';

    IF char_length(btrim(v_unit)) = 0 OR char_length(v_unit) > 128 THEN
      RAISE EXCEPTION 'saved_custom_teams.heroes entry has an invalid unitId'
        USING ERRCODE = '22023';
    END IF;
    IF (v_entry ->> 'tier') NOT IN ('core', 'secondary', 'tertiary') THEN
      RAISE EXCEPTION 'saved_custom_teams.heroes tier must be core, secondary or tertiary'
        USING ERRCODE = '22023';
    END IF;
    IF v_unit = ANY (v_seen) THEN
      RAISE EXCEPTION 'saved_custom_teams.heroes repeats a unitId'
        USING ERRCODE = '22023';
    END IF;

    v_seen := array_append(v_seen, v_unit);
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.saved_custom_teams_guard() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_saved_custom_teams_guard
  ON public.saved_custom_teams;
CREATE TRIGGER trg_saved_custom_teams_guard
  BEFORE INSERT OR UPDATE ON public.saved_custom_teams
  FOR EACH ROW
  EXECUTE FUNCTION public.saved_custom_teams_guard();

ALTER TABLE public.saved_custom_teams ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saved_custom_teams_own_select ON public.saved_custom_teams;
CREATE POLICY saved_custom_teams_own_select
  ON public.saved_custom_teams
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS saved_custom_teams_own_insert ON public.saved_custom_teams;
CREATE POLICY saved_custom_teams_own_insert
  ON public.saved_custom_teams
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS saved_custom_teams_own_update ON public.saved_custom_teams;
CREATE POLICY saved_custom_teams_own_update
  ON public.saved_custom_teams
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS saved_custom_teams_own_delete ON public.saved_custom_teams;
CREATE POLICY saved_custom_teams_own_delete
  ON public.saved_custom_teams
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.saved_custom_teams FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.saved_custom_teams TO authenticated;
GRANT ALL ON public.saved_custom_teams TO service_role;

DO $verify$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class
           WHERE oid = 'public.saved_custom_teams'::regclass) THEN
    RAISE EXCEPTION 'saved_custom_teams must enable row level security';
  END IF;
  IF has_table_privilege('anon', 'public.saved_custom_teams', 'SELECT')
     OR has_table_privilege('anon', 'public.saved_custom_teams', 'INSERT') THEN
    RAISE EXCEPTION 'saved_custom_teams must not be reachable by anon';
  END IF;
  IF (SELECT count(*) FROM pg_policy
       WHERE polrelid = 'public.saved_custom_teams'::regclass) <> 4 THEN
    RAISE EXCEPTION 'saved_custom_teams expects exactly four own-row policies';
  END IF;
END;
$verify$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261201130000', 'saved_custom_teams')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
