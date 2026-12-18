use std::collections::{BTreeMap, HashMap};

use solver_core::{
    merge_assignments, run_flow, solve_assignments, solve_raid_assignments,
    solve_raid_assignments_json_str, MinCostFlow, ScoreMatrix, SolverAssignment, SolverBoss,
    SolverInputs, SolverPlayer, SolverResult,
};

fn make_player(id: &str, max_tokens: i64) -> SolverPlayer {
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
        required_tokens: 2,
        min_tokens: 1,
        max_tokens: 3,
        priority_rank: 0,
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
        players: vec![make_player("p1", 3)],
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
    b1.required_tokens = 4;
    b1.min_tokens = 0;
    b1.max_tokens = 5;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 3), make_player("p2", 3)],
        bosses: vec![b1],
        scores: scores_from(&[("p1", &[("b1", None)]), ("p2", &[])]),
    });

    assert!(result.assignments.is_empty());
    assert_eq!(result.total_tokens_assigned, 0);
    let cov = &result.coverage["b1"];
    assert_eq!(cov.required, 4);
    assert_eq!(cov.assigned, 0);
    assert_eq!(cov.gap, 4);
    assert_eq!(cov.percentage, 0.0);
}

#[test]
fn keeps_explicit_zero_scores_eligible_as_last_resort() {
    let mut b1 = make_boss("b1");
    b1.required_tokens = 4;
    b1.max_tokens = 4;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("hasData", 1), make_player("zeroData", 3)],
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
    b1.required_tokens = 5;
    b1.max_tokens = 5;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![
            make_player("hasData", 1),
            make_player("missingData", 3),
            make_player("nullData", 3),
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
    b1.required_tokens = 0;
    b1.min_tokens = 0;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 3)],
        bosses: vec![b1],
        scores: scores_from(&[("p1", &[("b1", Some(100.0))])]),
    });
    assert!(result.assignments.is_empty());
    assert_eq!(result.total_tokens_assigned, 0);
    let cov = &result.coverage["b1"];
    assert_eq!(cov.required, 0);
    assert_eq!(cov.assigned, 0);
    assert_eq!(cov.gap, 0);
    assert_eq!(cov.percentage, 0.0);
}

#[test]
fn honors_min_tokens_floor_when_required_tokens_is_zero() {
    let mut b1 = make_boss("b1");
    b1.required_tokens = 0;
    b1.min_tokens = 2;
    b1.max_tokens = 5;

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 3)],
        bosses: vec![b1],
        scores: scores_from(&[("p1", &[("b1", Some(100.0))])]),
    });
    assert_eq!(result.coverage["b1"].assigned, 2);
}

#[test]
fn clamps_negative_player_max_tokens_to_zero() {
    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", -5)],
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
        make_player("p1", 20),
        make_player("p2", 20),
        make_player("p3", 20),
    ];
    let mut boss = make_boss("boss1");
    boss.required_tokens = 9;
    boss.min_tokens = 0;
    boss.max_tokens = 20;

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
        make_player("p1", 20),
        make_player("p2", 20),
        make_player("p3", 20),
        make_player("p4", 20),
    ];
    let mut boss = make_boss("boss1");
    boss.required_tokens = 9;
    boss.min_tokens = 0;
    boss.max_tokens = 20;
    boss.max_tokens_per_player = Some(3);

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
    let players: Vec<SolverPlayer> = (1..=5).map(|i| make_player(&format!("p{i}"), 20)).collect();
    let mut boss = make_boss("boss1");
    boss.required_tokens = 9;
    boss.min_tokens = 0;
    boss.max_tokens = 20;
    boss.max_tokens_per_player = Some(1);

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
    low.required_tokens = 2;
    low.priority_rank = 0;
    low.max_tokens = 5;
    low.max_tokens_per_player = Some(5);

    let mut high = make_boss("b_high_rank");
    high.required_tokens = 2;
    high.priority_rank = 1;
    high.max_tokens = 5;
    high.max_tokens_per_player = Some(5);

    let result = solve_raid_assignments(&SolverInputs {
        players: vec![make_player("p1", 2)],
        bosses: vec![high, low], // intentionally unsorted input order
        scores: scores_from(&[(
            "p1",
            &[("b_low_rank", Some(100.0)), ("b_high_rank", Some(100.0))],
        )]),
    });

    assert_eq!(result.coverage["b_low_rank"].assigned, 2);
    assert_eq!(result.coverage["b_high_rank"].assigned, 0);
    assert_eq!(result.coverage["b_high_rank"].gap, 2);
}

#[test]
fn run_flow_tracks_player_and_boss_usage() {
    let players = vec![make_player("p1", 2), make_player("p2", 2)];
    let mut b1 = make_boss("b1");
    b1.required_tokens = 4;
    b1.max_tokens = 4;
    let scores = scores_from(&[("p1", &[("b1", Some(100.0))]), ("p2", &[("b1", Some(100.0))])]);

    let result = run_flow(&players, &[b1], &scores, &[2, 2], &[4]);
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
