//! Rank and ability gates for a roster across distinct Meta Atlas cutoffs.
//! Each unit is [machine flag, rank (NaN if missing)]. Offsets delimit finite
//! ability levels in source order. Each column has three ranks then three
//! ability minima, ordered suitable, strong, optimal. Output is column-major
//! with codes 0..=4 for invalid, weak, suitable, strong and optimal.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn progression_strength(
    units: &[f64],
    offsets: &[u32],
    levels: &[f64],
    thresholds: &[f64],
) -> Vec<u8> {
    let (pairs, unit_tail) = units.as_chunks::<2>();
    let (columns, threshold_tail) = thresholds.as_chunks::<6>();
    let count = pairs.len();
    if !(1..=300).contains(&count)
        || !unit_tail.is_empty()
        || offsets.len() != count + 1
        || offsets[0] != 0
        || offsets[count] as usize != levels.len()
        || !offsets.is_sorted()
        || !(6..=384).contains(&thresholds.len())
        || !threshold_tail.is_empty()
        || !thresholds.iter().chain(levels).all(|x| x.is_finite())
    {
        return vec![];
    }
    let mut rows = Vec::with_capacity(count);
    for (unit, bounds) in pairs.iter().zip(offsets.windows(2)) {
        let abilities = &levels[bounds[0] as usize..bounds[1] as usize];
        let (rank, minimum) = match unit[0] {
            1.0 => (
                f64::INFINITY,
                abilities.iter().take(2).copied().reduce(f64::min),
            ),
            0.0 => (
                unit[1],
                (abilities.len() >= 2)
                    .then(|| abilities.iter().copied().fold(f64::INFINITY, f64::min)),
            ),
            _ => return vec![],
        };
        rows.push((rank, minimum, unit[0] == 1.0));
    }
    let mut output = Vec::with_capacity(count * columns.len());
    for gates in columns {
        for &(rank, minimum, machine) in &rows {
            output.push(strength(rank, minimum, machine, gates));
        }
    }
    output
}

fn strength(rank: f64, minimum: Option<f64>, machine: bool, gates: &[f64; 6]) -> u8 {
    if (machine && minimum.is_none()) || (!machine && !rank.is_finite()) {
        return 0;
    }
    let ability = minimum.unwrap_or(f64::NEG_INFINITY);
    let passed = (0..3)
        .take_while(|&i| rank >= gates[i] && ability >= gates[3 + i])
        .count();
    1 + passed as u8
}

#[derive(Default)]
struct Demand {
    total: f64,
    seen: u64,
    first: usize,
    cutoffs: Vec<(usize, usize)>,
}

/// Demand rows are [group, one-based cutoff or zero, weighted damage].
/// Heroes are [group, rank (+inf for machines), minimum ability], NaN for
/// missing levels. Return [original demand index, state, unrounded score].
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn investment_scores(demand: &[f64], gates: &[f64], heroes: &[f64]) -> Vec<f64> {
    let mut output = Vec::with_capacity(heroes.len().min(3 * 16384));
    if !score_investments(demand, gates, heroes, |_, row| output.extend(row)) {
        return vec![];
    }
    output
}

/// Exclusive member ends and locale ranks refer to matching heroes in source order.
/// Return limit slots per member: [hero index, demand index, state, priority].
/// Pad short lists with -1. Equal names and priorities retain the earlier hero.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn investment_top(
    demand: &[f64],
    gates: &[f64],
    heroes: &[f64],
    ends: &[u32],
    order: &[u32],
    limit: usize,
) -> Vec<f64> {
    if !(1..=8).contains(&limit)
        || !(1..=512).contains(&ends.len())
        || order.len() > 16384
        || heroes.len() != 3 * order.len()
        || ends.last().copied() != Some(order.len() as u32)
        || !ends.is_sorted()
    {
        return vec![];
    }
    let mut output = vec![-1.; ends.len() * limit * 4];
    let slots = output.as_chunks_mut::<4>().0;
    let mut member = 0;
    let ok = score_investments(demand, gates, heroes, |i, [entry, state, score]| {
        // For nonnegative scores this is Math.round, including just below a half.
        let priority = score.round();
        if priority == 0. {
            return;
        }
        while i >= ends[member] as usize {
            member += 1;
        }
        let top = &mut slots[member * limit..(member + 1) * limit];
        let pos = top.partition_point(|&[index, _, _, other]| {
            other > priority || (other == priority && order[index as usize] <= order[i])
        });
        if pos < limit {
            top[pos..].rotate_right(1);
            top[pos] = [i as f64, entry, state, priority];
        }
    });
    if ok {
        output
    } else {
        vec![]
    }
}

fn score_investments(
    demand: &[f64],
    gates: &[f64],
    heroes: &[f64],
    mut emit: impl FnMut(usize, [f64; 3]),
) -> bool {
    let (entries, tail) = demand.as_chunks::<3>();
    let (columns, extra) = gates.as_chunks::<6>();
    let (units, rest) = heroes.as_chunks::<3>();
    if !tail.is_empty()
        || !extra.is_empty()
        || !rest.is_empty()
        || entries.len() > 4096
        || columns.len() > 64
        || units.len() > 16384
        || !gates.iter().all(|v| v.is_finite())
    {
        return false;
    }
    let mut groups: Vec<Demand> = Vec::new();
    for (i, &[id, column, value]) in entries.iter().enumerate() {
        if id == 0. && column == 0. && value == 0. {
            continue;
        }
        if id.fract() != 0.
            || id < 1.
            || id > (groups.len() + 1) as f64
            || column.fract() != 0.
            || column < 0.
            || column > columns.len() as f64
            || !value.is_finite()
            || value < 0.
        {
            return false;
        }
        if id as usize > groups.len() {
            groups.push(Demand {
                first: i,
                ..Demand::default()
            });
        }
        let group = &mut groups[id as usize - 1];
        group.total += value;
        if column > 0. {
            let cutoff = column as usize - 1;
            let bit = 1_u64 << cutoff;
            if group.seen & bit == 0 {
                group.seen |= bit;
                group.cutoffs.push((cutoff, i));
            }
        }
    }
    for (i, &[id, rank, ability]) in units.iter().enumerate() {
        if id.fract() != 0. || id < 1. || id > groups.len() as f64 {
            return false;
        }
        let group = &groups[id as usize - 1];
        // Unknown outranks both Invalid and Optimal. Equal weights keep the first entry.
        let mut best = (group.first, 0, 0.25);
        for &(column, index) in &group.cutoffs {
            let state = strength(
                rank,
                ability.is_finite().then_some(ability),
                rank == f64::INFINITY,
                &columns[column],
            );
            let weight = match state {
                1 => 1.,
                2 => 0.7,
                3 => 0.35,
                _ => continue,
            };
            if weight > best.2 {
                best = (index, state, weight);
            }
            if state == 1 {
                break;
            }
        }
        let score = group.total * best.2;
        if !score.is_finite() {
            return false;
        }
        emit(i, [best.0 as f64, f64::from(best.1), score]);
    }
    true
}

#[cfg(test)]
mod tests {
    use super::{investment_scores, investment_top, progression_strength};

    #[test]
    fn top_rounds_before_name_and_source_ties_and_skips_empty_members() {
        let entries = [
            [1., 0., 5.9],
            [2., 0., 2.],
            [3., 0., 2.0_f64.next_down()],
            [4., 0., 6.],
        ];
        let demand = entries.as_flattened();
        let units = [1., 2., 2., 3., 4., 3., 1.].map(|id| [id, 0., 0.]);
        let order = [2, 1, 1, 0, 3, 0, 0];
        let run =
            |ends: &[u32], n| investment_top(demand, &[], units.as_flattened(), ends, &order, n);
        assert_eq!(
            run(&[5, 5, 7], 2),
            [
                [4., 3., 0., 2.],
                [1., 1., 0., 1.],
                [-1.; 4],
                [-1.; 4],
                [6., 0., 0., 1.],
                [-1.; 4],
            ]
            .as_flattened()
        );
        assert!(run(&[6, 5, 7], 2).is_empty());
        assert!(run(&[6], 2).is_empty());
        assert!(run(&[7], 9).is_empty());
        assert!(run(&[7], 0).is_empty());
        assert!(investment_top(demand, &[], units.as_flattened(), &[7], &order[..6], 1).is_empty());
    }

    #[test]
    fn machines_ignore_rank_and_extra_levels() {
        let gates = [12., 15., 18., 30., 42., 50.];
        let units = [1., f64::NAN, 0., 18., 0., 18., 1., 0.];
        let levels = [42., 50., 1., 42., 50., 1., 50.];
        assert_eq!(
            progression_strength(&units, &[0, 3, 6, 7, 7], &levels, &gates),
            [3, 1, 1, 0]
        );
        assert!(progression_strength(&units, &[0, 3, 8, 7, 7], &levels, &gates).is_empty());
        assert!(progression_strength(&units[..3], &[0, 0], &[], &gates).is_empty());
        assert!(progression_strength(&units[..2], &[0, 0], &[], &[0.; 7]).is_empty());
    }

    #[test]
    fn repeated_cutoffs_count_damage_and_keep_first_match() {
        let gates = [1., 2., 3., 10., 20., 30., 1., 2., 3., 20., 30., 40.];
        let demand = [1., 0., 1., 1., 1., 2., 1., 2., 3., 1., 2., 4., 2., 1., 0.];
        let units = [
            1.,
            2.,
            15.,
            1.,
            f64::INFINITY,
            25.,
            1.,
            3.,
            45.,
            1.,
            f64::NAN,
            10.,
            2.,
            1.,
            f64::NAN,
        ];
        assert_eq!(
            investment_scores(&demand, &gates, &units),
            [2., 1., 10., 2., 2., 7., 0., 0., 2.5, 0., 0., 2.5, 4., 1., 0.]
        );
        assert!(investment_scores(&demand[..14], &gates, &units).is_empty());
        assert!(investment_scores(&demand, &gates[..6], &units).is_empty());
        assert!(investment_scores(&demand, &gates, &[3., 0., 0.]).is_empty());
    }
}
