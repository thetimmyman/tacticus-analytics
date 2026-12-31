use std::collections::{BTreeMap, HashMap};

use solver_core::{
    encounter_token_budget, merge_assignments, reserve_strong_tokens, run_flow, solve_assignments,
    solve_raid_assignments, solve_raid_assignments_json_str, stage_encounter_token_budgets,
    stage_player_tokens, tokens_at, MinCostFlow, ScoreMatrix, SolverAssignment, SolverBoss,
    SolverInputs, SolverPlayer, SolverResult,
};

#[test]
fn reserves_in_stage_order_with_stable_ties_and_clamps_the_last_pick() {
    let budgets = [5.0, 4.0, 0.0];
    // The zero-budget player leads every row. The first and last rows repeat.
    let damage = [90.0, 90.0, 100.0, 0.0, 40.0, 100.0, 90.0, 90.0, 100.0];
    assert_eq!(
        reserve_strong_tokens(&budgets, &damage, 0.5),
        [5.0, 2.0, 0.0]
    );
    // Each stage starts in input order, even after the previous ranking reversed it.
    assert_eq!(
        reserve_strong_tokens(&[3.0, 3.0], &[1.0, 2.0, -0.0, 0.0], 0.5),
        [2.0, 2.0]
    );
    // Once the leader is exhausted, the second row decides the next pick.
    assert_eq!(
        reserve_strong_tokens(&[1.0, 3.0, 2.0], &[3.0, 2.0, 1.0, 3.0, 1.0, 2.0], 0.6),
        [1.0, 0.0, 2.0]
    );
}

#[test]
fn counts_players_per_stage_and_skips_exhausted_budgets() {
    let budgets = [1.0, 5.0, 3.0, 4.0];
    let damage = [5.0, 4.0, 3.0, 2.0, 5.0, 2.0, 3.0, 4.0];
    // Two picks per row. The first player is exhausted before the second row.
    assert_eq!(
        reserve_strong_tokens(&budgets, &damage, 0.6),
        [1.0, 3.0, 2.0, 3.0]
    );
    assert_eq!(reserve_strong_tokens(&budgets, &damage, 0.0), [0.0; 4]);
    assert_eq!(reserve_strong_tokens(&budgets, &damage, 1.0), budgets);
    assert_eq!(reserve_strong_tokens(&budgets, &[], 0.5), [0.0; 4]);
    assert!(reserve_strong_tokens(&[], &[], 0.5).is_empty());
}

#[test]
fn rejects_invalid_reservation_inputs_without_partial_results() {
    for invalid in [-1.0, 0.5, f64::NAN, f64::INFINITY, 9_007_199_254_740_992.0] {
        assert!(reserve_strong_tokens(&[1.0, invalid], &[1.0, 2.0], 0.5).is_empty());
    }
    for invalid in [-0.1, 1.1, f64::NAN, f64::INFINITY] {
        assert!(reserve_strong_tokens(&[2.0], &[1.0], invalid).is_empty());
    }
    assert!(reserve_strong_tokens(&[2.0], &[1.0, f64::NAN], 0.5).is_empty());
    assert!(reserve_strong_tokens(&[1.0, 2.0], &[3.0], 0.5).is_empty());
}

#[test]
fn encounter_token_budget_preserves_the_model_before_capping() {
    assert_eq!(
        encounter_token_budget(100.0, 281.0, 2.0, 0.7, 2.0, 1.9),
        [1.0, 1.0, 1.0, 5.0, 1.0]
    );
    assert_eq!(
        encounter_token_budget(0.0, 281.0, 3.0, 0.7, 2.0, 0.0),
        [3.0, 3.0, 6.0, 3.0, 0.0]
    );
    // The maximum scales the raw estimate before applying the minimum.
    assert_eq!(
        encounter_token_budget(100.0, 70.0, 3.0, 0.7, 2.0, 0.0),
        [3.0, 3.0, 3.0, 3.0, 0.0]
    );
    // 90 * 0.7 is just below 63. Dividing before scaling would change the ceiling.
    assert_eq!(
        encounter_token_budget(90.0, 63.0, 1.0, 0.7, 2.0, 3.0),
        [1.0, 2.0, 3.0, 2.0, 3.0]
    );
}

#[test]
fn stage_budgets_use_positive_means_and_keep_each_encounters_cap() {
    let damage = [80.0, 0.0, 120.0, -2.0, 0.0, 0.0, 80.0, 100.0, 0.0];
    assert_eq!(
        stage_encounter_token_budgets(
            &damage,
            &[281.0, 70.0, 63.0],
            &[1.9, 0.0, 3.0],
            2.0,
            0.7,
            2.0,
        ),
        [
            1.0, 1.0, 1.0, 5.0, 1.0, // mean 100, capped below minimum
            2.0, 2.0, 4.0, 2.0, 0.0, // no signal
            2.0, 2.0, 3.0, 2.0, 3.0, // mean 90, only the maximum binds
        ]
    );
    assert_eq!(
        stage_encounter_token_budgets(&[100.0], &[70.0], &[0.0], 3.0, 0.7, 2.0),
        [3.0, 3.0, 3.0, 3.0, 0.0]
    );
}

#[test]
fn stage_budgets_reject_invalid_rows_without_a_partial_result() {
    let batch = |damage: &[f64], hp: &[f64], targets: &[f64]| {
        stage_encounter_token_budgets(damage, hp, targets, 2.0, 0.7, 2.0)
    };
    assert!(batch(&[], &[], &[]).is_empty());
    assert!(batch(&[], &[10.0], &[0.0]).is_empty());
    assert!(batch(&[1.0; 3], &[10.0; 2], &[0.0; 2]).is_empty());
    assert!(batch(&[1.0; 2], &[10.0; 2], &[0.0]).is_empty());
    assert!(batch(&[1.0; 2], &[10.0, 0.0], &[0.0; 2]).is_empty());
    assert!(batch(&[1.0; 2], &[10.0; 2], &[0.0, -1.0]).is_empty());
    assert!(batch(&[1.0, f64::NAN], &[10.0; 2], &[0.0; 2]).is_empty());
    assert!(batch(&[f64::MAX; 2], &[10.0], &[0.0]).is_empty());
}

#[test]
fn stage_tokens_preserve_fractional_budgets_and_roster_order() {
    let rows = [0.25, 1.5, 2.5, 1.0, -1.0, 0.5, 3.0, 0.0, 9.0, 0.0, 0.0, 1.0];
    assert_eq!(
        stage_player_tokens(&rows, false, -1.0, 3.0, 10.0),
        [0.25, 0.0, 0.0]
    );
    assert_eq!(
        stage_player_tokens(&rows, true, 9.99, 3.0, 10.0),
        [1.5, 0.0, 0.0]
    );
    assert_eq!(
        stage_player_tokens(&rows, true, 50.0, 3.0, 10.0),
        [1.75, 0.0, 3.0]
    );
    assert!(stage_player_tokens(&rows[..5], true, 0.0, 3.0, 10.0).is_empty());
}

#[test]
fn tokens_at_accounts_for_regen_allocation_and_caps() {
    assert_eq!(tokens_at(2.5, 1.0, -1.0, 3.0, 10.0), 1.5);
    assert_eq!(tokens_at(2.5, 1.0, 9.99, 3.0, 10.0), 1.5);
    assert_eq!(tokens_at(2.5, 1.0, 10.0, 3.0, 10.0), 2.5);
    assert_eq!(tokens_at(2.5, 1.0, 20.0, 3.0, 10.0), 3.0);
    assert_eq!(tokens_at(1.0, 3.0, 10.0, 3.0, 10.0), 0.0);
}

fn make_player(id: &str, max_tokens: f64) -> SolverPlayer {
    SolverPlayer {
        id: id.to_string(),
        name: format!("Player {id}"),
        max_tokens,
    }
}

fn make_boss(id: &str) -> SolverBoss {
    SolverBoss {
        id: id.to_string(),
        name: format!("Boss {id}"),
        level: "L1".to_string(),
        is_prime: false,
        required_tokens: 2.0,
        min_tokens: 1.0,
        max_tokens: 3.0,
        priority_rank: 0.0,
        max_tokens_per_player: None,
    }
}

type PlayerScores<'a> = (&'a str, &'a [(&'a str, Option<f64>)]);

fn scores_from(entries: &[PlayerScores<'_>]) -> ScoreMatrix {
    let mut matrix = ScoreMatrix::new();
    for &(player_id, boss_entries) in entries {
        let mut row = BTreeMap::new();
        for &(boss_id, score) in boss_entries {
            row.insert(boss_id.to_string(), score);
        }
        matrix.insert(player_id.to_string(), row);
    }
    matrix
}

// ============================================================================
// MinCostFlow unit tests
// ============================================================================

#[test]
fn mcf_creates_graph_with_correct_node_count() {
    let flow = MinCostFlow::new(5);
    assert_eq!(flow.graph().len(), 5);
}

#[test]
fn mcf_adds_forward_and_backward_edges() {
    let mut flow = MinCostFlow::new(3);
    let idx = flow.add_edge(0, 1, 10, 5.0);
    assert_eq!(idx, 0);
    let graph = flow.graph();
    assert_eq!(graph[0].len(), 1);
    assert_eq!(graph[1].len(), 1);
    assert_eq!(graph[0][0].cap, 10);
    assert_eq!(graph[0][0].cost, 5.0);
    assert_eq!(graph[1][0].cap, 0);
    assert_eq!(graph[1][0].cost, -5.0);
}

#[test]
fn mcf_finds_min_cost_max_flow_in_simple_graph() {
    let mut flow = MinCostFlow::new(4);
    flow.add_edge(0, 1, 5, 0.0);
    flow.add_edge(0, 2, 5, 0.0);
    flow.add_edge(1, 3, 5, 1.0);
    flow.add_edge(2, 3, 5, 2.0);

    let result = flow.min_cost_max_flow(0, 3, 10);
    assert_eq!(result.flow, 10);
    assert_eq!(result.cost, 15.0);
}

#[test]
fn mcf_handles_disconnected_graph() {
    let mut flow = MinCostFlow::new(4);
    flow.add_edge(0, 1, 5, 0.0);

    let result = flow.min_cost_max_flow(0, 3, 10);
    assert_eq!(result.flow, 0);
}

#[test]
fn mcf_respects_capacity_constraints() {
    let mut flow = MinCostFlow::new(3);
    flow.add_edge(0, 1, 3, 0.0);
    flow.add_edge(1, 2, 5, 0.0);

    let result = flow.min_cost_max_flow(0, 2, 10);
    assert_eq!(result.flow, 3);
}

// ============================================================================
// merge_assignments tests
// ============================================================================

#[test]
fn merge_combines_duplicate_player_boss_pairs() {
    let assignments = vec![
        SolverAssignment {
            player_id: "p1".into(),
            boss_id: "b1".into(),
            tokens: 1,
            score: 10.0,
            reasoning: None,
        },
        SolverAssignment {
            player_id: "p1".into(),
            boss_id: "b1".into(),
            tokens: 2,
            score: 10.0,
            reasoning: None,
        },
    ];
    let merged = merge_assignments(&assignments);
    assert_eq!(merged.len(), 1);
    assert_eq!(merged[0].tokens, 3);
}

#[test]
fn merge_keeps_different_pairs_separate_in_insertion_order() {
    let assignments = vec![
        SolverAssignment {
            player_id: "p1".into(),
            boss_id: "b1".into(),
            tokens: 1,
            score: 10.0,
            reasoning: None,
        },
        SolverAssignment {
            player_id: "p1".into(),
            boss_id: "b2".into(),
            tokens: 2,
            score: 20.0,
            reasoning: None,
        },
        SolverAssignment {
            player_id: "p2".into(),
            boss_id: "b1".into(),
            tokens: 1,
            score: 15.0,
            reasoning: None,
        },
    ];
    let merged = merge_assignments(&assignments);
    assert_eq!(merged.len(), 3);
    assert_eq!(merged[0].player_id, "p1");
    assert_eq!(merged[0].boss_id, "b1");
    assert_eq!(merged[1].player_id, "p1");
    assert_eq!(merged[1].boss_id, "b2");
    assert_eq!(merged[2].player_id, "p2");
    assert_eq!(merged[2].boss_id, "b1");
}

#[test]
fn merge_returns_empty_for_empty_input() {
    assert!(merge_assignments(&[]).is_empty());
}

// ============================================================================
// solve_raid_assignments — empty & degenerate inputs
// ============================================================================

#[test]
fn returns_empty_for_no_players() {
    let result = solve_raid_assignments(&SolverInputs {
        players: vec![],
        bosses: vec![make_boss("b1")],
        scores: ScoreMatrix::new(),
    });
    assert!(result.assignments.is_empty());
    assert_eq!(result.total_tokens_assigned, 0);
    assert_eq!(result.total_score, 0.0);
    assert!(result.coverage.is_empty());
}

#[test]
fn returns_empty_for_no_bosses() {
    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 3.0)],
        bosses: vec![],
        scores: ScoreMatrix::new(),
    });
    assert!(result.assignments.is_empty());
    assert_eq!(result.total_tokens_assigned, 0);
    assert!(result.coverage.is_empty());
}

#[test]
fn assigns_nothing_when_all_scores_null_or_missing() {
    let mut b1 = make_boss("b1");
    b1.required_tokens = 4.0;
    b1.min_tokens = 0.0;
    b1.max_tokens = 5.0;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 3.0), make_player("p2", 3.0)],
        bosses: vec![b1],
        scores: scores_from(&[("p1", &[("b1", None)]), ("p2", &[])]),
    });

    assert!(result.assignments.is_empty());
    assert_eq!(result.total_tokens_assigned, 0);
    let cov = &result.coverage["b1"];
    assert_eq!(cov.required, 4.0);
    assert_eq!(cov.assigned, 0);
    assert_eq!(cov.gap, 4.0);
    assert_eq!(cov.percentage, 0.0);
}

#[test]
fn keeps_explicit_zero_scores_eligible_as_last_resort() {
    let mut b1 = make_boss("b1");
    b1.required_tokens = 4.0;
    b1.max_tokens = 4.0;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("hasData", 1.0), make_player("zeroData", 3.0)],
        bosses: vec![b1],
        scores: scores_from(&[
            ("hasData", &[("b1", Some(100.0))]),
            ("zeroData", &[("b1", Some(0.0))]),
        ]),
    });

    let zero_assignment = result
        .assignments
        .iter()
        .find(|a| a.player_id == "zeroData")
        .expect("zeroData should be assigned");
    assert_eq!(zero_assignment.tokens, 3);
    assert_eq!(zero_assignment.score, 0.0);
    assert_eq!(result.total_tokens_assigned, 4);
}

#[test]
fn does_not_route_through_absent_or_null_score_edges() {
    let mut b1 = make_boss("b1");
    b1.required_tokens = 5.0;
    b1.max_tokens = 5.0;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![
            make_player("hasData", 1.0),
            make_player("missingData", 3.0),
            make_player("nullData", 3.0),
        ],
        bosses: vec![b1],
        scores: scores_from(&[
            ("hasData", &[("b1", Some(100.0))]),
            ("missingData", &[]),
            ("nullData", &[("b1", None)]),
        ]),
    });

    let ids: Vec<&str> = result
        .assignments
        .iter()
        .map(|a| a.player_id.as_str())
        .collect();
    assert_eq!(ids, vec!["hasData"]);
    assert_eq!(result.total_tokens_assigned, 1);
}

#[test]
fn handles_zero_required_and_zero_min_tokens() {
    let mut b1 = make_boss("b1");
    b1.required_tokens = 0.0;
    b1.min_tokens = 0.0;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 3.0)],
        bosses: vec![b1],
        scores: scores_from(&[("p1", &[("b1", Some(100.0))])]),
    });
    assert!(result.assignments.is_empty());
    assert_eq!(result.total_tokens_assigned, 0);
    let cov = &result.coverage["b1"];
    assert_eq!(cov.required, 0.0);
    assert_eq!(cov.assigned, 0);
    assert_eq!(cov.gap, 0.0);
    assert_eq!(cov.percentage, 0.0);
}

#[test]
fn honors_min_tokens_floor_when_required_tokens_is_zero() {
    let mut b1 = make_boss("b1");
    b1.required_tokens = 0.0;
    b1.min_tokens = 2.0;
    b1.max_tokens = 5.0;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 3.0)],
        bosses: vec![b1],
        scores: scores_from(&[("p1", &[("b1", Some(100.0))])]),
    });
    assert_eq!(result.coverage["b1"].assigned, 2);
}

#[test]
fn clamps_negative_player_max_tokens_to_zero() {
    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", -5.0)],
        bosses: vec![make_boss("b1")],
        scores: scores_from(&[("p1", &[("b1", Some(50.0))])]),
    });
    assert!(result.assignments.is_empty());
    assert_eq!(result.coverage["b1"].assigned, 0);
}

// ============================================================================
// max_tokens_per_player cap tests
// ============================================================================

#[test]
fn without_per_player_cap_concentrates_on_top_scorer() {
    let players = vec![
        make_player("p1", 20.0),
        make_player("p2", 20.0),
        make_player("p3", 20.0),
    ];
    let mut boss = make_boss("boss1");
    boss.required_tokens = 9.0;
    boss.min_tokens = 0.0;
    boss.max_tokens = 20.0;

    let scores = scores_from(&[
        ("p1", &[("boss1", Some(10_000_000.0))]),
        ("p2", &[("boss1", Some(1_000_000.0))]),
        ("p3", &[("boss1", Some(900_000.0))]),
    ]);

    let result = solve_assignments(&SolverInputs {
        players,
        bosses: vec![boss],
        scores,
    });
    let p1_tokens: i64 = result
        .assignments
        .iter()
        .filter(|a| a.player_id == "p1")
        .map(|a| a.tokens)
        .sum();
    assert_eq!(p1_tokens, 9);
}

#[test]
fn with_per_player_cap_3_spreads_across_top_three_attackers() {
    let players = vec![
        make_player("p1", 20.0),
        make_player("p2", 20.0),
        make_player("p3", 20.0),
        make_player("p4", 20.0),
    ];
    let mut boss = make_boss("boss1");
    boss.required_tokens = 9.0;
    boss.min_tokens = 0.0;
    boss.max_tokens = 20.0;
    boss.max_tokens_per_player = Some(3.0);

    let scores = scores_from(&[
        ("p1", &[("boss1", Some(10_000_000.0))]),
        ("p2", &[("boss1", Some(1_000_000.0))]),
        ("p3", &[("boss1", Some(900_000.0))]),
        ("p4", &[("boss1", Some(800_000.0))]),
    ]);

    let result = solve_raid_assignments(&SolverInputs {
        players,
        bosses: vec![boss],
        scores,
    });

    let mut per_player: HashMap<&str, i64> = HashMap::new();
    for a in &result.assignments {
        *per_player.entry(a.player_id.as_str()).or_insert(0) += a.tokens;
    }

    assert_eq!(result.total_tokens_assigned, 9);
    assert_eq!(per_player.get("p1"), Some(&3));
    assert_eq!(per_player.get("p2"), Some(&3));
    assert_eq!(per_player.get("p3"), Some(&3));
    assert_eq!(per_player.get("p4"), None);
}

#[test]
fn with_per_player_cap_1_limits_total_to_player_count() {
    let players: Vec<SolverPlayer> = (1..=5)
        .map(|i| make_player(&format!("p{i}"), 20.0))
        .collect();
    let mut boss = make_boss("boss1");
    boss.required_tokens = 9.0;
    boss.min_tokens = 0.0;
    boss.max_tokens = 20.0;
    boss.max_tokens_per_player = Some(1.0);

    let scores = scores_from(&[
        ("p1", &[("boss1", Some(1000.0))]),
        ("p2", &[("boss1", Some(900.0))]),
        ("p3", &[("boss1", Some(800.0))]),
        ("p4", &[("boss1", Some(700.0))]),
        ("p5", &[("boss1", Some(600.0))]),
    ]);

    let result = solve_raid_assignments(&SolverInputs {
        players,
        bosses: vec![boss],
        scores,
    });
    assert_eq!(result.total_tokens_assigned, 5);
    assert_eq!(result.assignments.len(), 5);
    for a in &result.assignments {
        assert_eq!(a.tokens, 1);
    }
}

// ============================================================================
// Priority tiers & tie-breaking
// ============================================================================

#[test]
fn serves_lower_priority_rank_first_when_supply_is_scarce() {
    let mut low = make_boss("b_low_rank");
    low.required_tokens = 2.0;
    low.priority_rank = 0.0;
    low.max_tokens = 5.0;
    low.max_tokens_per_player = Some(5.0);

    let mut high = make_boss("b_high_rank");
    high.required_tokens = 2.0;
    high.priority_rank = 1.0;
    high.max_tokens = 5.0;
    high.max_tokens_per_player = Some(5.0);

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 2.0)],
        bosses: vec![high, low], // intentionally unsorted input order
        scores: scores_from(&[(
            "p1",
            &[("b_low_rank", Some(100.0)), ("b_high_rank", Some(100.0))],
        )]),
    });

    assert_eq!(result.coverage["b_low_rank"].assigned, 2);
    assert_eq!(result.coverage["b_high_rank"].assigned, 0);
    assert_eq!(result.coverage["b_high_rank"].gap, 2.0);
}

#[test]
fn run_flow_tracks_player_and_boss_usage() {
    let players = vec![make_player("p1", 2.0), make_player("p2", 2.0)];
    let mut b1 = make_boss("b1");
    b1.required_tokens = 4.0;
    b1.max_tokens = 4.0;
    let scores = scores_from(&[
        ("p1", &[("b1", Some(100.0))]),
        ("p2", &[("b1", Some(100.0))]),
    ]);

    let result = run_flow(&players, &[b1], &scores, &[2.0, 2.0], &[4.0]);
    assert_eq!(result.player_usage.len(), 2);
    assert_eq!(result.boss_usage.len(), 1);
    assert_eq!(
        result.player_usage[0] + result.player_usage[1],
        result.total_flow
    );
    assert_eq!(result.total_flow, 4);
    assert_eq!(result.total_cost, -400.0);
}

#[test]
fn json_roundtrip_matches_camelcase_schema() {
    let input_json = r#"{
        "players": [
            { "id": "p1", "name": "P1", "maxTokens": 3 },
            { "id": "p2", "name": "P2", "maxTokens": 3 }
        ],
        "bosses": [
            {
                "id": "b1",
                "name": "B1",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 4,
                "minTokens": 0,
                "maxTokens": 4,
                "priorityRank": 0,
                "maxTokensPerPlayer": 2
            }
        ],
        "scores": {
            "p1": { "b1": 100 },
            "p2": { "b1": 0 }
        }
    }"#;

    let output_json = solve_raid_assignments_json_str(input_json).expect("valid JSON");
    let parsed: SolverResult = serde_json::from_str(&output_json).expect("valid SolverResult");

    assert_eq!(parsed.total_tokens_assigned, 4);
    assert_eq!(parsed.total_score, 200.0);
    assert_eq!(parsed.coverage["b1"].percentage, 100.0);
    assert!(output_json.contains("\"totalTokensAssigned\":4"));
    assert!(output_json.contains("\"playerId\":\"p1\""));
    assert!(!output_json.contains("\"reasoning\""));
}

// ============================================================================
// JSON boundary numeric normalization & TypeScript parity tests
// ============================================================================

#[test]
fn json_accepts_and_truncates_fractional_player_max_tokens() {
    let input_json = r#"{
        "players": [
            { "id": "p1", "name": "P1", "maxTokens": 2.9 }
        ],
        "bosses": [
            {
                "id": "b1",
                "name": "B1",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 5,
                "minTokens": 0,
                "maxTokens": 5,
                "priorityRank": 0
            }
        ],
        "scores": {
            "p1": { "b1": 100 }
        }
    }"#;

    let output_json = solve_raid_assignments_json_str(input_json)
        .expect("fractional player maxTokens should parse");
    let parsed: serde_json::Value = serde_json::from_str(&output_json).expect("valid JSON");

    assert_eq!(parsed["totalTokensAssigned"], 2);
    assert_eq!(parsed["totalScore"], 200.0);
    assert_eq!(parsed["assignments"][0]["tokens"], 2);
    assert_eq!(parsed["coverage"]["b1"]["required"], 5);
    assert_eq!(parsed["coverage"]["b1"]["assigned"], 2);
    assert_eq!(parsed["coverage"]["b1"]["gap"], 3);
    assert_eq!(parsed["coverage"]["b1"]["percentage"], 40.0);
}

#[test]
fn json_accepts_fractional_boss_required_tokens_with_ts_coverage_parity() {
    let input_json = r#"{
        "players": [
            { "id": "p1", "name": "P1", "maxTokens": 5 }
        ],
        "bosses": [
            {
                "id": "b_main",
                "name": "BMain",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 2.9,
                "minTokens": 0,
                "maxTokens": 5,
                "priorityRank": 0
            },
            {
                "id": "b_sub",
                "name": "BSub",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 0.5,
                "minTokens": 0,
                "maxTokens": 5,
                "priorityRank": 0
            }
        ],
        "scores": {
            "p1": { "b_main": 100, "b_sub": 100 }
        }
    }"#;

    let output_json = solve_raid_assignments_json_str(input_json)
        .expect("fractional requiredTokens should parse");
    let parsed: serde_json::Value = serde_json::from_str(&output_json).expect("valid JSON");

    assert_eq!(parsed["totalTokensAssigned"], 2);
    assert_eq!(parsed["coverage"]["b_main"]["required"], 2.9);
    assert_eq!(parsed["coverage"]["b_main"]["assigned"], 2);
    assert_eq!(parsed["coverage"]["b_main"]["gap"], 2.9_f64 - 2.0_f64);
    assert_eq!(
        parsed["coverage"]["b_main"]["percentage"],
        (2.0_f64 / 2.9_f64) * 100.0
    );

    assert_eq!(parsed["coverage"]["b_sub"]["required"], 0.5);
    assert_eq!(parsed["coverage"]["b_sub"]["assigned"], 0);
    assert_eq!(parsed["coverage"]["b_sub"]["gap"], 0.5);
    assert_eq!(parsed["coverage"]["b_sub"]["percentage"], 0.0);
}

#[test]
fn json_accepts_fractional_boss_min_max_and_per_player_caps() {
    // minTokens: 2.9 with requiredTokens: 0 -> assigns 2
    let min_json = r#"{
        "players": [{ "id": "p1", "name": "P1", "maxTokens": 5 }],
        "bosses": [{
            "id": "b1", "name": "B1", "level": "L1", "isPrime": false,
            "requiredTokens": 0, "minTokens": 2.9, "maxTokens": 5, "priorityRank": 0
        }],
        "scores": { "p1": { "b1": 100 } }
    }"#;
    let min_out: serde_json::Value = serde_json::from_str(
        &solve_raid_assignments_json_str(min_json).expect("fractional minTokens"),
    )
    .unwrap();
    assert_eq!(min_out["totalTokensAssigned"], 2);
    assert_eq!(min_out["coverage"]["b1"]["required"], 0);
    assert_eq!(min_out["coverage"]["b1"]["assigned"], 2);
    assert_eq!(min_out["coverage"]["b1"]["gap"], 0);

    // maxTokens: 1.9 with requiredTokens: 4 -> edge cap truncates to 1
    let max_json = r#"{
        "players": [{ "id": "p1", "name": "P1", "maxTokens": 5 }],
        "bosses": [{
            "id": "b1", "name": "B1", "level": "L1", "isPrime": false,
            "requiredTokens": 4, "minTokens": 0, "maxTokens": 1.9, "priorityRank": 0
        }],
        "scores": { "p1": { "b1": 100 } }
    }"#;
    let max_out: serde_json::Value = serde_json::from_str(
        &solve_raid_assignments_json_str(max_json).expect("fractional maxTokens"),
    )
    .unwrap();
    assert_eq!(max_out["totalTokensAssigned"], 1);
    assert_eq!(max_out["coverage"]["b1"]["gap"], 3);

    // maxTokensPerPlayer: 2.9 -> truncates to 2
    let per_player_2_9 = r#"{
        "players": [{ "id": "p1", "name": "P1", "maxTokens": 5 }],
        "bosses": [{
            "id": "b1", "name": "B1", "level": "L1", "isPrime": false,
            "requiredTokens": 5, "minTokens": 0, "maxTokens": 5, "priorityRank": 0,
            "maxTokensPerPlayer": 2.9
        }],
        "scores": { "p1": { "b1": 100 } }
    }"#;
    let pp_2_9: serde_json::Value = serde_json::from_str(
        &solve_raid_assignments_json_str(per_player_2_9).expect("fractional maxTokensPerPlayer"),
    )
    .unwrap();
    assert_eq!(pp_2_9["totalTokensAssigned"], 2);

    // maxTokensPerPlayer: 0.5 (> 0, so active, then trunc(0.5) == 0 -> blocks edge)
    let per_player_sub_unit = r#"{
        "players": [{ "id": "p1", "name": "P1", "maxTokens": 5 }],
        "bosses": [{
            "id": "b1", "name": "B1", "level": "L1", "isPrime": false,
            "requiredTokens": 3, "minTokens": 0, "maxTokens": 5, "priorityRank": 0,
            "maxTokensPerPlayer": 0.5
        }],
        "scores": { "p1": { "b1": 100 } }
    }"#;
    let pp_sub: serde_json::Value = serde_json::from_str(
        &solve_raid_assignments_json_str(per_player_sub_unit).expect("sub-unit maxTokensPerPlayer"),
    )
    .unwrap();
    assert_eq!(pp_sub["totalTokensAssigned"], 0);

    // maxTokensPerPlayer: 0, -1.5, and null -> cap disabled, assigns full 3
    for cap_json in ["0", "-1.5", "null"] {
        let payload = format!(
            r#"{{
                "players": [{{ "id": "p1", "name": "P1", "maxTokens": 5 }}],
                "bosses": [{{
                    "id": "b1", "name": "B1", "level": "L1", "isPrime": false,
                    "requiredTokens": 3, "minTokens": 0, "maxTokens": 5, "priorityRank": 0,
                    "maxTokensPerPlayer": {cap_json}
                }}],
                "scores": {{ "p1": {{ "b1": 100 }} }}
            }}"#
        );
        let out: serde_json::Value = serde_json::from_str(
            &solve_raid_assignments_json_str(&payload)
                .unwrap_or_else(|e| panic!("maxTokensPerPlayer={cap_json} failed: {e}")),
        )
        .unwrap();
        assert_eq!(
            out["totalTokensAssigned"], 3,
            "maxTokensPerPlayer={cap_json} should not limit assignments"
        );
    }
}

#[test]
fn json_orders_fractional_priority_ranks_in_ascending_tiers() {
    let input_json = r#"{
        "players": [
            { "id": "p1", "name": "P1", "maxTokens": 2 }
        ],
        "bosses": [
            {
                "id": "b_later",
                "name": "BLater",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 2,
                "minTokens": 0,
                "maxTokens": 5,
                "priorityRank": 0.9
            },
            {
                "id": "b_earlier",
                "name": "BEarlier",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 2,
                "minTokens": 0,
                "maxTokens": 5,
                "priorityRank": 0.5
            }
        ],
        "scores": {
            "p1": { "b_later": 200, "b_earlier": 100 }
        }
    }"#;

    let output_json =
        solve_raid_assignments_json_str(input_json).expect("fractional priorityRank should parse");
    let parsed: serde_json::Value = serde_json::from_str(&output_json).expect("valid JSON");

    assert_eq!(parsed["coverage"]["b_earlier"]["assigned"], 2);
    assert_eq!(parsed["coverage"]["b_later"]["assigned"], 0);
}

#[test]
fn json_clamps_negative_and_sub_unit_fractional_inputs_to_zero() {
    let input_json = r#"{
        "players": [
            { "id": "p_neg_small", "name": "PN1", "maxTokens": -0.5 },
            { "id": "p_neg_large", "name": "PN2", "maxTokens": -1.5 },
            { "id": "p_sub_unit", "name": "PS", "maxTokens": 0.9 }
        ],
        "bosses": [
            {
                "id": "b1",
                "name": "B1",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 3,
                "minTokens": 0,
                "maxTokens": 5,
                "priorityRank": 0
            }
        ],
        "scores": {
            "p_neg_small": { "b1": 100 },
            "p_neg_large": { "b1": 100 },
            "p_sub_unit": { "b1": 100 }
        }
    }"#;

    let output_json = solve_raid_assignments_json_str(input_json)
        .expect("negative and sub-unit fractional inputs should parse");
    assert!(
        !output_json.contains("-0.0"),
        "empty assignment totals must not emit negative zero: {output_json}"
    );
    let parsed: serde_json::Value = serde_json::from_str(&output_json).expect("valid JSON");

    assert_eq!(parsed["totalTokensAssigned"], 0);
    assert_eq!(parsed["coverage"]["b1"]["assigned"], 0);

    // Negative requiredTokens clamps to 0 in coverage while fractional minTokens drives demand
    let neg_req_json = r#"{
        "players": [{ "id": "p1", "name": "P1", "maxTokens": 5 }],
        "bosses": [{
            "id": "b1", "name": "B1", "level": "L1", "isPrime": false,
            "requiredTokens": -1.5, "minTokens": 2.9, "maxTokens": 5, "priorityRank": -0.5
        }],
        "scores": { "p1": { "b1": 100 } }
    }"#;
    let neg_req: serde_json::Value = serde_json::from_str(
        &solve_raid_assignments_json_str(neg_req_json).expect("negative requiredTokens"),
    )
    .unwrap();
    assert_eq!(neg_req["totalTokensAssigned"], 2);
    assert_eq!(neg_req["coverage"]["b1"]["required"], 0);
    assert_eq!(neg_req["coverage"]["b1"]["assigned"], 2);
    assert_eq!(neg_req["coverage"]["b1"]["gap"], 0);
    assert_eq!(neg_req["coverage"]["b1"]["percentage"], 0.0);
}

#[test]
fn json_accepts_whole_floats_and_preserves_clean_integer_output() {
    let input_json = r#"{
        "players": [
            { "id": "p1", "name": "P1", "maxTokens": 3.0 }
        ],
        "bosses": [
            {
                "id": "b1",
                "name": "B1",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 3.0,
                "minTokens": 0.0,
                "maxTokens": 3.0,
                "priorityRank": 0.0,
                "maxTokensPerPlayer": 3.0
            }
        ],
        "scores": {
            "p1": { "b1": 100.0 }
        }
    }"#;

    let output_json =
        solve_raid_assignments_json_str(input_json).expect("whole floats should parse");
    assert!(output_json.contains("\"required\":3"));
    assert!(output_json.contains("\"assigned\":3"));
    assert!(output_json.contains("\"gap\":0"));
    assert!(output_json.contains("\"totalTokensAssigned\":3"));
}

#[test]
fn json_handles_large_finite_floats_without_overflow() {
    let input_json = r#"{
        "players": [
            { "id": "p1", "name": "P1", "maxTokens": 1e20 },
            { "id": "p2", "name": "P2", "maxTokens": 1e20 }
        ],
        "bosses": [
            {
                "id": "b1",
                "name": "B1",
                "level": "L1",
                "isPrime": false,
                "requiredTokens": 5,
                "minTokens": 0,
                "maxTokens": 1e20,
                "priorityRank": 0
            }
        ],
        "scores": {
            "p1": { "b1": 100 },
            "p2": { "b1": 50 }
        }
    }"#;

    let output_json = solve_raid_assignments_json_str(input_json)
        .expect("large finite floats should parse without overflow");
    let parsed: serde_json::Value = serde_json::from_str(&output_json).expect("valid JSON");
    assert_eq!(parsed["totalTokensAssigned"], 5);
    assert_eq!(parsed["coverage"]["b1"]["assigned"], 5);
}

#[test]
fn json_rejects_non_numeric_values() {
    let bad_payloads = [
        // string maxTokens
        r#"{"players":[{"id":"p1","name":"P1","maxTokens":"2.9"}],"bosses":[],"scores":{}}"#,
        // object requiredTokens
        r#"{"players":[],"bosses":[{"id":"b1","name":"B1","level":"L1","isPrime":false,"requiredTokens":{},"minTokens":0,"maxTokens":3,"priorityRank":0}],"scores":{}}"#,
        // boolean priorityRank
        r#"{"players":[],"bosses":[{"id":"b1","name":"B1","level":"L1","isPrime":false,"requiredTokens":2,"minTokens":0,"maxTokens":3,"priorityRank":true}],"scores":{}}"#,
        // null for required maxTokens
        r#"{"players":[{"id":"p1","name":"P1","maxTokens":null}],"bosses":[],"scores":{}}"#,
        // string maxTokensPerPlayer
        r#"{"players":[],"bosses":[{"id":"b1","name":"B1","level":"L1","isPrime":false,"requiredTokens":2,"minTokens":0,"maxTokens":3,"priorityRank":0,"maxTokensPerPlayer":"3"}],"scores":{}}"#,
    ];

    for payload in bad_payloads {
        assert!(
            solve_raid_assignments_json_str(payload).is_err(),
            "expected error for invalid payload: {payload}"
        );
    }
}

#[test]
fn direct_struct_api_matches_ts_for_non_finite_and_fractional_inputs() {
    // Non-finite priority ranks (NaN, +Inf, -Inf) and -0.0 normalize to tier 0.0,
    // which runs strictly before tier 1.0.
    let mut b_nan = make_boss("b_nan");
    b_nan.required_tokens = 2.9;
    b_nan.min_tokens = 0.0;
    b_nan.max_tokens = 5.0;
    b_nan.priority_rank = f64::NAN;

    let mut b_inf = make_boss("b_inf");
    b_inf.required_tokens = 2.9;
    b_inf.min_tokens = 0.0;
    b_inf.max_tokens = 5.0;
    b_inf.priority_rank = f64::INFINITY;

    let mut b_neg0 = make_boss("b_neg0");
    b_neg0.required_tokens = 2.0;
    b_neg0.min_tokens = 0.0;
    b_neg0.max_tokens = 5.0;
    b_neg0.priority_rank = -0.0;

    let mut b_tier1 = make_boss("b_tier1");
    b_tier1.required_tokens = 2.0;
    b_tier1.min_tokens = 0.0;
    b_tier1.max_tokens = 5.0;
    b_tier1.priority_rank = 1.0;

    let result = solve_assignments(&SolverInputs {
        players: vec![make_player("p1", 2.9)],
        bosses: vec![b_tier1, b_nan, b_neg0, b_inf],
        scores: scores_from(&[(
            "p1",
            &[
                ("b_nan", Some(50.0)),
                ("b_neg0", Some(75.0)),
                ("b_inf", Some(100.0)),
                ("b_tier1", Some(500.0)),
            ],
        )]),
    });

    assert_eq!(result.total_tokens_assigned, 2);
    assert_eq!(result.coverage["b_inf"].assigned, 2);
    assert_eq!(result.coverage["b_inf"].required, 2.9);
    assert_eq!(result.coverage["b_inf"].gap, 2.9_f64 - 2.0_f64);
    assert_eq!(result.coverage["b_tier1"].assigned, 0);

    // Direct run_flow normalizes fractional caps and negative scores
    let players = vec![make_player("p1", 2.9)];
    let mut boss = make_boss("b1");
    boss.max_tokens = 5.0;
    let flow_res = run_flow(
        &players,
        &[boss],
        &scores_from(&[("p1", &[("b1", Some(-25.5))])]),
        &[2.9],
        &[1.9],
    );
    assert_eq!(flow_res.total_flow, 1);
    assert_eq!(flow_res.total_cost, 0.0);
    assert!(flow_res.total_cost.is_sign_positive());
    assert_eq!(flow_res.assignments[0].tokens, 1);
    assert_eq!(flow_res.assignments[0].score, 0.0);
}
