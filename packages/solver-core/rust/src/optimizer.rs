//! Greedy selection in requested boss order. Lineups and per-boss picks are
//! one-based, with zero reserved for skipped rows and unassigned bosses.
use crate::lineup::lineup_missing;

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
#[allow(clippy::too_many_arguments)]
pub fn optimizer_choices(
    ends: &[u32],
    lineups: &[u32],
    damage: &[f64],
    offsets: &[u32],
    units: &[u32],
    owned: &[u8],
    minimum: f64,
    reuse: bool,
) -> Vec<u32> {
    if lineups.len() != damage.len()
        || lineups.len() > 12_500
        || ends.len() > 5000
        || ends.last().copied() != Some(lineups.len() as u32)
        || !ends.is_sorted()
        || !(0.0..=100.0).contains(&minimum)
        || offsets.len() > 5001
        || offsets.windows(2).any(|w| w[1].saturating_sub(w[0]) > 64)
        || lineups.iter().any(|&id| id as usize >= offsets.len())
    {
        return vec![];
    }
    let missing = lineup_missing(offsets, units, owned, 1);
    if missing.is_empty() {
        return vec![];
    }
    let members = |id: u32| {
        let i = id as usize;
        &units[offsets[i - 1] as usize..offsets[i] as usize]
    };
    let coverage: Vec<_> = missing
        .iter()
        .enumerate()
        .map(|(i, &n)| {
            let size = members(i as u32 + 1).len();
            if size == 0 {
                0.0
            } else {
                (size - n as usize) as f64 / size as f64 * 100.0
            }
        })
        .collect();
    let mut used = vec![false; owned.len()];
    let mut picks = Vec::with_capacity(ends.len());
    let mut start = 0;
    for &end in ends {
        let end = end as usize;
        let mut best = -1.0;
        let mut pick = 0;
        for i in start..end {
            let id = lineups[i];
            if id == 0 || damage[i] == 0.0 {
                continue;
            }
            let score = coverage[id as usize - 1];
            let weighted = score * 0.3 + (damage[i] / 1_000_000.0) * 0.7;
            if score >= minimum
                && weighted > best
                && (reuse || !members(id).iter().any(|&u| used[u as usize]))
            {
                best = weighted;
                pick = i - start + 1;
            }
        }
        if !reuse && pick != 0 {
            for &u in members(lineups[start + pick - 1]) {
                used[u as usize] = true;
            }
        }
        picks.push(pick as u32);
        start = end;
    }
    picks
}

#[cfg(test)]
mod tests {
    use super::optimizer_choices;

    #[test]
    fn reserves_missing_units_only_after_selection() {
        let choose = |reuse, minimum| {
            optimizer_choices(
                &[2, 2, 5],
                &[1, 2, 3, 2, 4],
                &[30e6, 1., 31e6, 1., 1.],
                &[0, 2, 3, 5, 6],
                &[0, 1, 2, 3, 1, 3],
                &[1, 0, 1, 1],
                minimum,
                reuse,
            )
        };
        assert_eq!(choose(false, 50.), [1, 0, 2]);
        assert_eq!(choose(true, 50.), [1, 0, 1]);
        assert_eq!(choose(false, 50.01), [2, 0, 3]);
    }

    #[test]
    fn rejects_invalid_ranges_and_references() {
        for (ends, id, unit) in [([2, 1], 1, 0), ([0, 1], 2, 0), ([1, 1], 1, 1)] {
            assert!(
                optimizer_choices(&ends, &[id], &[1.], &[0, 1], &[unit], &[1], 0., false)
                    .is_empty()
            );
        }
    }
}
