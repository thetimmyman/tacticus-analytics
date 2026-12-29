#[derive(Clone, Copy, Default)]
struct Damage {
    count: usize,
    total: f64,
    peak: f64,
}

/// Rows are request-local season and boss indices followed by damage.
/// Emit a five-value season header and four values per boss in encounter order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn player_history(rows: &[f64], seasons: usize, bosses: usize) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<3>();
    if !tail.is_empty()
        || hits.len() > 200_000
        || seasons == 0
        || bosses == 0
        || seasons > hits.len()
        || bosses > hits.len()
        || seasons.saturating_mul(bosses) > 65_536
    {
        return vec![];
    }
    let mut totals = vec![Damage::default(); seasons * bosses];
    let mut order = vec![Vec::new(); seasons];
    for &[season, boss, damage] in hits {
        let s = season as usize;
        let b = boss as usize;
        if s >= seasons
            || b >= bosses
            || season != s as f64
            || boss != b as f64
            || !damage.is_finite()
        {
            return vec![];
        }
        let cell = &mut totals[s * bosses + b];
        if cell.count == 0 {
            order[s].push(b);
        }
        cell.count += 1;
        cell.total += damage;
        cell.peak = cell.peak.max(damage);
    }
    let mut out = Vec::new();
    for (s, ids) in order.iter().enumerate() {
        if ids.is_empty() {
            return vec![];
        }
        let header = out.len();
        out.extend([0.; 5]);
        let (mut count, mut total, mut best, mut high) = (0, 0., -1., 0.);
        // Sum boss totals in insertion order, including for interleaved hits.
        for &b in ids {
            let cell = totals[s * bosses + b];
            count += cell.count;
            total += cell.total;
            if cell.total > high {
                best = b as f64;
                high = cell.total;
            }
            out.extend([b as f64, cell.count as f64, cell.total, cell.peak]);
        }
        out[header..header + 5].copy_from_slice(&[
            ids.len() as f64,
            count as f64,
            total,
            best,
            high,
        ]);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::player_history;

    #[test]
    fn first_boss_wins_ties_and_negative_hits_count() {
        let hits = [0., 1., 1.5, 1., 0., -2., 0., 0., 3., 0., 1., 1.5];
        assert_eq!(
            player_history(&hits, 2, 2),
            [
                2., 3., 6., 1., 3., 1., 2., 3., 1.5, 0., 1., 3., 3., 1., 1., -2., -1., 0., 0., 1.,
                -2., 0.
            ]
        );
    }

    #[test]
    fn rejects_invalid_dimensions_and_indices() {
        for rows in [
            &[0., 0.][..],
            &[0., 0.5, 1.],
            &[1., 0., 1.],
            &[0., 0., f64::NAN],
        ] {
            assert!(player_history(rows, 1, 1).is_empty());
        }
        assert!(player_history(&[0.; 900], 300, 300).is_empty());
    }
}
