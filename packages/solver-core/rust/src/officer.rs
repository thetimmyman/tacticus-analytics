//! Compare the first used template with the strongest fieldable alternative.
//! All indices are request-local. Zero denotes an absent lineup or result.
use crate::lineup::lineup_missing;

/// Templates are [hash, one-based lineup], queries [start, count, member, used hash].
/// Return one-based [used, best] relative to each ordered bucket.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn officer_choices(
    offsets: &[u32],
    units: &[u32],
    owned: &[u8],
    members: usize,
    templates: &[u32],
    damage: &[f64],
    queries: &[u32],
) -> Vec<u32> {
    let (rows, tail) = templates.as_chunks::<2>();
    let (requests, remainder) = queries.as_chunks::<4>();
    if !tail.is_empty()
        || !remainder.is_empty()
        || rows.len() != damage.len()
        || rows.len() > 500_000
        || requests.len() > 100_000
        || damage.iter().any(|v| v.is_infinite())
        || rows
            .iter()
            .any(|&[_, lineup]| lineup as usize >= offsets.len())
    {
        return vec![];
    }
    let missing = lineup_missing(offsets, units, owned, members);
    if missing.is_empty() {
        return vec![];
    }
    let mut result = Vec::with_capacity(requests.len() * 2);
    let mut budget = 2_000_000;
    for &[start, count, member, hash] in requests {
        let start = start as usize;
        let count = count as usize;
        let member = member as usize;
        if member >= members || count > budget || start > rows.len() || count > rows.len() - start {
            return vec![];
        }
        budget -= count;
        let mut used = 0;
        let mut floor = 0.;
        let mut best = 0;
        let mut highest = f64::NEG_INFINITY;
        for (i, &[key, lineup]) in rows[start..start + count].iter().enumerate() {
            let value = damage[start + i];
            if used == 0 && key == hash {
                used = i as u32 + 1;
                floor = if value.is_nan() { 0. } else { value };
            }
            // NaN represents null damage and cannot win a strict comparison.
            if value > highest
                && lineup != 0
                && missing[(lineup as usize - 1) * members + member] == 0
            {
                highest = value;
                best = i as u32 + 1;
            }
        }
        if used != 0 && highest <= floor {
            best = used;
        }
        result.extend([used, best]);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::officer_choices;

    #[test]
    fn used_wins_ties_even_without_a_lineup() {
        let choices = officer_choices(
            &[0, 1, 2],
            &[0, 1],
            &[1, 0, 0, 1],
            2,
            &[1, 1, 2, 0, 2, 2, 3, 1, 4, 0],
            &[20., 20., 30., 20., f64::NAN],
            &[0, 5, 0, 2, 0, 5, 1, 2, 0, 5, 0, 9, 1, 4, 0, 4, 0, 0, 1, 1],
        );
        assert_eq!(choices, [2, 2, 2, 3, 0, 1, 4, 3, 0, 0]);
    }

    #[test]
    fn null_used_sets_zero_floor_but_absent_used_does_not() {
        let choices = officer_choices(
            &[0, 1],
            &[0],
            &[1],
            1,
            &[0, 0, 1, 1],
            &[f64::NAN, -1.],
            &[0, 2, 0, 0, 0, 2, 0, 2],
        );
        assert_eq!(choices, [1, 1, 0, 2]);
    }

    #[test]
    fn rejects_invalid_bucket_or_member() {
        for query in [[0, 2, 0, 0], [0, 1, 1, 0], [u32::MAX, 1, 0, 0]] {
            assert!(officer_choices(&[0, 1], &[0], &[1], 1, &[0, 1], &[1.], &query).is_empty());
        }
    }
}
