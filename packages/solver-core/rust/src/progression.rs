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

// Positive group, then six normalized IDs. Missing units have negative IDs
// because they count towards overlap but never contribute to owned scores.
fn score_rows<'a>(rows: &'a [i32], damage: &[f64]) -> Option<&'a [[i32; 7]]> {
    let (teams, tail) = rows.as_chunks::<7>();
    let n = damage.len();
    (tail.is_empty()
        && (1..=10_000).contains(&n)
        && teams.len() == n
        && damage.iter().all(|v| v.is_finite())
        && teams.iter().all(|row| {
            (1..=n as i32).contains(&row[0])
                && row[1..]
                    .iter()
                    .all(|id| id.unsigned_abs() as usize <= n * 6)
        }))
    .then_some(teams)
}

/// Follow only the chain reachable from each group's lowest owned lineup.
/// Order contains one-based source indices, strongest first within each group,
/// with the start negated. The caller resolves locale-sensitive ties.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn progression_paths(rows: &[i32], damage: &[f64], order: &[i32]) -> Vec<u32> {
    let Some(teams) = score_rows(rows, damage) else {
        return vec![];
    };
    let n = teams.len();
    if order.is_empty() || order.len() > n {
        return vec![];
    }
    let mut seen = vec![false; n];
    let mut visited_groups = vec![false; n + 1];
    let mut units = vec![[0u32; 6]; n];
    let mut ranked = Vec::with_capacity(order.len());
    for &entry in order {
        let id = entry.unsigned_abs() as usize;
        if id == 0 || id > n || seen[id - 1] {
            return vec![];
        }
        let i = id - 1;
        seen[i] = true;
        ranked.push(i);
        // Last spelling wins on the JS side. Here only set membership matters.
        let mut count = 0;
        for value in &teams[i][1..] {
            let key = value.unsigned_abs();
            if key != 0 && !units[i][..count].contains(&key) {
                units[i][count] = key;
                count += 1;
            }
        }
    }
    let mut targets = vec![0; n];
    let mut offset = 0;
    for group in ranked.chunk_by(|&a, &b| teams[a][0] == teams[b][0]) {
        let key = teams[group[0]][0] as usize;
        if visited_groups[key] || group.windows(2).any(|p| damage[p[0]] < damage[p[1]]) {
            return vec![];
        }
        visited_groups[key] = true;
        let mut starts = order[offset..offset + group.len()]
            .iter()
            .enumerate()
            .filter_map(|(i, &v)| (v < 0).then_some(i));
        let Some(mut pos) = starts.next() else {
            return vec![];
        };
        if starts.next().is_some() {
            return vec![];
        }
        offset += group.len();
        // Match computePathFromTeam's step limit. Strict gains shrink the search.
        for _ in 0..50 {
            let from = group[pos];
            let current = &units[from];
            let Some(next) = group[..pos].iter().position(|&to| {
                let other = &units[to];
                damage[to] > damage[from]
                    && current.iter().filter(|&&u| u != 0).count()
                        == other.iter().filter(|&&u| u != 0).count()
                    && current
                        .iter()
                        .filter(|&&u| u != 0 && !other.contains(&u))
                        .count()
                        == 1
            }) else {
                break;
            };
            targets[from] = group[next] as u32 + 1;
            pos = next;
        }
    }
    targets
}

/// Sparse triples of scope (zero for global), first packed slot and total.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn progression_scores(rows: &[i32], damage: &[f64]) -> Vec<f64> {
    let Some(teams) = score_rows(rows, damage) else {
        return vec![];
    };
    let mut offsets = HashMap::new();
    let mut out = Vec::new();
    for (i, row) in teams.iter().enumerate() {
        for (j, &id) in row.iter().enumerate().skip(1) {
            if id <= 0 {
                continue;
            }
            for scope in [0, row[0]] {
                match offsets.entry((scope, id)) {
                    std::collections::hash_map::Entry::Vacant(entry) => {
                        entry.insert(out.len() + 2);
                        out.extend([f64::from(scope), (i * 7 + j) as f64, damage[i]]);
                    }
                    std::collections::hash_map::Entry::Occupied(entry) => {
                        out[*entry.get()] += damage[i]
                    }
                }
            }
        }
    }
    out
}

/// One-based closest team, with damage breaking ties in stable input order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn progression_overlap(rows: &[i32], damage: &[f64], baseline: &[i32]) -> u32 {
    let Some(teams) = score_rows(rows, damage) else {
        return 0;
    };
    if baseline.len() > 6 || baseline.iter().any(|&id| id <= 0) {
        return 0;
    }
    let mut best = 0;
    let mut count = 0;
    for (i, row) in teams.iter().enumerate() {
        let overlap = row[1..]
            .iter()
            .filter(|id| baseline.contains(&id.abs()))
            .count();
        if overlap > count || (overlap == count && damage[i] > damage[best]) {
            best = i;
            count = overlap;
        }
    }
    best as u32 + 1
}

#[cfg(test)]
mod tests {
    use super::{
        progression_choices, progression_edges, progression_overlap, progression_paths,
        progression_scores,
    };

    #[test]
    fn reachable_paths_are_strict_and_group_local() {
        let rows = [
            [1, 1, 2, 0, 0, 0, 0],
            [2, 1, 3, 0, 0, 0, 0],
            [1, -3, 2, 2, 0, 0, 0],
            [1, 3, 4, 0, 0, 0, 0],
            [2, 3, 4, 0, 0, 0, 0],
            [1, 1, 5, 0, 0, 0, 0],
        ];
        let data = rows.as_flattened();
        let run = |order: &[i32]| progression_paths(data, &[1., 9., 2., 3., 9., 2.], order);
        assert_eq!(run(&[4, 3, 6, -1, -2, 5]), [3, 0, 4, 0, 0, 0]);
        assert_eq!(run(&[4, 6, 3, -1]), [6, 0, 0, 0, 0, 0]);
        for invalid in [
            vec![0],
            vec![i32::MIN],
            vec![-1, 3],
            vec![-3, -1],
            vec![3, 1],
            vec![-1, 1],
            vec![-4, -2, -1],
        ] {
            assert!(run(&invalid).is_empty());
        }
    }

    #[test]
    fn reachable_paths_stop_at_the_resolver_limit() {
        let rows: Vec<_> = (1..=60).map(|i| [1, i, i + 1, 0, 0, 0, 0]).collect();
        let damage: Vec<_> = (1..=60).map(f64::from).collect();
        let mut order: Vec<_> = (2..=60).rev().collect();
        order.push(-1);
        let out = progression_paths(rows.as_flattened(), &damage, &order);
        assert_eq!(out[..50], (2..=51).collect::<Vec<_>>());
        assert_eq!(out[50..], [0; 10]);
    }

    #[test]
    fn scores_keep_first_slots_and_count_duplicates_in_input_order() {
        let rows = [1, 1, 1, -2, 0, 0, 0, 2, 1, 2, 0, 0, 0, 0];
        assert_eq!(
            progression_scores(&rows, &[2., -1.]),
            [0., 1., 3., 1., 1., 4., 2., 8., -1., 0., 9., -1., 2., 9., -1.]
        );
        assert!(progression_scores(&rows[..8], &[1.]).is_empty());
        assert!(progression_scores(&rows, &[1., f64::NAN]).is_empty());
        assert_eq!(progression_overlap(&rows, &[1., 20.], &[1]), 1);
        assert_eq!(progression_overlap(&rows, &[1., 20.], &[2]), 2);
        assert_eq!(progression_overlap(&rows, &[1., 1.], &[]), 1);
        assert_eq!(progression_overlap(&rows, &[], &[]), 0);
    }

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
