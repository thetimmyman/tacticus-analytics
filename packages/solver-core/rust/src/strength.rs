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
            let state = match minimum {
                None if machine => 0,
                _ if !machine && !rank.is_finite() => 0,
                _ => {
                    let ability = minimum.unwrap_or(f64::NEG_INFINITY);
                    let passed = (0..3)
                        .take_while(|&i| rank >= gates[i] && ability >= gates[3 + i])
                        .count();
                    1 + passed as u8
                }
            };
            output.push(state);
        }
    }
    output
}

#[cfg(test)]
mod tests {
    use super::progression_strength;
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
}
