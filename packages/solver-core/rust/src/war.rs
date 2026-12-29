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

/// Dense player totals, or an empty result for invalid input.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn war_points(
    wars: &[u32],
    players: &[u32],
    scores: &[f64],
    war_count: usize,
    player_count: usize,
) -> Vec<f64> {
    if scores.len() > 100_000
        || wars.len() != scores.len()
        || players.len() != scores.len()
        || !(1..=50).contains(&war_count)
        || !(1..=scores.len()).contains(&player_count)
    {
        return Vec::new();
    }
    let mut groups = vec![Vec::new(); war_count];
    for ((&war, &player), &score) in wars.iter().zip(players).zip(scores) {
        if war as usize >= war_count || player as usize >= player_count || !score.is_finite() {
            return Vec::new();
        }
        if score > 0.0 {
            groups[war as usize].push(score);
        }
    }
    let caps: Vec<_> = groups.iter_mut().map(|group| cap(group)).collect();
    let mut totals = vec![0.0; player_count];
    for ((&war, &player), &score) in wars.iter().zip(players).zip(scores) {
        totals[player as usize] += score.min(caps[war as usize]);
    }
    if totals.iter().all(|n| n.is_finite()) {
        totals
    } else {
        Vec::new()
    }
}

#[cfg(test)]
mod tests {
    use super::{cap, war_points};

    #[test]
    fn gap_boundaries_and_first_blood() {
        assert_eq!(cap(&mut [5000., 126., 100., 50., 5000.]), 125.);
        assert_eq!(cap(&mut [50., 100., 126., 5000.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 126., 4999., 4999.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 2000., 6000., 6000.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 5000., 5000., 5000.]), f64::INFINITY);
    }

    #[test]
    fn separate_wars_and_reject_invalid_batches() {
        assert_eq!(
            war_points(
                &[0, 1, 0, 0, 0, 0, 1],
                &[0, 0, 1, 1, 1, 0, 1],
                &[100., 9000., 125., 150., 176., 8000., -2.],
                2,
                2
            ),
            [9275., 448.]
        );
        assert!(war_points(&[0], &[1], &[1.], 1, 1).is_empty());
        assert!(war_points(&[1], &[0], &[1.], 1, 1).is_empty());
        assert!(war_points(&[], &[0], &[1.], 1, 1).is_empty());
        assert!(war_points(&[0], &[0], &[f64::NAN], 1, 1).is_empty());
    }
}
