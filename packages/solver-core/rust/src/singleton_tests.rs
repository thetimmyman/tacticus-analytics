use super::*;

fn stage(scores: &[Option<f64>], demand: f64) -> SolverInputs {
    let players: Vec<_> = (0..scores.len())
        .map(|i| SolverPlayer {
            id: format!("p{i}"),
            name: String::new(),
            max_tokens: 4.9,
        })
        .collect();
    let boss = SolverBoss {
        id: "main".into(),
        name: String::new(),
        level: String::new(),
        is_prime: false,
        required_tokens: demand,
        min_tokens: 0.0,
        max_tokens: 5.9,
        priority_rank: 1.5,
        max_tokens_per_player: Some(2.8),
    };
    let scores = players
        .iter()
        .zip(scores)
        .map(|(player, score)| {
            (
                player.id.clone(),
                BTreeMap::from([(boss.id.clone(), *score)]),
            )
        })
        .collect();
    SolverInputs {
        players,
        bosses: vec![boss],
        scores,
    }
}

fn compare(input: &SolverInputs) -> SolverResult {
    let actual = solve_raid_assignments(input);
    assert_eq!(actual, solve_with_flow(input, run_graph), "{input:?}");
    actual
}

#[test]
fn singleton_preserves_order_and_skips_networks() {
    let mut input = stage(&[Some(0.0), None, Some(9.0), Some(9.0)], 5.9);
    input.players[3].id = "p2".into();
    let before = flow::NETWORKS.get();
    let result = solve_raid_assignments(&input);
    assert_eq!(flow::NETWORKS.get(), before);
    assert_eq!(result, solve_with_flow(&input, run_graph));
    assert_eq!(flow::NETWORKS.get() - before, 1);
    assert_eq!(result.assignments.len(), 2);
    assert_eq!(result.assignments[0].player_id, "p0");
    assert_eq!(result.assignments[0].tokens, 1);
    assert_eq!(result.assignments[1].tokens, 4);
    assert_eq!(result.total_score, 36.0);
}

#[test]
fn ordered_epsilon_chain_and_fractional_residuals() {
    let mut input = stage(&[Some(1.0), Some(1.00000000075), Some(1.0000000015)], 1.9);
    assert_eq!(compare(&input).assignments[0].player_id, "p2");
    input.players[2].max_tokens = 1.9;
    input.bosses.push(SolverBoss {
        priority_rank: 2.5,
        min_tokens: 3.9,
        ..input.bosses[0].clone()
    });
    let result = compare(&input);
    assert_eq!(result.total_tokens_assigned, 4);
    assert_eq!(result.assignments[1].player_id, "p0");
    assert_eq!(result.assignments[1].tokens, 2);
    let caps = [1.9, 2.8, 0.9];
    assert_eq!(
        run_flow(
            &input.players,
            &input.bosses[..1],
            &input.scores,
            &caps,
            &[3.8]
        ),
        run_graph(
            &input.players,
            &input.bosses[..1],
            &input.scores,
            &[1, 2, 0],
            &[3]
        )
    );
}

#[test]
fn seeded_ranked_stages_match_full_graph() {
    let mut seed = 7919_u32;
    let mut pick = |n: usize| {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (seed >> 8) as usize % n
    };
    let limits = [0.0, 0.8, 1.9, 3.0, 6.5, 19.0];
    let values = [
        None,
        Some(-1.0),
        Some(0.0),
        Some(2.25),
        Some(2.2500000005),
        Some(7.3),
    ];
    for _ in 0..512 {
        let mut input = stage(&[None; 8], 0.0);
        let template = input.bosses.pop().unwrap();
        for player in &mut input.players {
            player.max_tokens = limits[pick(limits.len())];
        }
        for i in 0..=pick(4) {
            let id = format!("b{i}");
            for row in input.scores.values_mut() {
                if pick(5) != 0 {
                    row.insert(id.clone(), values[pick(values.len())]);
                }
            }
            input.bosses.push(SolverBoss {
                id,
                priority_rank: pick(4) as f64 / 2.0,
                required_tokens: limits[pick(limits.len())],
                min_tokens: limits[pick(3)],
                max_tokens: limits[pick(limits.len())],
                max_tokens_per_player: (pick(2) == 0).then(|| limits[pick(limits.len())]),
                ..template.clone()
            });
        }
        compare(&input);
    }
}
