-- target-db: general
-- Rollback: supabase/rollback/20261213015000_partner_war_counter_evidence.rollback.sql
-- Service-side evidence for aggregate-only partner counters.
-- Its prerequisite concurrently builds the defender JSONB index.
BEGIN;
DO $target$
BEGIN
  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'TA partner war counters require postgres, got %', current_database();
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_index
    WHERE indexrelid = to_regclass('public.idx_ta_partner_counters_defender_units')
      AND indrelid = 'public.guild_war_battles'::regclass
      AND indisvalid AND indisready
  ) THEN
    RAISE EXCEPTION 'Apply and verify the partner counters defender index first';
  END IF;
END;
$target$;
SET LOCAL lock_timeout = '5s';

-- Some TA installations do not have the conflict ledger. Unknown is not clean.
CREATE FUNCTION public.partner_war_counter_board_conflict(p_zone uuid, p_war text, p_guild text)
RETURNS boolean
LANGUAGE plpgsql STABLE
SET search_path = pg_catalog
AS $function$
BEGIN
  IF p_zone IS NULL OR to_regclass('public.guild_war_layout_conflicts') IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.guild_war_layout_conflicts
    WHERE zone_row_id = p_zone AND war_id = p_war AND guild_code = p_guild
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.partner_war_counter_board_conflict(uuid,text,text) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_partner_war_counter_evidence(
  p_defender_heroes text[],
  p_battlefield_level integer,
  p_board_id text DEFAULT NULL,
  p_seasons integer[] DEFAULT NULL,
  p_limit integer DEFAULT 10,
  p_defender_mow_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = pg_catalog
SET statement_timeout = '8s'
AS $function$
DECLARE
  v_raw_defenders text[];
  v_defenders text[];
  v_seasons integer[];
  v_all_history boolean := p_seasons IS NULL OR cardinality(p_seasons) = 0;
  v_board text;
  v_defender_mow text;
  v_defender_mow_canonical text;
  v_result jsonb;
BEGIN
  SELECT array_agg(hero ORDER BY hero) INTO v_raw_defenders
  FROM (
    SELECT DISTINCT nullif(btrim(value), '') AS hero
    FROM unnest(p_defender_heroes) AS input(value)
  ) AS requested
  WHERE hero IS NOT NULL;

  IF p_defender_heroes IS NULL OR cardinality(p_defender_heroes) <> 5
     OR cardinality(v_raw_defenders) IS DISTINCT FROM 5
     OR EXISTS (SELECT 1 FROM unnest(p_defender_heroes) AS input(hero)
       WHERE length(hero) > 128)
     OR p_battlefield_level IS NULL OR p_battlefield_level NOT BETWEEN 1 AND 5
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'five distinct defender heroes, BF 1-5, and limit 1-10 are required'
      USING ERRCODE = '22023';
  END IF;

  v_board := nullif(btrim(p_board_id), '');
  v_defender_mow := nullif(btrim(p_defender_mow_id), '');
  IF length(v_board) > 128 OR length(v_defender_mow) > 128 THEN
    RAISE EXCEPTION 'board ID is too long' USING ERRCODE = '22023';
  END IF;
  SELECT CASE WHEN count(DISTINCT hm.unit_id) = 1 THEN min(hm.unit_id) END
  INTO v_defender_mow_canonical
  FROM public.hero_mappings AS hm
  WHERE hm.category = 'MOW'
    AND (hm.unit_id = v_defender_mow OR hm.game_id = v_defender_mow);

  IF NOT v_all_history THEN
    IF cardinality(p_seasons) > 6
       OR EXISTS (SELECT 1 FROM unnest(p_seasons) AS input(season)
         WHERE season IS NULL OR season <= 0) THEN
      RAISE EXCEPTION 'at most six positive seasons are allowed' USING ERRCODE = '22023';
    END IF;
    SELECT array_agg(DISTINCT season ORDER BY season DESC) INTO v_seasons
    FROM unnest(p_seasons) AS input(season);
  END IF;

  SELECT array_agg(canonical_id ORDER BY canonical_id) INTO v_defenders
  FROM (
    SELECT DISTINCT identity_match.canonical_id
    FROM unnest(v_raw_defenders) AS requested(raw_id)
    CROSS JOIN LATERAL (
      SELECT min(hm.unit_id) AS canonical_id, count(DISTINCT hm.unit_id) AS matches
      FROM public.hero_mappings AS hm
      WHERE hm.category = 'Hero'
        AND (hm.unit_id = requested.raw_id OR hm.game_id = requested.raw_id)
    ) AS identity_match
    WHERE identity_match.matches = 1
  ) AS resolved;
  IF cardinality(v_defenders) IS DISTINCT FROM 5 THEN
    RETURN jsonb_build_object(
      'status', 'insufficient_evidence',
      'queryContext', jsonb_build_object(
        'defenderHeroes', v_raw_defenders, 'battlefieldLevel', p_battlefield_level,
        'boardId', v_board, 'defenderMachineOfWarId', v_defender_mow,
        'scope', CASE WHEN v_all_history THEN 'all_history' ELSE 'selected_seasons' END,
        'seasons', coalesce(v_seasons, '{}'::integer[])),
      'corpusAsOf', NULL,
      'sourceWindow', jsonb_build_object('firstSeen', NULL, 'lastSeen', NULL),
      'exactBoard', '[]'::jsonb, 'exactDefensePooled', '[]'::jsonb,
      'lowSupportExactBoard', '[]'::jsonb, 'lowSupportExactDefensePooled', '[]'::jsonb,
      'relatedDefense4', '[]'::jsonb, 'relatedDefense3', '[]'::jsonb,
      'fuzzyCandidates', '[]'::jsonb, 'fuzzyCandidatesTruncated', false,
      'excludedCounts', jsonb_build_object(
        'unknownOutcome', NULL, 'boardConflict', NULL,
        'invalidAttacker', NULL, 'belowSupportAttempts', NULL),
      'limitations', jsonb_build_array(
        'A defender hero ID has no unique exact catalog mapping; no matchup evidence was inferred.')
    );
  END IF;

  WITH identity_candidates AS MATERIALIZED (
    SELECT hm.unit_id AS raw_id, hm.unit_id AS canonical_id
    FROM public.hero_mappings AS hm WHERE hm.category = 'Hero'
    UNION ALL
    SELECT hm.game_id AS raw_id, hm.unit_id AS canonical_id
    FROM public.hero_mappings AS hm
    WHERE hm.category = 'Hero' AND hm.game_id IS NOT NULL
  ),
  identity_map AS MATERIALIZED (
    SELECT raw_id,
      CASE WHEN count(DISTINCT canonical_id) = 1 THEN min(canonical_id) END AS canonical_id
    FROM identity_candidates
    WHERE raw_id IS NOT NULL AND raw_id <> ''
    GROUP BY raw_id
  ),
  mow_candidates AS MATERIALIZED (
    SELECT hm.unit_id AS raw_id, hm.unit_id AS canonical_id
    FROM public.hero_mappings AS hm WHERE hm.category = 'MOW'
    UNION ALL
    SELECT hm.game_id AS raw_id, hm.unit_id AS canonical_id
    FROM public.hero_mappings AS hm
    WHERE hm.category = 'MOW' AND hm.game_id IS NOT NULL
  ),
  mow_map AS MATERIALIZED (
    SELECT raw_id,
      CASE WHEN count(DISTINCT canonical_id) = 1 THEN min(canonical_id) END AS canonical_id
    FROM mow_candidates
    WHERE raw_id IS NOT NULL AND raw_id <> ''
    GROUP BY raw_id
  ),
  target_defender_aliases AS MATERIALIZED (
    SELECT coalesce(array_agg(raw_id ORDER BY raw_id), '{}'::text[]) AS raw_ids
    FROM identity_map
    WHERE canonical_id = ANY(v_defenders)
  ),
  defender_patterns AS MATERIALIZED (
    SELECT coalesce(array_agg(jsonb_build_array(jsonb_build_object(keys.key, m.raw_id))), '{}'::jsonb[]) AS patterns
    FROM identity_map AS m
    CROSS JOIN (VALUES ('heroKey'), ('unitId'), ('id')) AS keys(key)
    WHERE m.canonical_id = ANY(v_defenders)
  ),
  raw AS MATERIALIZED (
    SELECT
      b.id, b.war_id, b.guild_code, b.zone_id, b.attacker_lineup_id,
      b.defender_lineup_id, b.attacker_units_json, b.defender_units_json,
      b.event_id, b.attempt_result, b.attempt_status, b.score_earned,
      b.attempt_end_time, b.attempt_start_time, b.updated_at,
      m.war_season, m.battlefield_level,
      b.is_guild_member IS TRUE AS attacker_copy,
      source_zone.board_id IS NOT NULL AS has_board
    FROM defender_patterns AS patterns
    JOIN public.guild_war_battles AS b
      ON b.defender_units_json @> ANY(patterns.patterns)
    JOIN public.guild_war_matches AS m
      ON m.war_id = b.war_id AND m.guild_code = b.guild_code AND m.war_status = 'completed'
    LEFT JOIN public.guild_war_zones AS source_zone
      ON source_zone.id = b.zone_id
     AND source_zone.war_id = b.war_id
     AND source_zone.guild_code = b.guild_code
    LIMIT 100001
  ),
  cap AS (SELECT count(*) AS rows_seen FROM raw),
  deduplicated AS MATERIALIZED (
    SELECT DISTINCT ON (coalesce(r.event_id::text, r.id::text))
      r.id, r.war_id, r.guild_code, r.zone_id, r.attacker_lineup_id,
      r.defender_lineup_id, r.attacker_units_json, r.defender_units_json,
      r.attempt_result, r.attempt_status, r.attempt_end_time, r.attempt_start_time, r.updated_at,
      r.war_season, r.battlefield_level, r.score_earned
    FROM raw AS r
    WHERE (SELECT rows_seen FROM cap) <= 100000
    -- One row per battle event across guilds' copies (rows are never removed;
    -- this only stops a battle both guilds stored from counting twice). Read the
    -- copy that knows the zone board, then the attacking guild's copy, so board
    -- matching does not change with whichever copy synced last.
    ORDER BY coalesce(r.event_id::text, r.id::text), r.has_board DESC,
      r.attacker_copy DESC, r.updated_at DESC, r.guild_code
  ),
  defender_prefilter AS MATERIALIZED (
    SELECT d.*
    FROM deduplicated AS d
    CROSS JOIN target_defender_aliases AS aliases
    WHERE (v_all_history OR d.war_season = ANY(v_seasons))
      AND jsonb_typeof(d.defender_units_json) = 'array'
      AND jsonb_array_length(CASE WHEN jsonb_typeof(d.defender_units_json) = 'array'
        THEN d.defender_units_json ELSE '[]'::jsonb END) = 5
      AND (
        SELECT count(*)
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.defender_units_json) = 'array'
          THEN d.defender_units_json ELSE '[]'::jsonb END) AS unit
        WHERE jsonb_typeof(unit) = 'object'
          AND nullif(btrim(coalesce(unit->>'heroKey', unit->>'unitId', unit->>'id')), '')
            = ANY(aliases.raw_ids)
      ) >= 3
  ),
  defender_candidates AS MATERIALIZED (
    SELECT d.*, n.canonical_defenders, n.shared_defenders AS matched_defender_count
    FROM defender_prefilter AS d
    CROSS JOIN LATERAL (
      SELECT
        coalesce(array_agg(DISTINCT identity_map.canonical_id ORDER BY identity_map.canonical_id)
          FILTER (WHERE jsonb_typeof(unit) = 'object'), '{}'::text[]) AS canonical_defenders,
        count(DISTINCT identity_map.canonical_id)
          FILTER (WHERE identity_map.canonical_id = ANY(v_defenders))::integer AS shared_defenders
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.defender_units_json) = 'array'
        THEN d.defender_units_json ELSE '[]'::jsonb END) AS unit
      LEFT JOIN identity_map
        ON jsonb_typeof(unit) = 'object'
        AND identity_map.raw_id = nullif(btrim(coalesce(unit->>'heroKey', unit->>'unitId', unit->>'id')), '')
    ) AS n
    WHERE n.shared_defenders >= 3
  ),
  canonical AS MATERIALIZED (
    SELECT d.*,
      a.heroes AS attacker_heroes,
      d.canonical_defenders AS defender_heroes,
      d.matched_defender_count AS shared_defenders,
      attacker_mow.canonical_id AS attacker_mow_id,
      defender_mow.canonical_id AS defender_mow_id,
      CASE WHEN board.conflict IS FALSE THEN z.board_id END AS board_id,
      board.conflict IS TRUE AS board_conflict,
      CASE
        WHEN d.attempt_status IS DISTINCT FROM 'completed' OR d.attempt_result IS NULL THEN NULL
        WHEN EXISTS (
          SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.defender_units_json) = 'array'
            THEN d.defender_units_json ELSE '[]'::jsonb END) AS unit
          WHERE unit->>'remainingHPAfter' IS NOT NULL
            AND unit->>'remainingHPAfter' !~ '^[0-9]+(\.[0-9]+)?$'
        ) THEN NULL
        WHEN d.attempt_result = 'loss' THEN false
        WHEN EXISTS (
          SELECT 1 FROM jsonb_array_elements(d.defender_units_json) AS unit
          WHERE CASE WHEN unit->>'remainingHPAfter' ~ '^[0-9]+(\.[0-9]+)?$'
            THEN (unit->>'remainingHPAfter')::numeric > 0 ELSE false END
        ) THEN false
        WHEN NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(d.defender_units_json) AS unit
          WHERE unit->>'remainingHPAfter' IS NULL
        ) THEN true
        ELSE NULL
      END AS captured
    FROM defender_candidates AS d
    CROSS JOIN LATERAL (
      SELECT ARRAY(
        SELECT DISTINCT identity_map.canonical_id AS hero
        FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.attacker_units_json) = 'array'
          THEN d.attacker_units_json ELSE '[]'::jsonb END) AS unit
        LEFT JOIN identity_map
          ON identity_map.raw_id = nullif(btrim(coalesce(unit->>'heroKey', unit->>'unitId', unit->>'id')), '')
        WHERE jsonb_typeof(unit) = 'object'
        ORDER BY hero
      ) AS heroes
    ) AS a
    LEFT JOIN public.guild_war_battles AS source_b
      ON source_b.id = d.id AND source_b.war_id = d.war_id AND source_b.guild_code = d.guild_code
    LEFT JOIN public.guild_war_lineups AS al
      ON al.lineup_id = CASE WHEN jsonb_typeof(source_b.battle_summary->'attacker') = 'object'
        AND (source_b.battle_summary->'attacker') ? 'machineOfWar'
        THEN NULL ELSE d.attacker_lineup_id END
    LEFT JOIN public.guild_war_lineups AS dl
      ON dl.lineup_id = CASE WHEN jsonb_typeof(source_b.battle_summary->'defender') = 'object'
        AND (source_b.battle_summary->'defender') ? 'machineOfWar'
        THEN NULL ELSE d.defender_lineup_id END
    CROSS JOIN LATERAL (
      SELECT CASE WHEN jsonb_typeof(source_b.battle_summary->'attacker') = 'object'
             AND (source_b.battle_summary->'attacker') ? 'machineOfWar'
          THEN source_b.battle_summary #> '{attacker,machineOfWar}' ELSE al.machine_of_war END AS attacker_machine_raw,
        CASE WHEN jsonb_typeof(source_b.battle_summary->'defender') = 'object'
               AND (source_b.battle_summary->'defender') ? 'machineOfWar'
          THEN source_b.battle_summary #> '{defender,machineOfWar}' ELSE dl.machine_of_war END AS defender_machine_raw
    ) AS machine_values
    LEFT JOIN mow_map AS attacker_mow
      ON attacker_mow.raw_id = nullif(btrim(coalesce(
        machine_values.attacker_machine_raw->>'heroKey', machine_values.attacker_machine_raw->>'unitId', machine_values.attacker_machine_raw->>'id')), '')
    LEFT JOIN mow_map AS defender_mow
      ON defender_mow.raw_id = nullif(btrim(coalesce(
        machine_values.defender_machine_raw->>'heroKey', machine_values.defender_machine_raw->>'unitId', machine_values.defender_machine_raw->>'id')), '')
    LEFT JOIN public.guild_war_zones AS z
      ON z.id = d.zone_id AND z.war_id = d.war_id AND z.guild_code = d.guild_code
    CROSS JOIN LATERAL (SELECT public.partner_war_counter_board_conflict(z.id, d.war_id, d.guild_code) AS conflict) AS board

  ),
  selected AS MATERIALIZED (
    SELECT c.*,
      CASE
        WHEN c.shared_defenders = 5 AND v_board IS NOT NULL
             AND c.board_id = v_board THEN 'exactBoard'
        WHEN c.shared_defenders = 5 THEN 'exactDefensePooled'
        WHEN c.shared_defenders = 4 THEN 'relatedDefense4'
        ELSE 'relatedDefense3'
      END AS cohort,
      CASE
        WHEN v_board IS NULL OR c.board_id IS NULL THEN 'unknown'
        WHEN c.board_id = v_board THEN 'retained_board_match'
        ELSE 'different'
      END AS board_match
    FROM canonical AS c
    WHERE c.shared_defenders >= 3
      AND c.battlefield_level = p_battlefield_level
  ),
  usable AS (
    SELECT * FROM selected
    WHERE (SELECT rows_seen FROM cap) <= 100000
      AND NOT board_conflict
      AND captured IS NOT NULL
      AND cardinality(attacker_heroes) = 5
      AND cardinality(defender_heroes) = 5
      AND array_position(attacker_heroes, NULL) IS NULL
      AND array_position(defender_heroes, NULL) IS NULL
      AND jsonb_array_length(CASE WHEN jsonb_typeof(attacker_units_json) = 'array'
        THEN attacker_units_json ELSE '[]'::jsonb END) = 5
  ),
  fuzzy_rows AS MATERIALIZED (
    SELECT c.*,
      CASE WHEN c.score_earned BETWEEN 0 AND 1600 THEN c.score_earned END AS valid_recorded_points,
      attacker_rank.attacker_weakest_rank,
      attacker_rank.attacker_rank_count
    FROM canonical AS c
    CROSS JOIN LATERAL (
      SELECT min((unit->>'rank')::integer) FILTER (WHERE unit->>'rank' ~ '^(1?[0-9]|2[0-3])$') AS attacker_weakest_rank,
        count(*) FILTER (WHERE unit->>'rank' ~ '^(1?[0-9]|2[0-3])$') AS attacker_rank_count
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(c.attacker_units_json) = 'array'
        THEN c.attacker_units_json ELSE '[]'::jsonb END) AS unit
    ) AS attacker_rank
    WHERE (SELECT rows_seen FROM cap) <= 100000
      AND c.shared_defenders >= 3
      AND NOT c.board_conflict
      AND c.captured IS NOT NULL
      AND cardinality(c.attacker_heroes) = 5
      AND cardinality(c.defender_heroes) = 5
      AND array_position(c.attacker_heroes, NULL) IS NULL
      AND array_position(c.defender_heroes, NULL) IS NULL
      AND jsonb_array_length(CASE WHEN jsonb_typeof(c.attacker_units_json) = 'array'
        THEN c.attacker_units_json ELSE '[]'::jsonb END) = 5
  ),
  fuzzy_conflicts AS MATERIALIZED (
    SELECT attacker_heroes, shared_defenders, count(*)::bigint AS conflict_attempts
    FROM canonical
    WHERE (SELECT rows_seen FROM cap) <= 100000
      AND board_conflict
      AND shared_defenders >= 3
      AND captured IS NOT NULL
      AND cardinality(attacker_heroes) = 5
      AND array_position(attacker_heroes, NULL) IS NULL
    GROUP BY attacker_heroes, shared_defenders
  ),
  fuzzy_stats AS MATERIALIZED (
    SELECT attacker_heroes, shared_defenders,
      count(*)::bigint AS attempts,
      count(*) FILTER (WHERE captured)::bigint AS captures,
      count(DISTINCT war_id)::bigint AS war_count,
      count(*) FILTER (WHERE battlefield_level = p_battlefield_level)::bigint AS bf_same_attempts,
      count(*) FILTER (WHERE battlefield_level IS NOT NULL AND battlefield_level <> p_battlefield_level)::bigint AS bf_other_attempts,
      count(*) FILTER (WHERE battlefield_level IS NULL)::bigint AS bf_unknown_attempts,
      count(*) FILTER (WHERE battlefield_level = p_battlefield_level AND captured)::bigint AS bf_same_captures,
      count(*) FILTER (WHERE battlefield_level IS NOT NULL AND battlefield_level <> p_battlefield_level AND captured)::bigint AS bf_other_captures,
      count(*) FILTER (WHERE battlefield_level IS NULL AND captured)::bigint AS bf_unknown_captures,
      count(*) FILTER (WHERE NOT board_conflict AND v_board IS NOT NULL AND board_id = v_board)::bigint AS board_same_attempts,
      count(*) FILTER (WHERE NOT board_conflict AND board_id IS NOT NULL AND v_board IS NOT NULL AND board_id <> v_board)::bigint AS board_other_attempts,
      count(*) FILTER (WHERE NOT board_conflict AND (board_id IS NULL OR v_board IS NULL))::bigint AS board_unknown_attempts,
      count(*) FILTER (WHERE NOT board_conflict AND v_board IS NOT NULL AND board_id = v_board AND captured)::bigint AS board_same_captures,
      count(*) FILTER (WHERE NOT board_conflict AND board_id IS NOT NULL AND v_board IS NOT NULL AND board_id <> v_board AND captured)::bigint AS board_other_captures,
      count(*) FILTER (WHERE NOT board_conflict AND (board_id IS NULL OR v_board IS NULL) AND captured)::bigint AS board_unknown_captures,
      sum(valid_recorded_points)::bigint AS points_sum,
      count(valid_recorded_points)::bigint AS points_count,
      count(*) FILTER (WHERE score_earned IS NOT NULL AND valid_recorded_points IS NULL)::bigint AS points_excluded_out_of_range,
      min(coalesce(attempt_end_time, attempt_start_time, updated_at)) AS first_seen,
      max(coalesce(attempt_end_time, attempt_start_time, updated_at)) AS last_seen
    FROM fuzzy_rows
    GROUP BY attacker_heroes, shared_defenders
  ),
  fuzzy_rollup AS (
    SELECT attacker_heroes,
      count(*)::bigint AS attempts,
      count(*) FILTER (WHERE captured)::bigint AS captures,
      count(DISTINCT war_id)::bigint AS war_count,
      count(DISTINCT attacker_mow_id) FILTER (WHERE attacker_mow_id IS NOT NULL)::integer AS known_mow_variant_count,
      count(*) FILTER (WHERE attacker_mow_id IS NULL)::bigint AS unknown_mow_attempts,
      coalesce(array_agg(DISTINCT attacker_mow_id ORDER BY attacker_mow_id)
        FILTER (WHERE attacker_mow_id IS NOT NULL), '{}'::text[]) AS machine_of_war_variants,
      count(*) FILTER (WHERE attacker_rank_count = 5)::bigint AS known_rank_samples,
      round(avg(attacker_weakest_rank) FILTER (WHERE attacker_rank_count = 5), 1) AS average_weakest_attacker_rank,
      min(attacker_weakest_rank) FILTER (WHERE attacker_rank_count = 5) AS lowest_weakest_attacker_rank,
      min(coalesce(attempt_end_time, attempt_start_time, updated_at)) AS first_seen,
      max(coalesce(attempt_end_time, attempt_start_time, updated_at)) AS last_seen,
      (sum(CASE WHEN captured THEN CASE shared_defenders WHEN 5 THEN 1::numeric WHEN 4 THEN 0.5 ELSE 0.25 END ELSE 0::numeric END) + 1)
        / (sum(CASE shared_defenders WHEN 5 THEN 1::numeric WHEN 4 THEN 0.5 ELSE 0.25 END) + 2) AS ranking_score,
      count(*) FILTER (WHERE shared_defenders = 5 AND captured)::bigint AS exact_captures,
      count(*) FILTER (WHERE NOT board_conflict AND v_board IS NOT NULL AND board_id = v_board AND captured)::bigint AS board_captures,
      sum(valid_recorded_points)::numeric / nullif(count(valid_recorded_points), 0) AS average_points
    FROM fuzzy_rows
    GROUP BY attacker_heroes
  ),
  fuzzy_ranked AS (
    SELECT fr.*,
      row_number() OVER (ORDER BY
        fr.ranking_score DESC,
        fr.exact_captures DESC,
        fr.board_captures DESC,
        fr.captures DESC, fr.average_points DESC NULLS LAST,
        fr.last_seen DESC NULLS LAST, array_to_string(fr.attacker_heroes, '|')) AS position
    FROM fuzzy_rollup AS fr
    WHERE fr.attempts >= 5 AND fr.war_count >= 2
  ),
  fuzzy_cards AS (
    SELECT fr.position,
      jsonb_build_object(
        'attackerHeroes', fr.attacker_heroes,
        'machineOfWar', jsonb_build_object(
          'state', CASE WHEN fr.known_mow_variant_count = 0 THEN 'unknown' WHEN fr.known_mow_variant_count > 1 THEN 'multiple' WHEN fr.unknown_mow_attempts > 0 THEN 'mixed' ELSE 'known' END,
          'unknownObservations', fr.unknown_mow_attempts,
          'id', CASE WHEN fr.known_mow_variant_count = 1 THEN fr.machine_of_war_variants[1] END),
        'machineOfWarVariants', fr.machine_of_war_variants,
        'totals', jsonb_build_object('attempts', fr.attempts, 'captures', fr.captures, 'warCount', fr.war_count),
        'similarity', coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'sharedDefenders', fs.shared_defenders,
            'attempts', fs.attempts, 'captures', fs.captures, 'warCount', fs.war_count,
            'battlefield', jsonb_build_object('same', jsonb_build_object('attempts', fs.bf_same_attempts, 'captures', fs.bf_same_captures), 'other', jsonb_build_object('attempts', fs.bf_other_attempts, 'captures', fs.bf_other_captures), 'unknown', jsonb_build_object('attempts', fs.bf_unknown_attempts, 'captures', fs.bf_unknown_captures)),
            'board', jsonb_build_object('same', jsonb_build_object('attempts', fs.board_same_attempts, 'captures', fs.board_same_captures), 'other', jsonb_build_object('attempts', fs.board_other_attempts, 'captures', fs.board_other_captures), 'unknown', jsonb_build_object('attempts', fs.board_unknown_attempts, 'captures', fs.board_unknown_captures), 'conflictExcluded', coalesce(fc.conflict_attempts, 0)),
            'recordedPoints', jsonb_build_object('sum', coalesce(fs.points_sum, 0), 'count', fs.points_count, 'average', CASE WHEN fs.points_count > 0 THEN round(fs.points_sum::numeric / fs.points_count, 1) END, 'excludedOutOfRange', fs.points_excluded_out_of_range),
            'firstSeen', NULL, 'lastSeen', NULL
          ) ORDER BY fs.shared_defenders DESC) FROM fuzzy_stats fs
          LEFT JOIN fuzzy_conflicts fc
            ON fc.attacker_heroes = fs.attacker_heroes
           AND fc.shared_defenders = fs.shared_defenders
          WHERE fs.attacker_heroes = fr.attacker_heroes), '[]'::jsonb),
        'rankContext', jsonb_build_object('knownRankSamples', fr.known_rank_samples, 'averageWeakestAttackerRank', fr.average_weakest_attacker_rank, 'lowestWeakestAttackerRank', fr.lowest_weakest_attacker_rank),
        'firstSeen', NULL, 'lastSeen', NULL
      ) AS card
    FROM fuzzy_ranked fr
    WHERE fr.position <= 200
  ),
  grouped AS (
    SELECT cohort, board_match, board_id, attacker_heroes, defender_heroes,
      attacker_mow_id, defender_mow_id, shared_defenders,
      false AS context_pooled,
      count(*)::bigint AS attempts,
      count(*) FILTER (WHERE captured)::bigint AS captures,
      count(DISTINCT war_id)::bigint AS war_count,
      array_agg(DISTINCT coalesce(war_season, 0) ORDER BY coalesce(war_season, 0) DESC) AS seasons,
      min(coalesce(attempt_end_time, attempt_start_time, updated_at)) AS first_seen,
      max(coalesce(attempt_end_time, attempt_start_time, updated_at)) AS last_seen
    FROM usable
    WHERE cohort = 'exactBoard'
    GROUP BY cohort, board_match, board_id, attacker_heroes, defender_heroes,
      attacker_mow_id, defender_mow_id, shared_defenders
    UNION ALL
    SELECT CASE shared_defenders
        WHEN 5 THEN 'exactDefensePooled'
        WHEN 4 THEN 'relatedDefense4'
        ELSE 'relatedDefense3' END,
      'unknown', NULL::text, attacker_heroes, defender_heroes,
      NULL::text, NULL::text, shared_defenders, true,
      count(*)::bigint,
      count(*) FILTER (WHERE captured)::bigint,
      count(DISTINCT war_id)::bigint,
      array_agg(DISTINCT coalesce(war_season, 0) ORDER BY coalesce(war_season, 0) DESC),
      min(coalesce(attempt_end_time, attempt_start_time, updated_at)),
      max(coalesce(attempt_end_time, attempt_start_time, updated_at))
    FROM usable
    GROUP BY attacker_heroes, defender_heroes, shared_defenders
  ),
  ranked AS (
    SELECT g.*,
      row_number() OVER (
        PARTITION BY cohort
        ORDER BY captures::numeric / attempts DESC, attempts DESC, last_seen DESC,
          array_to_string(attacker_heroes, '|')
      ) AS position
    FROM grouped AS g
    WHERE attempts >= 5 AND war_count >= 2
  ),
  cards AS (
    SELECT cohort, position,
      jsonb_build_object(
        'attackerHeroes', attacker_heroes,
        'attackerMachineOfWar', jsonb_build_object(
          'state', CASE WHEN attacker_mow_id IS NULL THEN 'unknown' ELSE 'known' END,
          'id', attacker_mow_id),
        'defenderHeroes', defender_heroes,
        'defenderMachineOfWar', jsonb_build_object(
          'state', CASE WHEN defender_mow_id IS NULL THEN 'unknown' ELSE 'known' END,
          'id', defender_mow_id),
        'attempts', attempts, 'captures', captures,
        'contextPooled', context_pooled,
        'observedCaptureRate', round(captures::numeric / attempts, 3),
        'warCount', war_count, 'seasons', seasons,
        'firstSeen', NULL, 'lastSeen', NULL,
        'sharedDefenders', shared_defenders, 'boardMatch', board_match,
        'observedBoardId', board_id,
        'defenderMachineOfWarMatch', CASE
          WHEN v_defender_mow_canonical IS NULL OR defender_mow_id IS NULL THEN 'unknown'
          WHEN defender_mow_id = v_defender_mow_canonical THEN 'match'
          ELSE 'different' END,
        'strengthMatch', 'unknown', 'conditionMatch', 'unknown'
      ) AS card
    FROM ranked
    WHERE position <= p_limit
  )
  SELECT jsonb_build_object(
    'status', CASE
      WHEN (SELECT rows_seen FROM cap) > 100000 THEN 'data_unavailable'
      WHEN EXISTS (SELECT 1 FROM cards) THEN 'ready'
      ELSE 'insufficient_evidence' END,
    'queryContext', jsonb_build_object(
      'defenderHeroes', v_defenders, 'battlefieldLevel', p_battlefield_level,
      'boardId', v_board, 'defenderMachineOfWarId', v_defender_mow,
      'scope', CASE WHEN v_all_history THEN 'all_history' ELSE 'selected_seasons' END,
      'seasons', CASE WHEN v_all_history THEN
        (SELECT coalesce(array_agg(DISTINCT coalesce(war_season, 0) ORDER BY coalesce(war_season, 0) DESC), '{}'::integer[]) FROM deduplicated)
        ELSE v_seasons END),
    'observedCounts', jsonb_build_object(
      'sameDefense', jsonb_build_object(
        'recordedAttempts', (SELECT count(*) FROM selected WHERE shared_defenders = 5),
        'usableAttempts', (SELECT count(*) FROM usable WHERE shared_defenders = 5),
        'captures', (SELECT count(*) FROM usable WHERE shared_defenders = 5 AND captured),
        'warCount', (SELECT count(DISTINCT war_id) FROM usable WHERE shared_defenders = 5)),
      'sameDefenseBoard', jsonb_build_object(
        'recordedAttempts', (SELECT count(*) FROM selected WHERE cohort = 'exactBoard'),
        'usableAttempts', (SELECT count(*) FROM usable WHERE cohort = 'exactBoard'),
        'captures', (SELECT count(*) FROM usable WHERE cohort = 'exactBoard' AND captured),
        'warCount', (SELECT count(DISTINCT war_id) FROM usable WHERE cohort = 'exactBoard'))),
    'coverage', jsonb_build_object(
      'rawRows', (SELECT rows_seen FROM cap),
      'deduplicatedEvents', (SELECT count(*) FROM deduplicated),
      'unknownSeasonEvents', (SELECT count(*) FROM deduplicated WHERE war_season IS NULL OR war_season <= 0),
      'unknownBattlefieldEvents', (SELECT count(*) FROM deduplicated WHERE battlefield_level IS NULL)),
    'corpusAsOf', NULL,
    'sourceWindow', jsonb_build_object(
      'firstSeen', NULL, 'lastSeen', NULL),
    'exactBoard', coalesce((SELECT jsonb_agg(card ORDER BY position) FROM cards WHERE cohort = 'exactBoard'), '[]'::jsonb),
    'exactDefensePooled', coalesce((SELECT jsonb_agg(card ORDER BY position) FROM cards WHERE cohort = 'exactDefensePooled'), '[]'::jsonb),
    'lowSupportExactBoard', '[]'::jsonb,
    'lowSupportExactDefensePooled', '[]'::jsonb,
    'relatedDefense4', coalesce((SELECT jsonb_agg(card ORDER BY position) FROM cards WHERE cohort = 'relatedDefense4'), '[]'::jsonb),
    'relatedDefense3', coalesce((SELECT jsonb_agg(card ORDER BY position) FROM cards WHERE cohort = 'relatedDefense3'), '[]'::jsonb),
    'matchingSummary', jsonb_build_object(
      'attempts', (SELECT count(*) FROM fuzzy_rows),
      'captures', (SELECT count(*) FROM fuzzy_rows WHERE captured),
      'exactDefenseAttempts', (SELECT count(*) FROM fuzzy_rows WHERE shared_defenders = 5),
      'attackTeams', (SELECT count(*) FROM fuzzy_rollup)),
    'fuzzyCandidates', coalesce((SELECT jsonb_agg(card ORDER BY position) FROM fuzzy_cards), '[]'::jsonb),
    'fuzzyCandidatesTruncated', (SELECT count(*) > 200 FROM fuzzy_ranked),
    'excludedCounts', jsonb_build_object(
      'unknownOutcome', (SELECT count(*) FROM selected WHERE captured IS NULL),
      'boardConflict', (SELECT count(*) FROM selected WHERE board_conflict),
      'invalidAttacker', (SELECT count(*) FROM selected WHERE cardinality(attacker_heroes) <> 5
        OR array_position(attacker_heroes, NULL) IS NOT NULL),
      'belowSupportAttempts', (SELECT coalesce(sum(attempts), 0) FROM grouped
        WHERE context_pooled AND (attempts < 5 OR war_count < 2))),
      'limitations', jsonb_build_array(
      'Observed capture fractions describe recorded attacks, not personal win probability.',
      'All-history mode includes unknown seasons; season 0 denotes unknown. Unknown battlefield levels cannot qualify as a known-BF matchup.',
      'Five attempts and two wars are a provisional display floor, not a calibrated confidence threshold.',
      'Lineups below the display floor are withheld.',
      'Below-support attempt count covers pooled hero groups only; strict board groups overlap and are not added.',
      'Board evidence is unknown when board conflict data is unavailable; defender strength is not inferred.',
      'Unknown or ambiguous hero IDs are excluded from evidence lineups.',
      'Machine of War comparison is unknown without unique exact catalog IDs.',
      'External aggregate lineup archives are excluded from event matchup counts.',
      'Pooled hero matchups combine boards and Machines of War and are not map-specific evidence.',
      'Strict and pooled tiers can contain the same events; their counts must not be added.',
      'Fuzzy candidates aggregate all battlefield levels; score_earned averages include only recorded values from 0 through 1600 and may omit capture-bonus or other score semantics.',
      'Fuzzy candidate rank summaries use numeric attacker unit rank values where present; missing ranks remain unknown.'
    )
  ) INTO v_result;

  IF v_result->>'status' = 'data_unavailable' THEN
    RETURN jsonb_build_object(
      'status', 'data_unavailable',
      'queryContext', v_result->'queryContext',
      'corpusAsOf', NULL, 'sourceWindow', NULL,
      'exactBoard', '[]'::jsonb, 'exactDefensePooled', '[]'::jsonb,
      'lowSupportExactBoard', '[]'::jsonb, 'lowSupportExactDefensePooled', '[]'::jsonb,
      'relatedDefense4', '[]'::jsonb, 'relatedDefense3', '[]'::jsonb,
      'fuzzyCandidates', '[]'::jsonb, 'fuzzyCandidatesTruncated', NULL,
      'excludedCounts', NULL,
      'limitations', jsonb_build_array('More than 100000 recorded battles share a defender with this lineup; no partial evidence is returned.')
    );
  END IF;
  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_partner_war_counter_evidence(text[],integer,text,integer[],integer,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_partner_war_counter_evidence(text[],integer,text,integer[],integer,text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
