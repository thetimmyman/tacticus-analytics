//! Fight IDs are dense in first-seen order within one player history.
const LIMIT: usize = 100_000;

/// [fight, count, average] -> [first source index, count, weighted average].
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn lineup_groups(input: &[f64]) -> Vec<f64> {
    let (rows, tail) = input.as_chunks::<3>();
    if !tail.is_empty() || rows.len() > LIMIT {
        return vec![];
    }
    let mut groups = Vec::<[f64; 3]>::new();
    for (i, &[id, count, avg]) in rows.iter().enumerate() {
        let key = id as usize;
        if key as f64 != id
            || key > groups.len()
            || !count.is_finite()
            || count <= 0.0
            || !avg.is_finite()
            || avg < 0.0
        {
            return vec![];
        }
        if key == groups.len() {
            groups.push([i as f64, count, avg]);
        } else {
            let [_, n, mean] = &mut groups[key];
            let total = *n + count;
            *mean = (*mean * *n + avg * count) / total;
            *n = total;
        }
    }
    groups.into_flattened()
}

fn rank(value: f64, mean: f64, p75: f64, p90: f64) -> f64 {
    if !(mean < p75 && p75 < p90) {
        return 0.0;
    }
    let estimate = if value >= p90 {
        (90.0 + (value - p90) / (p90 * 0.2) * 9.0).min(99.0)
    } else if value >= p75 {
        75.0 + (value - p75) / (p90 - p75) * 15.0
    } else if value >= mean {
        50.0 + (value - mean) / (p75 - mean) * 25.0
    } else {
        (value / mean * 50.0).max(1.0)
    };
    estimate.round()
}

/// Seasonal references are [fight, attacks, mean, p75, p90]. Last wins,
/// even when unusable. Return [reference index (-1 absent), rank (0 unknown),
/// signed percent difference] in group order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn lineup_scores(damage: &[f64], references: &[f64], minimum: f64) -> Vec<f64> {
    let (rows, tail) = references.as_chunks::<5>();
    if !tail.is_empty() || rows.len() > LIMIT || damage.len() > LIMIT {
        return vec![];
    }
    let mut scores = vec![[-1.0, 0.0, 0.0]; damage.len()];
    for (i, &[id, attacks, mean, p75, p90]) in rows.iter().enumerate() {
        let key = id as usize;
        if key as f64 != id || key >= damage.len() {
            return vec![];
        }
        let value = damage[key];
        scores[key] = if attacks >= minimum && mean > 0.0 {
            [
                i as f64,
                rank(value, mean, p75, p90),
                (value - mean) / mean * 100.0,
            ]
        } else {
            [-1.0, 0.0, 0.0]
        };
    }
    scores.into_flattened()
}

/// Append source indices in report order, then positions in that order for gaps.
/// Equal numeric scores can be reordered by locale without moving a gap boundary.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn lineup_rankings(damage: &[f64], references: &[f64], minimum: f64, gap: f64) -> Vec<f64> {
    let mut out = lineup_scores(damage, references, minimum);
    let scores = out.as_chunks::<3>().0;
    if scores.len() != damage.len() || scores.iter().any(|s| !s[2].is_finite()) {
        return vec![];
    }
    let mut order: Vec<_> = (0..scores.len()).collect();
    order.sort_by(|&a, &b| {
        scores[b][1]
            .total_cmp(&scores[a][1])
            .then_with(|| scores[b][2].partial_cmp(&scores[a][2]).unwrap())
    });
    let mut gaps: Vec<_> = (0..order.len())
        .filter(|&i| -scores[order[i]][2] + 100.0 * f64::EPSILON >= gap)
        .collect();
    gaps.sort_by(|&a, &b| {
        scores[order[a]][2]
            .partial_cmp(&scores[order[b]][2])
            .unwrap()
    });
    out.extend(order.into_iter().chain(gaps).map(|i| i as f64));
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gaps_use_report_positions_and_keep_equal_deltas_stable() {
        let refs: Vec<_> = (0..4)
            .flat_map(|id| [id as f64, 20., 100., 120., 150.])
            .collect();
        let out = lineup_rankings(&[90., 50., 110., 90.], &refs, 20., 10.);
        assert_eq!(&out[12..], &[2., 0., 3., 1., 3., 1., 2.]);
        assert!(lineup_rankings(&[1.], &[0.], 20., 10.).is_empty());
    }

    #[test]
    fn interleaved_fights_keep_first_order_and_weight() {
        assert_eq!(
            lineup_groups(&[0., 1., 30., 1., 3., 50., 0., 2., 60.]),
            [0., 3., 50., 1., 3., 50.]
        );
        assert!(lineup_groups(&[1., 1., 2.]).is_empty());
        assert!(lineup_groups(&[0., 1.]).is_empty());
    }

    #[test]
    fn last_reference_overwrites_valid_scores_and_missing_anchors_keep_delta() {
        let refs = [
            0.,
            20.,
            100.,
            120.,
            150.,
            1.,
            20.,
            100.,
            f64::NAN,
            150.,
            0.,
            19.,
            200.,
            220.,
            250.,
        ];
        assert_eq!(
            lineup_scores(&[90., 90., 90.], &refs, 20.),
            [-1., 0., 0., 1., 0., -10., -1., 0., 0.]
        );
        assert!(lineup_scores(&[], &refs, 20.).is_empty());
        assert!(lineup_scores(&[1.], &[0.], 20.).is_empty());
    }

    #[test]
    fn interpolates_rounds_and_clamps() {
        assert_eq!(
            [0., 49., 100., 110., 120., 135., 150., 180.].map(|v| rank(v, 100., 120., 150.)),
            [1., 25., 50., 63., 75., 83., 90., 99.]
        );
        assert_eq!(rank(100., 100., 100., 120.), 0.);
    }
}
