//! Row order is significant. Season totals add a sweep subtotal once, while
//! loops add each qualifying sweep directly after their ordinary attacks.

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn token_performance(rows: &[f64], references: &[f64], loops: usize) -> Vec<f64> {
    let groups = references.len();
    let (hits, tail) = rows.as_chunks::<4>();
    let n = hits.len();
    if n > 1_000_000
        || !tail.is_empty()
        || !(1..=n).contains(&groups)
        || loops > n
        || references.iter().any(|x| !x.is_finite() || *x < 0.0)
    {
        return Vec::new();
    }
    let mut totals = vec![0.0; 2 * (groups + loops)];
    let mut sweeps = Vec::new();
    for row in hits {
        let (group, lap, damage, sweep) = (row[0], row[1], row[2], row[3]);
        if group.fract() != 0.0
            || !(0.0..groups as f64).contains(&group)
            || lap.fract() != 0.0
            || !(-1.0..loops as f64).contains(&lap)
            || !damage.is_finite()
            || (sweep != 0.0 && sweep != 1.0)
        {
            return Vec::new();
        }
        let g = group as usize;
        let l = (lap >= 0.0).then_some(groups + lap as usize);
        if sweep == 1.0 {
            sweeps.push((g, l, damage));
        } else {
            add(&mut totals, g, damage);
            if let Some(i) = l {
                add(&mut totals, i, damage);
            }
        }
    }
    if sweeps.is_empty() {
        return totals;
    }
    let gates: Vec<_> = references
        .iter()
        .enumerate()
        .map(|(g, &reference)| {
            if reference <= 0.0 {
                f64::INFINITY
            } else {
                reference.max(totals[2 * g] / totals[2 * g + 1].max(1.0))
            }
        })
        .collect();
    let mut extra = vec![0.0; groups * 2];
    for (g, l, damage) in sweeps {
        if damage >= gates[g] {
            add(&mut extra, g, damage);
            if let Some(i) = l {
                add(&mut totals, i, damage);
            }
        }
    }
    for (total, increment) in totals.iter_mut().zip(extra) {
        *total += increment;
    }
    totals
}

fn add(totals: &mut [f64], index: usize, damage: f64) {
    totals[2 * index] += damage;
    totals[2 * index + 1] += 1.0;
}

#[cfg(test)]
mod tests {
    use super::token_performance;

    #[test]
    fn ties_and_zero_reference() {
        let rows = [
            0., 0., 20., 1., 0., -1., 20., 0., 0., 0., 19., 1., 1., 1., 0., 0., 1., 1., 40., 1.,
        ];
        assert_eq!(
            token_performance(&rows, &[10., 0.], 2),
            [40., 2., 0., 1., 20., 1., 0., 1.]
        );
        assert!(token_performance(&rows, &[10., 0.], 1).is_empty());
        assert!(token_performance(&rows, &[10.], 2).is_empty());
    }
}
