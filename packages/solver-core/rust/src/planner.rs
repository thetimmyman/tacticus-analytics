//! Numeric planner batches. Empty replies signal invalid input.

/// Each hit contributes to player-target, player and guild-target groups.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn aggregate_damage(rows: &[f64], groups: usize) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<5>();
    if !tail.is_empty() || hits.len() > 200_000 || groups == 0 || groups > hits.len() * 3 {
        return Vec::new();
    }
    let mut totals = vec![(0.0, 0.0, 0usize); groups];
    for &[damage, weight, target, player, guild] in hits {
        if !damage.is_finite()
            || damage <= 0.0
            || !(0.0..=1.0).contains(&weight)
            || target == player
            || player == guild
            || target == guild
        {
            return Vec::new();
        }
        let weighted = damage * weight;
        for index in [target, player, guild] {
            if index.fract() != 0.0 || index < 0.0 || index >= groups as f64 {
                return Vec::new();
            }
            let (sum, weights, count) = &mut totals[index as usize];
            *sum += weighted;
            *weights += weight;
            *count += 1;
        }
    }
    let mut result = Vec::with_capacity(groups * 2);
    for (sum, weights, count) in totals {
        if count == 0 || !sum.is_finite() {
            return Vec::new();
        }
        result.extend([
            if weights > 0.0 { sum / weights } else { 0.0 },
            count as f64,
        ]);
    }
    result
}

/// Return roster index, positive-stage mean and tier in stable descending order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn classify_players(damage: &[f64], players: usize) -> Vec<f64> {
    if players == 0
        || damage.is_empty()
        || damage.len() > 1_000_000
        || !damage.len().is_multiple_of(players)
    {
        return Vec::new();
    }
    let mut ranked = Vec::with_capacity(players);
    for (index, row) in damage.chunks_exact(damage.len() / players).enumerate() {
        let mut sum = 0.0;
        let mut count = 0;
        for &value in row {
            if !value.is_finite() || value < 0.0 {
                return Vec::new();
            }
            if value > 0.0 {
                sum += value;
                count += 1;
            }
        }
        if !sum.is_finite() {
            return Vec::new();
        }
        ranked.push((index, sum / f64::from(count.max(1))));
    }
    ranked.sort_by(|a, b| b.1.total_cmp(&a.1));
    let strong = (players / 4).max(1);
    let developing = (players * 3).div_ceil(4).max(strong + 1);
    let mut result = Vec::with_capacity(players * 3);
    for (rank, (index, mean)) in ranked.into_iter().enumerate() {
        let tier = if mean == 0.0 || rank >= developing {
            0.0
        } else if rank < strong {
            2.0
        } else {
            1.0
        };
        result.extend([index as f64, mean, tier]);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shared_groups_and_weight_underflow() {
        let hits = [
            30., 0.5, 0., 1., 2., 90., 1., 0., 1., 2., 50., 0., 3., 4., 2.,
        ];
        assert_eq!(
            aggregate_damage(&hits, 5),
            [70., 2., 70., 2., 70., 3., 0., 1., 0., 1.]
        );
        for bad in [-1., 0.5, 3., f64::NAN, f64::INFINITY] {
            assert!(aggregate_damage(&[10., 1., 0., 1., bad], 3).is_empty());
        }
        assert!(aggregate_damage(&hits[..14], 5).is_empty());
        assert!(aggregate_damage(&hits, usize::MAX).is_empty());
    }

    #[test]
    fn stable_quartiles_skip_missing_stages() {
        assert_eq!(
            classify_players(&[0., 0., 10., 30., 20., 0., 5., 1.], 4),
            [1., 20., 2., 2., 20., 1., 3., 3., 1., 0., 0., 0.]
        );
        assert_eq!(classify_players(&[0.], 1), [0., 0., 0.]);
        assert!(classify_players(&[1.], usize::MAX).is_empty());
        assert!(classify_players(&[1., f64::NAN], 1).is_empty());
    }
}
