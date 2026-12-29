//! Rotation rows: slot, loop, completion time, damage, remaining HP, max HP.
//! NaN denotes missing HP. Output per slot: damage, completed tokens,
//! completed loops, tokens in the last completed loop before the current one.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn rotation_stats(rows: &[f64], slots: usize) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<6>();
    if !tail.is_empty() || hits.is_empty() || hits.len() > 1_000_000 || !(1..=1024).contains(&slots)
    {
        return Vec::new();
    }
    let mut groups = vec![Vec::new(); slots];
    let mut totals = vec![[0.0; 4]; slots];
    for hit in hits {
        let [slot, lap, time, damage, remaining, max] = *hit;
        if slot.fract() != 0.0
            || !(0.0..slots as f64).contains(&slot)
            || lap.fract() != 0.0
            || !time.is_finite()
            || !damage.is_finite()
            || remaining.is_infinite()
            || max.is_infinite()
        {
            return Vec::new();
        }
        totals[slot as usize][0] += damage;
        groups[slot as usize].push(hit);
    }
    for (group, total) in groups.iter_mut().zip(&mut totals) {
        // Stable ties retain query order. Damage per hit uses the original order.
        group.sort_by(|a, b| {
            a[1].partial_cmp(&b[1])
                .unwrap()
                .then_with(|| a[2].partial_cmp(&b[2]).unwrap())
        });
        for lap in group.chunk_by(|a, b| a[1] == b[1]) {
            let last = lap[lap.len() - 1];
            let defeated = if last[4].is_nan() {
                lap.iter()
                    .find(|h| !h[5].is_nan())
                    .is_some_and(|h| lap.iter().map(|r| r[3]).sum::<f64>() >= h[5])
            } else {
                last[4] <= 0.0
            };
            if defeated {
                total[1] += lap.len() as f64;
                total[2] += 1.0;
                if last[1] < group[group.len() - 1][1] {
                    total[3] = lap.len() as f64;
                }
            }
        }
    }
    totals.into_flattened()
}

#[cfg(test)]
mod tests {
    use super::rotation_stats;
    #[test]
    fn stable_ties_and_missing_hp() {
        let n = f64::NAN;
        let rows = [
            [0., 2., 1., 0., n, 0.],
            [0., 0., 3., 1., 2., n],
            [0., 0., 3., 2., 0., n],
            [0., 1., 4., 3., n, n],
        ]
        .concat();
        assert_eq!(rotation_stats(&rows, 2), [6., 3., 2., 2., 0., 0., 0., 0.]);
        assert!(rotation_stats(&rows[1..], 2).is_empty());
        assert!(rotation_stats(&[1., 0., 0., 1., n, n], 1).is_empty());
        assert!(rotation_stats(&[0., n, 0., 1., n, n], 1).is_empty());
    }
}
