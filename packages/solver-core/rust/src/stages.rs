//! Forward allocation for projected raid stages. Indices are local to a single solve.
use crate::{
    accrued_tokens, solve_raid_assignments, token_bank, SolverBoss, SolverInputs, SolverPlayer,
    MAX_SAFE_INT_F64,
};

fn whole(value: f64) -> bool {
    (0.0..=MAX_SAFE_INT_F64).contains(&value) && value.fract() == 0.
}

/// Banks: available, reserved, current. Stages: active count, hard flag, elapsed seconds.
/// Each active encounter carries required and maximum tokens then roster-order damage.
/// Emit zero for a skipped stage, otherwise assignment count + 1 followed by triples
/// (roster index, active encounter index, tokens) in the solver's original order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn solve_stages(
    banks: &[f64],
    stages: &[f64],
    encounters: &[f64],
    max_tokens: f64,
    regen_seconds: f64,
    per_boss: f64,
) -> Vec<u32> {
    let (players, tail) = banks.as_chunks::<3>();
    let (sequence, extra) = stages.as_chunks::<3>();
    if !tail.is_empty()
        || !extra.is_empty()
        || !(1..=30).contains(&players.len())
        || !(1..=50).contains(&sequence.len())
        || !whole(max_tokens)
        || !(1.0..=u32::MAX as f64).contains(&max_tokens)
        || !whole(per_boss)
        || per_boss < 1.
        || !regen_seconds.is_finite()
        || regen_seconds <= 0.
        || players.iter().any(|&[free, held, current]| {
            !whole(free)
                || !whole(held)
                || !whole(free + held)
                || !whole(current)
                || current > max_tokens
        })
    {
        return vec![];
    }
    let width = players.len() + 2;
    let mut rows = encounters.chunks_exact(width);
    if !rows.remainder().is_empty() || rows.len() > 3 * sequence.len() {
        return vec![];
    }
    let mut remaining = players.to_vec();
    let mut allocated = vec![0.; players.len()];
    let mut trace = Vec::with_capacity(sequence.len());
    // Keep the solver's string keys and score maps local to this batch. Rewrite
    // every active cell, including missing edges, when the next loop starts.
    let ids: Vec<_> = (0..players.len()).map(|i| i.to_string()).collect();
    let mut input = SolverInputs {
        players: Vec::with_capacity(players.len()),
        bosses: Vec::with_capacity(3),
        scores: ids
            .iter()
            .map(|id| {
                let slots = (0..3).map(|slot| (slot.to_string(), None)).collect();
                (id.clone(), slots)
            })
            .collect(),
    };
    for &[count, hard, elapsed] in sequence {
        if !whole(count) || count > 3. || !matches!(hard, 0. | 1.) || !elapsed.is_finite() {
            return vec![];
        }
        if count == 0. {
            trace.push(0);
            continue;
        }
        input.players.clear();
        input.bosses.clear();
        let accrued = accrued_tokens(elapsed, regen_seconds);
        for (i, &[free, held, current]) in remaining.iter().enumerate() {
            let budget = if hard == 1. { free + held } else { free };
            let cap = budget.min(token_bank(current, allocated[i], accrued, max_tokens));
            if cap > 0. {
                input.players.push(SolverPlayer {
                    id: ids[i].clone(),
                    name: String::new(),
                    max_tokens: cap,
                });
            }
        }
        for slot in 0..count as usize {
            let Some(&[required, maximum, ref damage @ ..]) = rows.next() else {
                return vec![];
            };
            if !whole(required) || !whole(maximum) || required > maximum {
                return vec![];
            }
            let id = slot.to_string();
            for (i, &score) in damage.iter().enumerate() {
                if !score.is_finite() || score < 0. {
                    return vec![];
                }
                let cell = input
                    .scores
                    .get_mut(&ids[i])
                    .and_then(|row| row.get_mut(&id))
                    .expect("preallocated score");
                *cell = (score > 0.).then_some(score);
            }
            // Validated projections already include the minimum and officer cap.
            input.bosses.push(SolverBoss {
                id,
                name: String::new(),
                level: String::new(),
                is_prime: slot != 0,
                required_tokens: required,
                min_tokens: required,
                max_tokens: maximum,
                priority_rank: f64::from(slot == 0),
                max_tokens_per_player: Some(per_boss),
            });
        }
        if input.players.is_empty() {
            trace.push(0);
            continue;
        }
        let result = solve_raid_assignments(&input);
        trace.push(1 + result.assignments.len() as u32);
        for assignment in result.assignments {
            let i: usize = assignment.player_id.parse().expect("roster index");
            let slot: u32 = assignment.boss_id.parse().expect("encounter index");
            let [free, held, _] = &mut remaining[i];
            let tokens = assignment.tokens as f64;
            let reserved = if hard == 1. { held.min(tokens) } else { 0. };
            *held -= reserved;
            *free -= tokens - reserved;
            allocated[i] += tokens;
            trace.extend([i as u32, slot, assignment.tokens as u32]);
        }
    }
    if rows.len() != 0 {
        return vec![];
    }
    trace
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hard_stage_spends_reservations_first_and_regeneration_rounds_down() {
        let banks = [1., 2., 2., 1., 0., 1.];
        let stages = [
            1., 0., 0., 0., 1., 0., 2., 1., 9.999, 1., 1., 10., 1., 0., 20.,
        ];
        let targets = [
            1., 2., 100., 50., // easy main takes the only free token of the first player
            2., 4., 40., 80., 1., 2., 90., 0., // prime first, then second player on main
            1., 2., 70., 0., 1., 2., 70., 100.,
        ];
        assert_eq!(
            solve_stages(&banks, &stages, &targets, 3., 10., 3.),
            [2, 0, 0, 1, 0, 3, 0, 1, 1, 1, 0, 1, 2, 0, 0, 1, 0]
        );
    }

    #[test]
    fn stable_ties_missing_edges_and_per_boss_caps() {
        let banks = [3., 0., 3., 3., 0., 3.];
        let stages = [1., 0., 0., 1., 0., 0., 1., 0., 0.];
        let targets = [3., 3., 1., 1., 2., 2., 0., 0., 2., 2., 0., 2.];
        assert_eq!(
            solve_stages(&banks, &stages, &targets, 3., 10., 2.),
            [3, 0, 0, 2, 1, 0, 1, 1, 2, 1, 0, 2]
        );
    }

    #[test]
    fn refuses_partial_or_invalid_inputs_including_the_last_stage() {
        let run = |banks: &[f64], stages: &[f64], encounters: &[f64]| {
            solve_stages(banks, stages, encounters, 3., 10., 3.)
        };
        let bank = [2., 0., 2.];
        let stage = [1., 0., 0.];
        let target = [2., 2., 1.];
        assert!(run(&bank[..2], &stage, &target).is_empty());
        assert!(run(&[1.5, 0., 2.], &stage, &target).is_empty());
        assert!(run(&bank, &stage[..2], &target).is_empty());
        assert!(run(&bank, &[1., 0., f64::NAN], &target).is_empty());
        assert!(run(&bank, &stage, &target[..2]).is_empty());
        assert!(run(&bank, &stage, &target.repeat(2)).is_empty());
        assert!(run(&bank, &stage.repeat(2), &[2., 2., 1., 1., 2., f64::NAN]).is_empty());
    }
}
