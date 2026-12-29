//! Personal war points. The caller supplies only eligible member rows in battle order.
fn cap(scores: &mut [f64]) -> f64 {
    if scores.len() < 5 {
        return f64::INFINITY;
    }
    scores.sort_unstable_by(f64::total_cmp);
    let mut best = 3.0;
    let mut limit = f64::INFINITY;
    for (i, pair) in scores.windows(2).enumerate() {
        let ratio = pair[1] / pair[0];
        if ratio > best && pair[1] >= 5000.0 && (scores.len() - i - 1) * 5 <= scores.len() * 2 {
            best = ratio;
            limit = pair[0];
        }
    }
    if limit.is_finite() && limit % 25.0 == 1.0 {
        limit -= 1.0;
    }
    limit
}

// Match Math.round even for negative ties. Round after each scored attack.
fn round2(value: f64) -> f64 {
    let scaled = value * 100.0;
    let lower = scaled.floor();
    if scaled - lower >= 0.5 {
        (lower + 1.0) / 100.0
    } else {
        lower / 100.0
    }
}

/// Input triples (war, player, outcome) and pairs (points, multiplier).
/// Each player gets points, multiplier, then counts in outcome order:
/// oneshot, cleanup, loss, NPC, no result, missing HP, no living defenders.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn war_ranking(
    indices: &[u32],
    values: &[f64],
    war_count: usize,
    player_count: usize,
) -> Vec<f64> {
    let (rows, index_tail) = indices.as_chunks::<3>();
    let (scores, value_tail) = values.as_chunks::<2>();
    if !index_tail.is_empty()
        || !value_tail.is_empty()
        || rows.len() != scores.len()
        || rows.len() > 100_000
        || !(1..=50).contains(&war_count)
        || !(1..=rows.len()).contains(&player_count)
    {
        return Vec::new();
    }
    let mut groups = vec![Vec::new(); war_count];
    let mut totals = vec![[0.0; 9]; player_count];
    for (&[war, player, outcome], &[points, multiplier]) in rows.iter().zip(scores) {
        if war as usize >= war_count
            || player as usize >= player_count
            || outcome > 6
            || !points.is_finite()
            || !multiplier.is_finite()
        {
            return Vec::new();
        }
        if points > 0.0 {
            groups[war as usize].push(points);
        }
        let total = &mut totals[player as usize];
        total[2 + outcome as usize] += 1.0;
        if outcome < 4 {
            total[1] = round2(total[1] + multiplier);
        }
    }
    let caps: Vec<_> = groups.iter_mut().map(|group| cap(group)).collect();
    // Excluded attacks still contribute to both the cap and personal points.
    for (&[war, player, _], &[points, _]) in rows.iter().zip(scores) {
        totals[player as usize][0] += points.min(caps[war as usize]);
    }
    if totals.iter().all(|t| t[0].is_finite() && t[1].is_finite()) {
        totals.into_flattened()
    } else {
        Vec::new()
    }
}

#[cfg(test)]
mod tests {
    use super::{cap, war_ranking};

    #[test]
    fn gap_boundaries_and_first_blood() {
        assert_eq!(cap(&mut [5000., 126., 100., 50., 5000.]), 125.);
        assert_eq!(cap(&mut [50., 100., 126., 5000.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 126., 4999., 4999.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 2000., 6000., 6000.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 5000., 5000., 5000.]), f64::INFINITY);
    }

    #[test]
    fn separate_wars_and_round_each_addition() {
        let rows = [
            0, 0, 0, 1, 0, 1, 0, 1, 2, 0, 1, 3, 0, 1, 4, 0, 0, 5, 1, 1, 6,
        ];
        let values = [
            100., 1.125, 9000., 1.125, 125., 1., 150., 1.25, 176., 0., 8000., 0., -2., 0.,
        ];
        assert_eq!(
            war_ranking(&rows, &values, 2, 2),
            [9275., 2.26, 1., 1., 0., 0., 0., 1., 0., 448., 2.25, 0., 0., 1., 1., 1., 0., 1.]
        );
        assert_eq!(super::round2(-1.125), -1.12);
    }

    #[test]
    fn rejects_partial_or_invalid_batches() {
        for row in [
            &[0, 0][..],
            &[0, 0, 0, 0],
            &[1, 0, 0],
            &[0, 1, 0],
            &[0, 0, 7],
        ] {
            assert!(war_ranking(row, &[1., 1.], 1, 1).is_empty());
        }
        for values in [
            &[1.][..],
            &[1., 1., 1.],
            &[f64::NAN, 0.],
            &[1., f64::INFINITY],
        ] {
            assert!(war_ranking(&[0, 0, 0], values, 1, 1).is_empty());
        }
    }
}
