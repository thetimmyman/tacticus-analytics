use crate::target_history::{Cohort, Damage, COHORTS};
use crate::token_performance::token_performance;

/// Baseline hits (boss, observed HP, damage, sweep) are season-selected and
/// may be from a different population than the player hits. Slots contain
/// the cohort and the three configured HP values for a main and its primes.
/// Emit (HP, attacks, tokens, cohort mean, cohort samples) by boss, then
/// the existing player and loop totals. No player identifiers cross the ABI.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn guild_token_performance(
    baseline: &[f64],
    slots: &[f64],
    players: &[f64],
    bosses: &[u32],
    loops: usize,
) -> Vec<f64> {
    let (hits, hit_tail) = baseline.as_chunks::<4>();
    let (slots, slot_tail) = slots.as_chunks::<4>();
    if !hit_tail.is_empty()
        || !slot_tail.is_empty()
        || hits.len() > 10_000
        || slots.is_empty()
        || slots.len() > hits.len()
        || players.len() > 4 * 10_000
        || bosses.len() > players.len() / 4
        || slots.iter().any(|row| {
            row[0].fract() != 0.
                || !(0.0..COHORTS as f64).contains(&row[0])
                || row[1..].iter().any(|hp| !hp.is_finite() || *hp < 0.)
        })
    {
        return vec![];
    }

    let mut peaks = vec![0.0_f64; slots.len()];
    let mut last_main = [None; COHORTS / 3];
    let mut damage = vec![Damage::default(); slots.len()];
    let mut order = Vec::with_capacity(slots.len());
    for &[boss, hp, value, sweep] in hits {
        let i = boss as usize;
        if i >= slots.len()
            || boss != i as f64
            || !hp.is_finite()
            || !value.is_finite()
            || !matches!(sweep, 0. | 1.)
        {
            return vec![];
        }
        let cohort = slots[i][0] as usize;
        // Sweeps still supply peak HP and select the last paired main.
        if cohort.is_multiple_of(3) {
            last_main[cohort / 3] = Some(i);
        } else {
            peaks[i] = peaks[i].max(hp);
        }
        if sweep == 0. {
            if damage[i].attacks == 0 {
                order.push(i);
            }
            damage[i].add(value);
        }
    }

    let mut cohorts = [Cohort::default(); COHORTS];
    let mut output = vec![0.; 5 * slots.len()];
    let (stats, _) = output.as_chunks_mut::<5>();
    for i in order {
        let cohort = slots[i][0] as usize;
        let encounter = cohort % 3;
        let hp = if encounter == 0 {
            slots[i][1]
        } else if peaks[i] > 0. {
            peaks[i]
        } else {
            last_main[cohort / 3].map_or(0., |main| slots[main][1 + encounter])
        };
        if hp == 0. {
            continue;
        }
        stats[i][0] = hp;
        stats[i][1] = damage[i].attacks as f64;
        let average = damage[i].average();
        if !average.is_finite() {
            return vec![];
        }
        if average > 0. {
            let Some(tokens) = cohorts[cohort].include(hp, damage[i]) else {
                return vec![];
            };
            stats[i][2] = tokens;
        }
    }
    for (row, slot) in stats.iter_mut().zip(slots) {
        if row[0] > 0. {
            let cohort = cohorts[slot[0] as usize];
            row[3] = cohort.mean();
            row[4] = cohort.samples as f64;
        }
    }

    let mut references = Vec::with_capacity(bosses.len());
    for &boss in bosses {
        // A guild player may have no matching cluster baseline.
        let i = boss as usize;
        if boss == u32::MAX {
            references.push(0.);
        } else if i >= stats.len() {
            return vec![];
        } else {
            references.push(if stats[i][2] > 0. {
                damage[i].average()
            } else {
                0.
            });
        }
    }
    let totals = token_performance(players, &references, loops);
    if totals.is_empty() || totals.iter().any(|v| !v.is_finite()) {
        return vec![];
    }
    output.extend(totals);
    output
}

#[cfg(test)]
mod tests {
    use super::guild_token_performance;

    #[test]
    fn uses_baseline_peaks_last_main_and_unweighted_cohorts_before_player_gates() {
        let slots = [
            [0., 500., 100., 200.],
            [0., 500., 300., 45.],
            [1., 0., 0., 0.],
            [2., 0., 0., 0.],
            [0., 100., 0., 0.],
            [29., 0., 0., 0.],
        ];
        let hits = [
            [2., 150., 20., 1.],
            [3., 0., 5., 0.],
            [2., 100., 25., 0.],
            [0., 200., 100., 0.],
            [1., 500., 10., 0.],
            [1., 500., 40., 0.],
            [4., 0., 0., 0.],
            [1., 500., 1., 1.],
            [5., 250., 20., 1.],
        ];
        let players = [
            [0., 0., 40., 0.],
            [0., 0., 39., 1.],
            [0., 0., 40., 1.],
            [1., -1., 9., 1.],
            [2., -1., 99., 1.],
        ];
        let result = guild_token_performance(
            hits.as_flattened(),
            slots.as_flattened(),
            players.as_flattened(),
            &[1, 3, u32::MAX],
            1,
        );
        assert_eq!(
            &result[..30],
            [
                [500., 1., 5., 12.5, 3.],
                [500., 2., 20., 12.5, 3.],
                [150., 1., 6., 6., 1.],
                [45., 1., 9., 9., 1.],
                [100., 1., 0., 12.5, 3.],
                [0.; 5],
            ]
            .as_flattened()
        );
        assert_eq!(&result[30..], &[80., 2., 9., 1., 0., 0., 80., 2.]);
    }

    #[test]
    fn sums_cohorts_in_first_ordinary_hit_order_even_when_a_sweep_comes_first() {
        let slots = [[0., 1e16, 0., 0.], [0., 1., 0., 0.], [0., 1., 0., 0.]];
        let hits = [
            [0., 10., 1., 1.],
            [1., 1., 1., 0.],
            [2., 1., 1., 0.],
            [0., 10., 1., 0.],
        ];
        let result = guild_token_performance(
            hits.as_flattened(),
            slots.as_flattened(),
            &[0., -1., 1., 0.],
            &[0],
            0,
        );
        assert_eq!(result[3], (2. + 1e16) / 3.);
    }

    #[test]
    fn rejects_invalid_slots_hits_and_player_dimensions_as_one_batch() {
        let row = [0., 0., 2., 0.];
        let slot = [0., 100., 0., 0.];
        let run = |hits: &[f64], slots: &[f64]| guild_token_performance(hits, slots, &row, &[0], 1);
        assert_eq!(run(&row, &slot), [100., 1., 50., 50., 1., 2., 1., 2., 1.]);
        for bad in [
            &row[..3],
            &[1., 0., 1., 0.],
            &[0.5, 0., 1., 0.],
            &[0., f64::INFINITY, 1., 0.],
            &[0., 0., f64::NAN, 0.],
            &[0., 0., 1., 2.],
        ] {
            assert!(run(bad, &slot).is_empty());
        }
        for bad in [
            &slot[..3],
            &[-1., 0., 0., 0.],
            &[30., 0., 0., 0.],
            &[0., 0., f64::NAN, 0.],
        ] {
            assert!(run(&row, bad).is_empty());
        }
        assert!(run(&row.repeat(10_001), &slot).is_empty());
        assert!(guild_token_performance(&row, &slot, &row, &[1], 1).is_empty());
        assert!(guild_token_performance(&row, &slot, &row, &[0], 0).is_empty());
        assert!(guild_token_performance(&row, &slot, &row[..3], &[0], 1).is_empty());
    }
}
