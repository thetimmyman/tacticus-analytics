-- target-db: general
-- Guarded recovery procedure for 20261125180000_seed_missing_hero_mappings.sql.
--
-- WARNING: Never execute an unconditional DELETE against public.hero_mappings.
-- public.player_roster.hero_mapping_id references public.hero_mappings(id) with
-- ON DELETE CASCADE, so deleting a referenced mapping deletes player roster rows.
-- Deleting and later re-inserting a mapping also changes its serial id.
--
-- Respect the completed forward rollout and its pre-rollout backup evidence.
-- Any future production correction requires its own applicability check before
-- writing and a readback check afterward.
--
-- ============================================================================
-- STEP 1: READ-ONLY APPLICABILITY & DIFF CHECK (run before any write)
-- ============================================================================
-- 1a) Inspect the five targeted unit_ids, their current fields, timestamps,
--     and dependent player_roster row counts:
--
--   SELECT
--     hm.id,
--     hm.unit_id,
--     hm.display_name,
--     hm.category,
--     hm.game_id,
--     hm.created_at,
--     hm.updated_at,
--     COUNT(pr.id) AS dependent_roster_rows
--   FROM public.hero_mappings AS hm
--   LEFT JOIN public.player_roster AS pr
--     ON pr.hero_mapping_id = hm.id
--   WHERE hm.unit_id IN (
--     'orksWeirdboy',
--     'lostaBile',
--     'lostaFearmonger',
--     'custoDreadnought',
--     'astarEradicator'
--   )
--   GROUP BY hm.id
--   ORDER BY hm.unit_id;
--
-- 1b) Confirm all foreign keys referencing public.hero_mappings (the guarded
--     transaction below refuses if any additional FK exists):
--
--   SELECT
--     con.conname,
--     con.conrelid::regclass AS referencing_table,
--     pg_catalog.pg_get_constraintdef(con.oid) AS definition
--   FROM pg_catalog.pg_constraint AS con
--   WHERE con.contype = 'f'
--     AND con.confrelid = 'public.hero_mappings'::regclass
--   ORDER BY con.conname;
--
-- 1c) Compare the live rows above against the pre-rollout backup/snapshot to
--     confirm exactly what the forward migration changed:
--     - Seeded rows (orksWeirdboy, lostaBile, lostaFearmonger, custoDreadnought):
--       only unit_ids that were ABSENT in the pre-rollout backup were inserted
--       by the migration (existing rows were preserved by ON CONFLICT DO NOTHING).
--       Pre-existing mappings MUST stay omitted from the inserted list so their
--       stable ids are never disturbed.
--     - Referenced rows: any mapping with dependent_roster_rows > 0 (whether
--       pre-existing or written after the forward migration) MUST be preserved
--       with its stable id; the transaction below enforces this unconditionally.
--     - astarEradicator.game_id: set revert to 'true' ONLY if pre-rollout backup
--       confirms game_id was NULL before the migration and the migration set it
--       to 'nubari'. Otherwise set revert to 'false'.
--
-- ============================================================================
-- STEP 2: GUARDED RECOVERY TRANSACTION
-- ============================================================================
-- After completing Step 1, confirm both provenance parameters in your psql
-- session, execute this file, then reset both parameters:
--
--   SET app.hero_catalog_rollback_inserted_unit_ids = 'lostaFearmonger'; -- or 'none'
--   SET app.hero_catalog_rollback_revert_astar_game_id = 'false';        -- 'true' or 'false'
--   \i supabase/snippets/20261125180000_rollback_seed_missing_hero_mappings.sql
--   RESET app.hero_catalog_rollback_inserted_unit_ids;
--   RESET app.hero_catalog_rollback_revert_astar_game_id;
--
-- The transaction below fails closed if either parameter is unset, rejects any
-- unit_id outside this migration, refuses if unexpected foreign keys reference
-- public.hero_mappings, holds SHARE MODE on public.player_roster while locking
-- candidate hero_mappings rows FOR UPDATE, and preserves every referenced
-- mapping and its stable id.
--
-- ============================================================================
-- STEP 3: POST-ACTION READBACK (run after COMMIT)
-- ============================================================================
-- Re-run query 1a above and verify:
--   1. Every pre-existing mapping and every referenced mapping retained its
--      exact prior hero_mappings.id and unchanged dependent_roster_rows count.
--   2. Only unreferenced unit_ids confirmed as newly inserted were removed.
--   3. astarEradicator.game_id matches the intended target value.
--   4. If any seeded mapping was preserved because roster rows reference it,
--      leave the migration recorded in supabase_migrations.schema_migrations
--      (do not delete the ledger row while live roster rows depend on the
--      seeded mapping).

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

DO $guard$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION
      'This recovery targets the General database (postgres); refusing to run on %',
      current_database();
  END IF;
END;
$guard$;

DO $recover$
DECLARE
  v_raw_inserted text := NULLIF(
    btrim(COALESCE(current_setting('app.hero_catalog_rollback_inserted_unit_ids', true), '')),
    ''
  );
  v_raw_revert_astar text := NULLIF(
    lower(btrim(COALESCE(current_setting('app.hero_catalog_rollback_revert_astar_game_id', true), ''))),
    ''
  );
  v_allowed_seeded constant text[] := ARRAY[
    'orksWeirdboy',
    'lostaBile',
    'lostaFearmonger',
    'custoDreadnought'
  ];
  v_confirmed_inserted text[] := ARRAY[]::text[];
  v_unknown_units text[];
  v_unexpected_fks text[];
  v_preserved_referenced text[] := ARRAY[]::text[];
  v_deleted_unreferenced text[] := ARRAY[]::text[];
  v_reverted_astar integer := 0;
  v_roster_before bigint;
  v_roster_after bigint;
BEGIN
  -- Fail closed until the operator confirms Step 1 applicability findings.
  IF v_raw_inserted IS NULL THEN
    RAISE EXCEPTION
      'Set app.hero_catalog_rollback_inserted_unit_ids to a comma-separated subset of '
      '(orksWeirdboy,lostaBile,lostaFearmonger,custoDreadnought) confirmed absent in the '
      'pre-rollout backup, or ''none'' to delete no mappings.';
  END IF;

  IF v_raw_revert_astar IS NULL OR v_raw_revert_astar NOT IN ('true', 'false') THEN
    RAISE EXCEPTION
      'Set app.hero_catalog_rollback_revert_astar_game_id to ''true'' (only if pre-rollout '
      'backup confirmed astarEradicator.game_id was NULL) or ''false''.';
  END IF;

  IF lower(v_raw_inserted) <> 'none' THEN
    SELECT ARRAY(
      SELECT DISTINCT btrim(u)
      FROM unnest(string_to_array(v_raw_inserted, ',')) AS u
      WHERE btrim(u) <> ''
      ORDER BY 1
    ) INTO v_confirmed_inserted;

    SELECT ARRAY(
      SELECT u
      FROM unnest(v_confirmed_inserted) AS u
      WHERE NOT (u = ANY (v_allowed_seeded))
      ORDER BY u
    ) INTO v_unknown_units;

    IF COALESCE(array_length(v_unknown_units, 1), 0) > 0 THEN
      RAISE EXCEPTION
        'Refusing unknown unit_id(s) outside migration scope: %',
        array_to_string(v_unknown_units, ', ');
    END IF;
  END IF;

  -- Refuse if another referencing FK was introduced after this procedure was authored.
  SELECT ARRAY(
    SELECT con.conname || ' (' || con.conrelid::regclass::text || ')'
    FROM pg_catalog.pg_constraint AS con
    WHERE con.contype = 'f'
      AND con.confrelid = 'public.hero_mappings'::regclass
      AND con.conname <> 'player_roster_hero_mapping_id_fkey'
    ORDER BY con.conname
  ) INTO v_unexpected_fks;

  IF COALESCE(array_length(v_unexpected_fks, 1), 0) > 0 THEN
    RAISE EXCEPTION
      'Refusing recovery because unexpected foreign key(s) reference public.hero_mappings: %',
      array_to_string(v_unexpected_fks, ', ');
  END IF;

  -- Prevent concurrent player_roster writes from attaching new references to a
  -- candidate mapping between the reference check and deletion.
  LOCK TABLE public.player_roster IN SHARE MODE;

  -- player_roster forces row level security. The reference checks below must see
  -- every roster row, otherwise a blinded check would let the ON DELETE CASCADE
  -- foreign key remove roster rows. Require a role that bypasses RLS.
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles AS r
    WHERE r.rolname = current_user AND (r.rolsuper OR r.rolbypassrls)
  ) THEN
    RAISE EXCEPTION
      'Refusing recovery: run as a superuser or BYPASSRLS role so roster references are fully visible';
  END IF;
  SELECT count(*) INTO v_roster_before FROM public.player_roster;

  -- Lock candidate mappings in deterministic order before inspecting references.
  PERFORM hm.id
  FROM public.hero_mappings AS hm
  WHERE hm.unit_id = ANY (v_confirmed_inserted)
     OR hm.unit_id = 'astarEradicator'
  ORDER BY hm.id
  FOR UPDATE;

  -- Record confirmed-inserted mappings that are now referenced and must survive.
  SELECT COALESCE(
    ARRAY(
      SELECT hm.unit_id || '#' || hm.id::text
      FROM public.hero_mappings AS hm
      WHERE hm.unit_id = ANY (v_confirmed_inserted)
        AND EXISTS (
          SELECT 1
          FROM public.player_roster AS pr
          WHERE pr.hero_mapping_id = hm.id
        )
      ORDER BY hm.unit_id
    ),
    ARRAY[]::text[]
  ) INTO v_preserved_referenced;

  -- Delete ONLY confirmed-inserted mappings that have zero dependent roster rows.
  WITH deleted AS (
    DELETE FROM public.hero_mappings AS hm
    WHERE hm.unit_id = ANY (v_confirmed_inserted)
      AND NOT EXISTS (
        SELECT 1
        FROM public.player_roster AS pr
        WHERE pr.hero_mapping_id = hm.id
      )
    RETURNING hm.unit_id || '#' || hm.id::text AS label
  )
  SELECT COALESCE(ARRAY(SELECT label FROM deleted ORDER BY label), ARRAY[]::text[])
  INTO v_deleted_unreferenced;

  -- Revert astarEradicator.game_id ONLY when explicitly confirmed NULL pre-rollout.
  IF v_raw_revert_astar = 'true' THEN
    UPDATE public.hero_mappings AS hm
    SET game_id = NULL,
        updated_at = now()
    WHERE hm.unit_id = 'astarEradicator'
      AND hm.game_id = 'nubari';
    GET DIAGNOSTICS v_reverted_astar = ROW_COUNT;
  END IF;

  SELECT count(*) INTO v_roster_after FROM public.player_roster;
  IF v_roster_after <> v_roster_before THEN
    RAISE EXCEPTION
      'player_roster row count changed (% -> %); rolling back', v_roster_before, v_roster_after;
  END IF;

  RAISE NOTICE
    'hero_mappings guarded recovery complete: preserved_referenced=[%], deleted_unreferenced=[%], reverted_astar_game_id=%',
    array_to_string(v_preserved_referenced, ', '),
    array_to_string(v_deleted_unreferenced, ', '),
    v_reverted_astar;
END;
$recover$;

COMMIT;
