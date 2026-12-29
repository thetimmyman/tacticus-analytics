//! One-swap membership for normalized teams. IDs 1 through 6 denote the current team.

/// The baseline is a source index, or the row count for an absent team.
/// Return its one-based DAG rank (zero if absent), then the strictly better
/// source indices in stable damage order. Ties preceding the baseline affect
/// its rank even though they cannot be upgrades.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn upgrade_candidates(damage: &[f64], baseline: usize) -> Vec<u32> {
    if damage.is_empty() || damage.len() > 10_000 || baseline > damage.len() {
        return vec![];
    }
    let cutoff = damage.get(baseline).copied().unwrap_or_default();
    let mut result = vec![0];
    let mut rank = 1;
    for (i, &value) in damage.iter().enumerate() {
        if !value.is_finite() {
            return vec![];
        }
        if value > cutoff {
            result.push(i as u32);
            rank += 1;
        } else if value == cutoff && i < baseline {
            rank += 1;
        }
    }
    if baseline < damage.len() {
        result[0] = rank;
    }
    result[1..].sort_by(|&a, &b| damage[b as usize].partial_cmp(&damage[a as usize]).unwrap());
    result
}

/// One (removed, added) pair per row, or two zeros for a non-swap.
/// Invalid encoding rejects the entire batch.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn team_swaps(offsets: &[u32], units: &[u32]) -> Vec<u32> {
    if !(2..=10_001).contains(&offsets.len())
        || offsets[0] != 0
        || units.len() > 60_000
        || offsets.last().copied().map(|n| n as usize) != Some(units.len())
        || !offsets.is_sorted()
    {
        return Vec::new();
    }
    let mut pairs = Vec::with_capacity(2 * (offsets.len() - 1));
    for bounds in offsets.windows(2) {
        let row = &units[bounds[0] as usize..bounds[1] as usize];
        if row.len() > 6 {
            return Vec::new();
        }
        let mut missing = 0b11_1111_u32;
        let mut incoming = 0;
        for (index, &id) in row.iter().enumerate() {
            if id == 0 || id as usize > units.len() + 6 || row[..index].contains(&id) {
                return Vec::new();
            }
            if id <= 6 {
                missing &= !(1 << (id - 1));
            } else {
                incoming = id;
            }
        }
        if row.len() == 6 && missing.is_power_of_two() {
            pairs.extend([missing.trailing_zeros() + 1, incoming]);
        } else {
            pairs.extend([0, 0]);
        }
    }
    pairs
}

#[cfg(test)]
mod tests {
    use super::{team_swaps, upgrade_candidates};

    #[test]
    fn ranks_only_better_rows_and_counts_earlier_ties() {
        let damage = [2., 3., 2., 4., 3., 2., -1.];
        assert_eq!(upgrade_candidates(&damage, 2), [5, 3, 1, 4]);
        assert_eq!(upgrade_candidates(&damage, 3), [1]);
        assert_eq!(upgrade_candidates(&[-0., -1., 0., 1.], 4), [0, 3]);
        assert_eq!(upgrade_candidates(&[-0., 0., -1.], 2), [3, 0, 1]);
        assert!(upgrade_candidates(&damage, 8).is_empty());
        assert!(upgrade_candidates(&[f64::NAN], 0).is_empty());
        assert!(upgrade_candidates(&[1.; 10_001], 1).is_empty());
    }

    #[test]
    fn preserves_order_and_rejects_non_swaps() {
        let units = [
            7, 6, 5, 4, 3, 2, 1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 7, 8, 1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 8,
        ];
        assert_eq!(
            team_swaps(&[0, 6, 12, 18, 23, 23, 29], &units),
            [1, 7, 0, 0, 0, 0, 0, 0, 0, 0, 6, 8]
        );
    }

    #[test]
    fn rejects_bad_batches() {
        for offsets in [&[1, 2][..], &[0, 3, 2], &[0, 1], &[0], &[0, 0, 0]] {
            assert!(team_swaps(offsets, &[1, 2]).is_empty());
        }
        assert!(team_swaps(&[0, 6], &[1, 2, 3, 4, 4, 7]).is_empty());
        assert!(team_swaps(&[0, 7], &[1, 2, 3, 4, 5, 6, 7]).is_empty());
        assert!(team_swaps(&[0, 1], &[0]).is_empty());
        assert!(team_swaps(&[0, 1], &[u32::MAX]).is_empty());
        assert!(team_swaps(&[0; 10_002], &[]).is_empty());
    }
}
