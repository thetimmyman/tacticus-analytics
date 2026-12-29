#[derive(Clone, Default)]
struct Actual {
    season: Option<usize>,
    damage: f64,
    attacks: usize,
}

/// Newest-first (boss slot, exact season id, damage, remaining HP, max HP).
/// Return the row count then (slot, tokens to kill, samples) in the order
/// of the first counted attack, which can differ from slot creation order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn boss_actuals(input: &[f64], hp: &[f64]) -> Vec<f64> {
    let (rows, tail) = input.as_chunks::<5>();
    if !tail.is_empty()
        || rows.len() > 10_000
        || hp.len() > rows.len()
        || hp.iter().any(|v| !v.is_finite() || *v <= 0.)
    {
        return vec![];
    }
    let mut totals = vec![Actual::default(); hp.len()];
    let mut order = Vec::with_capacity(hp.len());
    for &[slot, season, damage, remaining, max] in rows {
        let index = slot as usize;
        if index >= hp.len()
            || slot != index as f64
            || season as usize >= rows.len()
            || season != season as usize as f64
            || !damage.is_finite()
            || !remaining.is_finite()
            || !max.is_finite()
        {
            return vec![];
        }
        let total = &mut totals[index];
        // A sweep still selects the season. Never substitute older damage.
        if *total.season.get_or_insert(season as usize) != season as usize
            || (remaining <= 0. && max > 0. && damage < max)
        {
            continue;
        }
        if total.attacks == 0 {
            order.push(index);
        }
        total.damage += damage;
        total.attacks += 1;
    }
    let mut output = Vec::with_capacity(1 + 3 * order.len());
    output.push(rows.len() as f64);
    for index in order {
        let total = &totals[index];
        if total.damage > 0. {
            let tokens = hp[index] / (total.damage / total.attacks as f64);
            if tokens.is_finite() && tokens > 0. {
                output.extend([index as f64, tokens, total.attacks as f64]);
            }
        }
    }
    output
}

#[cfg(test)]
mod tests {
    use super::boss_actuals;

    #[test]
    fn locks_season_before_sweeps_but_orders_by_first_counted_hit() {
        let rows = [
            [0., 0., 50., 0., 100.],
            [1., 0., 25., -1., 100.],
            [1., 1., 100., 0., 100.],
            [0., 1., 100., 1., 100.],
            [2., 0., 50., 1., 100.],
            [0., 0., 100., 0., 100.],
            [0., 0., 50., 0., 0.],
            [3., 0., 0., 0., 0.],
        ];
        assert_eq!(
            boss_actuals(rows.as_flattened(), &[600., 300., 900., 1.]),
            [8., 2., 18., 1., 0., 8., 2.]
        );
    }

    #[test]
    fn refuses_bad_dimensions_indices_and_nonfinite_fields() {
        for i in 0..5 {
            let mut row = [0., 0., 5., 0., 5.];
            row[i] = f64::INFINITY;
            assert!(boss_actuals(&row, &[10.]).is_empty());
        }
        assert!(boss_actuals(&[0.; 4], &[1.]).is_empty());
        assert!(boss_actuals(&[0.; 5], &[f64::NAN]).is_empty());
        assert!(boss_actuals(&[0., 0.5, 5., 1., 1.], &[1.]).is_empty());
        assert!(boss_actuals(&[1., 0., 5., 1., 1.], &[1.]).is_empty());
        assert!(boss_actuals(&vec![0.; 50_005], &[1.]).is_empty());
    }
}
