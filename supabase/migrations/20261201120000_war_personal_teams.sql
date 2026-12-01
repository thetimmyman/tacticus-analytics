-- target-db: general
-- War Room personal teams: a member's own offense and defense teams, and an
-- ordered defence line of up to five defence teams. Rows belong to one account
-- and are readable and writable only by it; there is no guild read path.
-- Rollback: supabase/snippets/20261201120000_rollback_war_personal_teams.sql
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

CREATE TABLE IF NOT EXISTS public.war_personal_teams (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  side          text NOT NULL,
  name          text NOT NULL,
  -- Lower is more urgent; NULL sorts after real priorities.
  priority      smallint,
  notes         text,
  heroes        jsonb NOT NULL,
  -- 1..5 places a defence team on the member's defence line; NULL = not on it.
  line_position smallint,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT war_personal_teams_side_check
    CHECK (side IN ('offense', 'defense')),
  CONSTRAINT war_personal_teams_name_check
    CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 80),
  CONSTRAINT war_personal_teams_priority_check
    CHECK (priority IS NULL OR priority BETWEEN 1 AND 99),
  CONSTRAINT war_personal_teams_notes_check
    CHECK (notes IS NULL OR char_length(notes) <= 500),
  CONSTRAINT war_personal_teams_heroes_check
    CHECK (jsonb_typeof(heroes) = 'array'
           AND jsonb_array_length(heroes) BETWEEN 1 AND 15),
  CONSTRAINT war_personal_teams_line_position_check
    CHECK (line_position IS NULL
           OR (side = 'defense' AND line_position BETWEEN 1 AND 5)),
  -- Checked at the end of a statement so one UPDATE can reorder the line.
  CONSTRAINT war_personal_teams_line_position_key
    UNIQUE (user_id, line_position) DEFERRABLE INITIALLY IMMEDIATE
);

COMMENT ON TABLE public.war_personal_teams IS
  'A member''s own War Room teams and defence line. Own rows only; never guild-scoped or readable by anyone else.';
COMMENT ON COLUMN public.war_personal_teams.heroes IS
  'Array of {unitId, role}; role is core, flex or mow. 1 to 15 entries, no repeated unitId; element shape is enforced by trigger.';
COMMENT ON COLUMN public.war_personal_teams.line_position IS
  '1..5 = place on the defence line (defence teams only); NULL = not on the line.';

-- Case-insensitive unique name per member and side. Its leading column also
-- serves the user_id foreign key.
CREATE UNIQUE INDEX IF NOT EXISTS idx_war_personal_teams_user_side_name
  ON public.war_personal_teams (user_id, side, lower(name));

-- A CHECK cannot inspect JSONB elements or count rows, so this trigger holds
-- the element shape, the per-side cap and the immutable columns.
CREATE OR REPLACE FUNCTION public.war_personal_teams_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_entry jsonb;
  v_unit text;
  v_role text;
  v_seen text[] := ARRAY[]::text[];
  v_cores integer := 0;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.side IS DISTINCT FROM OLD.side
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'war_personal_teams: user_id, side and created_at are immutable'
        USING ERRCODE = '42501';
    END IF;
    NEW.updated_at := now();
  ELSIF (
    SELECT count(*) FROM public.war_personal_teams AS existing
     WHERE existing.user_id = NEW.user_id AND existing.side = NEW.side
  ) >= 20 THEN
    RAISE EXCEPTION 'war_personal_teams: at most 20 teams per side'
      USING ERRCODE = '23514';
  END IF;

  FOR v_entry IN SELECT jsonb_array_elements(NEW.heroes) LOOP
    IF jsonb_typeof(v_entry) <> 'object'
       OR jsonb_typeof(v_entry -> 'unitId') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_entry -> 'role') IS DISTINCT FROM 'string' THEN
      RAISE EXCEPTION 'war_personal_teams.heroes entries must be {unitId, role}'
        USING ERRCODE = '22023';
    END IF;

    v_unit := v_entry ->> 'unitId';
    v_role := v_entry ->> 'role';

    IF char_length(btrim(v_unit)) = 0 OR char_length(v_unit) > 128 THEN
      RAISE EXCEPTION 'war_personal_teams.heroes entry has an invalid unitId'
        USING ERRCODE = '22023';
    END IF;
    IF v_role NOT IN ('core', 'flex', 'mow') THEN
      RAISE EXCEPTION 'war_personal_teams.heroes role must be core, flex or mow'
        USING ERRCODE = '22023';
    END IF;
    IF v_unit = ANY (v_seen) THEN
      RAISE EXCEPTION 'war_personal_teams.heroes repeats a unitId'
        USING ERRCODE = '22023';
    END IF;
    IF v_role = 'core' THEN
      v_cores := v_cores + 1;
      IF v_cores > 5 THEN
        RAISE EXCEPTION 'war_personal_teams.heroes allows at most five core heroes'
          USING ERRCODE = '22023';
      END IF;
    END IF;

    v_seen := array_append(v_seen, v_unit);
  END LOOP;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.war_personal_teams_guard() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_war_personal_teams_guard
  ON public.war_personal_teams;
CREATE TRIGGER trg_war_personal_teams_guard
  BEFORE INSERT OR UPDATE ON public.war_personal_teams
  FOR EACH ROW
  EXECUTE FUNCTION public.war_personal_teams_guard();

ALTER TABLE public.war_personal_teams ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS war_personal_teams_own_select ON public.war_personal_teams;
CREATE POLICY war_personal_teams_own_select
  ON public.war_personal_teams
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS war_personal_teams_own_insert ON public.war_personal_teams;
CREATE POLICY war_personal_teams_own_insert
  ON public.war_personal_teams
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS war_personal_teams_own_update ON public.war_personal_teams;
CREATE POLICY war_personal_teams_own_update
  ON public.war_personal_teams
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS war_personal_teams_own_delete ON public.war_personal_teams;
CREATE POLICY war_personal_teams_own_delete
  ON public.war_personal_teams
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

REVOKE ALL ON TABLE public.war_personal_teams FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.war_personal_teams TO authenticated;
GRANT ALL ON public.war_personal_teams TO service_role;

-- Replaces the whole defence line in one statement, so a reorder is never
-- seen half-applied. The owner always comes from the session, never an
-- argument; row policies apply because the function runs as the caller.
CREATE OR REPLACE FUNCTION public.set_war_personal_defence_line(
  p_team_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user uuid := (SELECT auth.uid());
  v_ids uuid[] := COALESCE(p_team_ids, ARRAY[]::uuid[]);
  v_owned integer;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING ERRCODE = '42501';
  END IF;
  IF cardinality(v_ids) > 5 THEN
    RAISE EXCEPTION 'a defence line holds at most five teams'
      USING ERRCODE = '22023';
  END IF;
  IF cardinality(v_ids) <> (SELECT count(DISTINCT t) FROM unnest(v_ids) AS t) THEN
    RAISE EXCEPTION 'a team can be on the defence line once'
      USING ERRCODE = '22023';
  END IF;

  SELECT count(*)::integer INTO v_owned
    FROM public.war_personal_teams
   WHERE user_id = v_user AND side = 'defense' AND id = ANY (v_ids);
  IF v_owned <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'defence team not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.war_personal_teams
     SET line_position = NULL
   WHERE user_id = v_user
     AND line_position IS NOT NULL
     AND id <> ALL (v_ids);

  UPDATE public.war_personal_teams AS team
     SET line_position = placed.position::smallint
    FROM unnest(v_ids) WITH ORDINALITY AS placed(id, position)
   WHERE team.id = placed.id
     AND team.user_id = v_user
     AND team.line_position IS DISTINCT FROM placed.position::smallint;
END;
$$;

REVOKE ALL ON FUNCTION public.set_war_personal_defence_line(uuid[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_war_personal_defence_line(uuid[])
  TO authenticated, service_role;

DO $verify$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class
           WHERE oid = 'public.war_personal_teams'::regclass) THEN
    RAISE EXCEPTION 'war_personal_teams must enable row level security';
  END IF;
  IF has_table_privilege('anon', 'public.war_personal_teams', 'SELECT')
     OR has_table_privilege('anon', 'public.war_personal_teams', 'INSERT') THEN
    RAISE EXCEPTION 'war_personal_teams must not be reachable by anon';
  END IF;
  IF (SELECT count(*) FROM pg_policy
       WHERE polrelid = 'public.war_personal_teams'::regclass) <> 4 THEN
    RAISE EXCEPTION 'war_personal_teams expects exactly four own-row policies';
  END IF;
END;
$verify$;

INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES ('20261201120000', 'war_personal_teams')
ON CONFLICT (version) DO NOTHING;

NOTIFY pgrst, 'reload schema';

COMMIT;
