/// Reduce one encounter in source order. Rows contain bonus, damage (NaN
/// means absent), creation time in milliseconds and a nonempty-team flag.
/// Return five display indices, best team (or first), highest damage and
/// the count strictly above the optional benchmark.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn seasonal_replays(input: &[f64], benchmark: f64) -> Vec<u32> {
    let (rows, tail) = input.as_chunks::<4>();
    if !tail.is_empty() || !(5..=2500).contains(&rows.len()) {
        return vec![];
    }
    let mut top = [(f64::NEG_INFINITY, 0); 5];
    let mut team = None;
    let mut highest = (f64::NEG_INFINITY, f64::NEG_INFINITY, 0);
    let mut above = 0;
    for (i, &[bonus, damage, created, units]) in rows.iter().enumerate() {
        let score =
            bonus + if damage.is_nan() { 0.0 } else { damage } + created / 100_000_000_000.0;
        if !score.is_finite() || !matches!(units, 0.0 | 1.0) {
            return vec![];
        }
        let index = i as u32;
        if score > top[4].0 {
            let slot = top.partition_point(|&(other, _)| other >= score);
            top[slot..].rotate_right(1);
            top[slot] = (score, index);
        }
        if units == 1.0 && team.is_none_or(|(best, _)| score > best) {
            team = Some((score, index));
        }
        // The original reduction visits rows in descending score order.
        let value = if damage.is_nan() { -1.0 } else { damage };
        if value > highest.0 || (value == highest.0 && score > highest.1) {
            highest = (value, score, index);
        }
        above += u32::from(damage > benchmark);
    }
    let mut result = top.map(|(_, index)| index).to_vec();
    result.extend([team.unwrap_or(top[0]).1, highest.2, above]);
    result
}

/// Rows are season, Mythic flag, zero-based set, encounter, damage and loop.
/// Emit [first hit, damage, samples, loop count] followed by sorted
/// [loop, tokens] pairs for each slot in first-seen order. Empty asks the
/// caller to use its original calculation, including for nonstandard keys.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn seasonal_battle_metrics(hits: &[f64]) -> Vec<f64> {
    use std::collections::BTreeMap;

    #[derive(Default)]
    struct Slot {
        first: usize,
        damage: f64,
        samples: usize,
        loops: BTreeMap<i32, usize>,
    }

    let (rows, tail) = hits.as_chunks::<6>();
    if !tail.is_empty() || rows.len() > 10_000 {
        return vec![];
    }
    let mut seasons = BTreeMap::new();
    let mut slots = Vec::new();
    for (i, &[season, mythic, set, encounter, damage, lap]) in rows.iter().enumerate() {
        if season != f64::from(season as u32)
            || !matches!(mythic, 0. | 1.)
            || !matches!(set, 0. | 1. | 2. | 3. | 4.)
            || !matches!(encounter, 0. | 1. | 2.)
            || !damage.is_finite()
            || damage < 0.
            || lap != f64::from(lap as i32)
        {
            return vec![];
        }
        // Two rarities, five sets and three encounters per set.
        let index = (mythic as usize * 5 + set as usize) * 3 + encounter as usize;
        let entries = seasons.entry(season as u32).or_insert([None; 30]);
        let slot = entries[index].get_or_insert_with(|| {
            slots.push(Slot {
                first: i,
                ..Slot::default()
            });
            slots.len() - 1
        });
        let slot = &mut slots[*slot];
        slot.damage += damage;
        if !slot.damage.is_finite() {
            return vec![];
        }
        slot.samples += 1;
        *slot.loops.entry(lap as i32).or_default() += 1;
    }

    let mut result = Vec::with_capacity(slots.len() * 6);
    for slot in slots {
        result.extend([
            slot.first as f64,
            slot.damage,
            slot.samples as f64,
            slot.loops.len() as f64,
        ]);
        for (lap, tokens) in slot.loops {
            result.extend([f64::from(lap), tokens as f64]);
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::{seasonal_battle_metrics, seasonal_replays};

    #[test]
    fn counts_zero_damage_and_orders_loops_without_reordering_hits() {
        let hits = [
            [3., 1., 4., 2., 9_007_199_254_740_992., 7.],
            [3., 1., 4., 0., 0., 1.],
            [3., 1., 4., 2., 1., -1.],
            [3., 1., 4., 2., 1., -1.],
            [3., 0., 4., 2., 3.5, 2.],
            [2., 1., 4., 2., 4., 0.],
            [3., 1., 0., 2., 5., 0.],
        ];
        let output = seasonal_battle_metrics(hits.as_flattened());
        assert_eq!(
            &output[..8],
            &[0., 9_007_199_254_740_992., 3., 2., -1., 2., 7., 1.]
        );
        assert_eq!(
            &output[8..],
            [
                [1., 0., 1., 1., 1., 1.],
                [4., 3.5, 1., 1., 2., 1.],
                [5., 4., 1., 1., 0., 1.],
                [6., 5., 1., 1., 0., 1.],
            ]
            .as_flattened()
        );
    }

    #[test]
    fn rejects_partial_batches_invalid_indices_and_overflow() {
        let hit = [1., 0., 0., 0., 1., 0.];
        assert!(seasonal_battle_metrics(&hit[..5]).is_empty());
        for (column, bad) in [
            (0, 1.5),
            (1, 2.),
            (2, 5.),
            (3, -1.),
            (4, -1.),
            (4, f64::INFINITY),
            (5, 0.5),
        ] {
            let mut hits = [hit; 2];
            hits[1][column] = bad;
            assert!(seasonal_battle_metrics(hits.as_flattened()).is_empty());
        }
        let mut large = hit;
        large[4] = f64::MAX;
        assert!(seasonal_battle_metrics(&large.repeat(2)).is_empty());
        assert_eq!(
            seasonal_battle_metrics(&hit.repeat(10_000)),
            [0., 10_000., 10_000., 1., 0., 10_000.]
        );
        assert!(seasonal_battle_metrics(&hit.repeat(10_001)).is_empty());
    }

    #[test]
    fn stable_ties_and_team_below_display_cutoff() {
        let mut rows = [[0., 10., 0., 0.]; 6];
        rows[3][2] = 1000.;
        rows[5] = [0., f64::NAN, 0., 1.];
        let input = rows.as_flattened();
        assert_eq!(seasonal_replays(input, 9.), [3, 0, 1, 2, 4, 5, 3, 5]);
        assert!(seasonal_replays(&input[1..], 9.).is_empty());
    }
}
