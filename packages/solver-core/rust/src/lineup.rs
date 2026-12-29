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

/// One record per local unit: first row, appearances, measured, total,
/// boss count and first-seen boss IDs. Missing unit positions follow in order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn roster_samples(
    offsets: &[u32],
    units: &[u32],
    owned: &[u8],
    benchmarks: &[f64],
) -> Vec<f64> {
    let (rows, tail) = benchmarks.as_chunks::<2>();
    if !tail.is_empty()
        || rows.len() > 100_000
        || owned.len() > 4096
        || units.len() > 1_000_000
        || offsets.len() != rows.len() + 1
        || offsets[0] != 0
        || offsets.last().copied() != Some(units.len() as u32)
        || !offsets.is_sorted()
        || owned.iter().any(|&v| v > 1)
    {
        return Vec::new();
    }
    #[derive(Default, Clone)]
    struct Sample {
        first: usize,
        count: usize,
        measured: usize,
        total: f64,
        seen: [u64; 8],
        bosses: Vec<u16>,
    }
    let mut samples = vec![Sample::default(); owned.len()];
    let mut missing = Vec::new();
    for (i, &[boss, damage]) in rows.iter().enumerate() {
        if !(0.0..512.0).contains(&boss) || boss.fract() != 0.0 || damage.is_infinite() {
            return Vec::new();
        }
        let boss = boss as usize;
        let mask = 1u64 << (boss % 64);
        let start = offsets[i] as usize;
        for (j, &id) in units[start..offsets[i + 1] as usize].iter().enumerate() {
            let Some(sample) = samples.get_mut(id as usize) else {
                return Vec::new();
            };
            if owned[id as usize] == 0 {
                missing.push((start + j) as f64);
            }
            if sample.count == 0 {
                sample.first = i;
            }
            sample.count += 1;
            if sample.seen[boss / 64] & mask == 0 {
                sample.seen[boss / 64] |= mask;
                sample.bosses.push(boss as u16);
            }
            if !damage.is_nan() {
                sample.total += damage;
                sample.measured += 1;
            }
        }
    }
    let mut out = Vec::with_capacity(samples.len() * 6 + missing.len());
    for s in samples {
        if s.count == 0 || !s.total.is_finite() {
            return Vec::new();
        }
        out.extend([
            s.first as f64,
            s.count as f64,
            s.measured as f64,
            s.total,
            s.bosses.len() as f64,
        ]);
        out.extend(s.bosses.into_iter().map(f64::from));
    }
    out.extend(missing);
    out
}

#[cfg(test)]
mod tests {
    #[test]
    fn unit_samples_keep_first_seen_order_and_unmeasured_rows() {
        use super::roster_samples;
        assert_eq!(
            roster_samples(
                &[0, 1, 3, 4],
                &[0, 0, 1, 0],
                &[1, 0],
                &[65., 0., 1., f64::NAN, 65., 1.5]
            ),
            [0., 3., 2., 1.5, 2., 65., 1., 1., 1., 0., 0., 1., 1., 2.]
        );
        assert!(roster_samples(&[0, 1], &[1], &[1], &[0., 1.]).is_empty());
        assert!(roster_samples(&[0, 1], &[0], &[1], &[512., 1.]).is_empty());
        assert!(roster_samples(&[0, 1], &[0], &[1], &[0.]).is_empty());
    }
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
