//! Rank missing units across boss lineups, including repeated slots.
//! Unit IDs are dense in first-seen order. Each boss occupies one mask bit.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn roster_gaps(indices: &[u32], damage: &[f64], unit_count: u32) -> Vec<f64> {
    let (slots, tail) = indices.as_chunks::<2>();
    if !tail.is_empty()
        || slots.len() != damage.len()
        || unit_count as usize > slots.len()
        || slots.len() > 20480
    {
        return vec![];
    }
    let mut totals = vec![(0_u32, 0.0, 0_u32); unit_count as usize];
    for (&[unit, boss], &boost) in slots.iter().zip(damage) {
        let Some((count, total, mask)) = totals.get_mut(unit as usize) else {
            return vec![];
        };
        if boss >= 32 || !boost.is_finite() {
            return vec![];
        }
        *count += 1;
        *total += boost;
        *mask |= 1 << boss;
    }
    if totals.iter().any(|row| row.0 == 0) {
        return vec![];
    }
    let mut order: Vec<_> = (0..totals.len()).collect();
    order.sort_by_key(|&id| std::cmp::Reverse(totals[id].0));
    order
        .into_iter()
        .take(10)
        .flat_map(|id| {
            let (count, total, mask) = totals[id];
            [id as f64, count as f64, total, mask as f64]
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::roster_gaps;

    #[test]
    fn repeated_slots_share_boss_bits_and_ties_keep_encounter_order() {
        assert_eq!(
            roster_gaps(
                &[0, 0, 1, 0, 1, 0, 0, 31, 2, 31, 2, 31, 2, 31],
                &[1., 2., 2., 4., 3., 3., 3.],
                3
            ),
            [
                2.,
                3.,
                9.,
                2147483648.,
                0.,
                2.,
                5.,
                2147483649.,
                1.,
                2.,
                4.,
                1.
            ]
        );
    }

    #[test]
    fn rejects_partial_or_invalid_rows() {
        for indices in [&[0, 0, 0][..], &[1, 0], &[0, 32], &[]] {
            assert!(roster_gaps(indices, &[1.], 1).is_empty());
        }
        assert!(roster_gaps(&[0, 0], &[f64::NAN], 1).is_empty());
    }
}
