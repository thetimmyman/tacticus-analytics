//! Unit-major ownership flags in, lineup-major missing counts out.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn lineup_missing(offsets: &[u32], units: &[u32], owned: &[u8], members: usize) -> Vec<u32> {
    evaluate(offsets, units, owned, members, false)
}

/// Return [complete rosters, fewest missing] per lineup in input order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn lineup_summary(offsets: &[u32], units: &[u32], owned: &[u8], members: usize) -> Vec<u32> {
    evaluate(offsets, units, owned, members, true)
}

fn evaluate(
    offsets: &[u32],
    units: &[u32],
    owned: &[u8],
    members: usize,
    summary: bool,
) -> Vec<u32> {
    if members == 0
        || offsets.len() < 2
        || offsets.len() - 1 > 1_000_000 / members
        || units.len() > 6_000_000 / members
        || offsets[0] != 0
        || offsets.last().copied() != Some(units.len() as u32)
        || !offsets.is_sorted()
        || owned.len() > units.len() * members
        || !owned.len().is_multiple_of(members)
        || owned.iter().any(|&flag| flag > 1)
    {
        return Vec::new();
    }
    let width = if summary { 2 } else { members };
    let mut result = vec![0; (offsets.len() - 1) * width];
    let mut scratch = vec![0; if summary { members } else { 0 }];
    for (bounds, row) in offsets.windows(2).zip(result.chunks_mut(width)) {
        let counts = if summary {
            scratch.fill(0);
            scratch.as_mut_slice()
        } else {
            &mut *row
        };
        for &id in &units[bounds[0] as usize..bounds[1] as usize] {
            if id as usize >= owned.len() / members {
                return Vec::new();
            }
            let start = id as usize * members;
            for (count, &flag) in counts.iter_mut().zip(&owned[start..start + members]) {
                *count += u32::from(flag == 0);
            }
        }
        if summary {
            let mut complete = 0;
            let mut fewest = u32::MAX;
            for &count in &scratch {
                complete += u32::from(count == 0);
                fewest = fewest.min(count);
            }
            row.copy_from_slice(&[complete, fewest]);
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::{lineup_missing, lineup_summary};

    #[test]
    fn summarizes_individual_rosters_even_when_units_are_collectively_owned() {
        let result = lineup_summary(&[0, 2, 3, 3, 5], &[0, 1, 0, 1, 1], &[1, 0, 1, 0, 1, 0], 3);
        let (rows, tail) = result.as_chunks::<2>();
        assert!(tail.is_empty());
        assert_eq!(rows, &[[0, 1], [2, 0], [3, 0], [1, 0]]);
    }

    #[test]
    fn matches_set_difference_across_rosters() {
        let teams = [vec![0, 1], vec![2], vec![0, 2, 1]];
        let rosters = [vec![0, 1], vec![], vec![2, 1], vec![0, 1, 2]];
        let mut expected = Vec::new();
        for team in &teams {
            for roster in &rosters {
                expected.push(team.iter().filter(|id| !roster.contains(id)).count() as u32);
            }
        }
        assert_eq!(
            lineup_missing(
                &[0, 2, 3, 6],
                &teams.concat(),
                &[1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1],
                4
            ),
            expected
        );
    }

    #[test]
    fn rejects_invalid_batches() {
        assert!(lineup_summary(&[0, 1, 2], &[0, 1], &[1], 1).is_empty());
        assert!(lineup_summary(&[0, 1], &[0], &[2], 1).is_empty());
        assert!(lineup_summary(&[0, 1], &[0], &[], 0).is_empty());
        assert!(lineup_missing(&[0, 2, 1], &[0], &[1], 1).is_empty());
        assert!(lineup_missing(&[0, 1], &[u32::MAX], &[1], 1).is_empty());
        assert!(lineup_missing(&[0, 1], &[0], &[2], 1).is_empty());
        assert!(lineup_missing(&[0, 1], &[0], &[], 0).is_empty());
    }
}
