//! Strongest single-swap neighbors within one group in application sort order.
use std::collections::HashMap;

// Zero padding cannot collide with a unit. Each entry is (omitted ID, one-based row).
type Signature = [u32; 5];
type Choices = [(u32, u32); 2];

/// Return one-based targets (zero for no match), or an empty vector on invalid input.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn progression_edges(offsets: &[u32], units: &[u32], damage: &[f64]) -> Vec<u32> {
    if !(1..=10_000).contains(&damage.len())
        || offsets.len() != damage.len() + 1
        || offsets[0] != 0
        || units.len() > 6 * damage.len()
        || offsets.last().copied() != Some(units.len() as u32)
        || !offsets.is_sorted()
        || !damage.iter().all(|value| value.is_finite())
        || damage.windows(2).any(|pair| pair[0] < pair[1])
    {
        return Vec::new();
    }
    let mut index = HashMap::<Signature, Choices>::new();
    let mut targets = vec![0; damage.len()];
    let mut pending = Vec::new();
    for (i, bounds) in offsets.windows(2).enumerate() {
        let row = &units[bounds[0] as usize..bounds[1] as usize];
        if row.len() > 6 || row.iter().any(|&id| id == 0 || id as usize > units.len()) {
            return Vec::new();
        }
        let mut buffer = [0; 6];
        let sorted = &mut buffer[..row.len()];
        sorted.copy_from_slice(row);
        sorted.sort_unstable();
        if sorted.windows(2).any(|pair| pair[0] == pair[1]) {
            return Vec::new();
        }
        let mut best = u32::MAX;
        for (slot, &omitted) in sorted.iter().enumerate() {
            let mut key = [0; 5];
            key[..slot].copy_from_slice(&sorted[..slot]);
            key[slot..sorted.len() - 1].copy_from_slice(&sorted[slot + 1..]);
            if let Some(choices) = index.get(&key) {
                for &(id, target) in choices {
                    if id != 0 && id != omitted {
                        best = best.min(target);
                        break;
                    }
                }
            }
            pending.push((key, (omitted, i as u32 + 1)));
        }
        if best != u32::MAX {
            targets[i] = best;
        }
        // Publish a cohort only after all ties have queried strictly stronger rows.
        if damage.get(i + 1) != Some(&damage[i]) {
            for (key, candidate) in pending.drain(..) {
                let choices = index.entry(key).or_default();
                if choices[0].0 == 0 {
                    choices[0] = candidate;
                } else if choices[0].0 != candidate.0 && choices[1].0 == 0 {
                    // Only one omitted ID can be excluded by any future query.
                    choices[1] = candidate;
                }
            }
        }
    }
    targets
}

/// Global owned winner, then target, lowest owned and highest owned per group.
/// One-based indices keep zero available for a group with no buildable team.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn progression_choices(rows: &[u32], damage: &[f64]) -> Vec<u32> {
    let (teams, tail) = rows.as_chunks::<7>();
    if !tail.is_empty() || teams.len() != damage.len() || !(1..=10_000).contains(&teams.len()) {
        return vec![];
    }
    let mut result = vec![0u32];
    for (i, team) in teams.iter().enumerate() {
        let group = team[0] as usize;
        let units = &team[1..];
        if group > result.len() / 3 || !damage[i].is_finite() || units.iter().any(|&v| v > 2) {
            return vec![];
        }
        let start = 1 + 3 * group;
        if start == result.len() {
            result.extend([0; 3]);
        }
        let better = |old: u32| old == 0 || damage[i] > damage[old as usize - 1];
        let row = i as u32 + 1;
        if better(result[start]) {
            result[start] = row;
        }
        // 0 padding, 1 missing, 2 owned. Only the global every() accepts empty teams.
        if units.contains(&1) {
            continue;
        }
        if better(result[0]) {
            result[0] = row;
        }
        if units.contains(&2) {
            let low = result[start + 1];
            if low == 0 || damage[i] < damage[low as usize - 1] {
                result[start + 1] = row;
            }
            if better(result[start + 2]) {
                result[start + 2] = row;
            }
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::{progression_choices, progression_edges};

    #[test]
    fn stable_choices_keep_empty_and_locked_groups_separate() {
        let rows = [
            [0, 2, 2, 0, 0, 0, 0],
            [1, 2, 1, 0, 0, 0, 0],
            [0, 2, 0, 0, 0, 0, 0],
            [0, 2, 2, 2, 2, 2, 2],
            [1, 0, 0, 0, 0, 0, 0],
        ]
        .concat();
        assert_eq!(
            progression_choices(&rows, &[2., 10., -1., 2., 5.]),
            [5, 1, 3, 1, 2, 0, 0]
        );
        assert!(progression_choices(&rows[..8], &[1.]).is_empty());
        assert!(progression_choices(&rows[..7], &[f64::NAN]).is_empty());
        assert!(progression_choices(&rows[7..14], &[1.]).is_empty());
        assert!(progression_choices(&[0, 3, 0, 0, 0, 0, 0], &[1.]).is_empty());
    }

    #[test]
    fn matches_first_stronger_set_difference() {
        let mut rows = vec![
            vec![1, 2],
            vec![2, 1],
            vec![1, 3],
            vec![1, 2],
            vec![],
            vec![1],
        ];
        for mask in 0..127_u32 {
            rows.push(
                (1..=7)
                    .filter(|id| mask & (1_u32 << (id - 1)) != 0)
                    .collect(),
            );
        }
        let damage: Vec<_> = (0..rows.len()).map(|i| -((i / 3) as f64)).collect();
        let mut offsets = vec![0];
        let mut units = Vec::new();
        let mut expected = Vec::new();
        for (i, row) in rows.iter().enumerate() {
            units.extend_from_slice(row);
            offsets.push(units.len() as u32);
            let target = (0..i).find(|&j| {
                damage[j] > damage[i]
                    && row.iter().filter(|id| !rows[j].contains(id)).count() == 1
                    && rows[j].iter().filter(|id| !row.contains(id)).count() == 1
            });
            expected.push(target.map_or(0, |j| j as u32 + 1));
        }
        assert_eq!(progression_edges(&offsets, &units, &damage), expected);
    }

    #[test]
    fn rejects_invalid_groups() {
        for ids in [[0, 1], [1, 1], [1, u32::MAX]] {
            assert!(progression_edges(&[0, 2], &ids, &[1.]).is_empty());
        }
        assert!(progression_edges(&[0, 7], &[1, 2, 3, 4, 5, 6, 7], &[1.]).is_empty());
        assert!(progression_edges(&[0, 2, 1], &[1], &[2., 1.]).is_empty());
        assert!(progression_edges(&[0, 1, 2], &[1, 2], &[1., 2.]).is_empty());
        assert!(progression_edges(&[0, 1], &[1], &[f64::NAN]).is_empty());
    }
}
