/// Top 50 source indices per dense cell, concatenated in cell order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn atlas_cells(cells: &[u32], scores: &[f64], groups: usize) -> Vec<u32> {
    if cells.len() > 100_000
        || groups == 0
        || groups > cells.len().min(512)
        || scores.len() != cells.len() * 2
        || scores.iter().any(|x| !x.is_finite())
    {
        return vec![];
    }
    let mut buckets = vec![Vec::new(); groups];
    for (i, &cell) in cells.iter().enumerate() {
        let Some(bucket) = buckets.get_mut(cell as usize) else {
            return vec![];
        };
        bucket.push(i as u32);
    }
    let mut result = Vec::with_capacity(cells.len().min(groups * 50));
    for mut bucket in buckets {
        if bucket.is_empty() {
            return vec![];
        }
        rank_prefix(&mut bucket, scores, 50);
        result.extend(bucket);
    }
    result
}

// Source order breaks ties, including +0 and -0, even across the cutoff.
fn rank_prefix(bucket: &mut Vec<u32>, scores: &[f64], limit: usize) {
    let by_score = |&a: &u32, &b: &u32| {
        let (i, j) = (2 * a as usize, 2 * b as usize);
        scores[j]
            .partial_cmp(&scores[i])
            .unwrap()
            .then_with(|| scores[j + 1].partial_cmp(&scores[i + 1]).unwrap())
    };
    if bucket.len() <= limit {
        bucket.sort_by(by_score);
        return;
    }
    let compare = |a: &u32, b: &u32| by_score(a, b).then(a.cmp(b));
    bucket.select_nth_unstable_by(limit, compare);
    bucket.truncate(limit);
    bucket.sort_unstable_by(compare);
}

/// Contiguous boss groups, each scored by descending P90 then optional mean.
/// The live aggregate uses a zero secondary score and caps before deduplication.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn atlas_rank(sizes: &[u32], scores: &[f64], limit: usize) -> Vec<u32> {
    if sizes.len() > 512
        || scores.len() > 200_000
        || limit == 0
        || scores.iter().any(|v| !v.is_finite())
    {
        return vec![];
    }
    let mut result = Vec::new();
    let mut start = 0;
    for &size in sizes {
        if size == 0 || size > 100_000 {
            return vec![];
        }
        let end = start + size;
        if end as usize * 2 > scores.len() {
            return vec![];
        }
        let mut group = (start..end).collect();
        rank_prefix(&mut group, scores, limit);
        result.extend(group);
        start = end;
    }
    if start as usize * 2 != scores.len() {
        return vec![];
    }
    result
}

#[test]
fn boss_prefix_preserves_source_ties_and_group_boundaries() {
    let scores = [1., 2., 1., 3., 1., 2., -0., 0., 0., 0.];
    assert_eq!(atlas_rank(&[3, 2], &scores, 2), [1, 0, 3, 4]);
    assert_eq!(atlas_rank(&[3, 2], &scores, 5), [1, 0, 2, 3, 4]);
    assert!(atlas_rank(&[4], &scores, 2).is_empty());
    assert!(atlas_rank(&[u32::MAX], &scores, 2).is_empty());
    assert!(atlas_rank(&[1], &[f64::NAN, 0.], 1).is_empty());
}

/// Winners in first-appearance order. Slot zero marks excluded rows.
/// Each allowed rarity has five sets of three encounters.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn atlas_best(cells: &[u32], scores: &[f64]) -> Vec<u32> {
    if cells.len() > 100_000 || scores.len() != 2 * cells.len() {
        return vec![];
    }
    let mut positions = [usize::MAX; 1 + 15 * 32];
    let mut winners = Vec::new();
    for (i, &cell) in cells.iter().enumerate() {
        let damage = scores[2 * i];
        let attacks = scores[2 * i + 1];
        if !damage.is_finite() || !attacks.is_finite() {
            return vec![];
        }
        if cell == 0 {
            continue;
        }
        let Some(pos) = positions.get_mut(cell as usize) else {
            return vec![];
        };
        if *pos == usize::MAX {
            *pos = winners.len();
            winners.push(i as u32);
        } else {
            let j = 2 * winners[*pos] as usize;
            if (damage, attacks) > (scores[j], scores[j + 1]) {
                winners[*pos] = i as u32;
            }
        }
    }
    winners
}

#[test]
fn recommendation_order_and_ties() {
    assert_eq!(
        atlas_best(
            &[480, 0, 1, 480, 480, 1],
            &[0., 1., 99., 9., -2., 8., -0., 2., 0., 2., -1., 0.]
        ),
        [3, 5]
    );
    assert!(atlas_best(&[1, 481], &[0.; 4]).is_empty());
    assert!(atlas_best(&[1], &[0.]).is_empty());
    assert!(atlas_best(&[1], &[0., f64::INFINITY]).is_empty());
}
#[cfg(test)]
mod tests {
    use super::atlas_cells;

    #[test]
    fn interleaved_cells_use_attack_count_then_source_order() {
        assert_eq!(
            atlas_cells(&[1, 0, 1, 1], &[0., 1., 3., 2., -0., 2., 0., 2.], 2),
            [1, 2, 3, 0]
        );
        assert_eq!(
            atlas_cells(&[0; 51], &[0.; 102], 1),
            (0..50).collect::<Vec<_>>()
        );
        assert!(atlas_cells(&[0, 0], &[0.; 4], 2).is_empty());
        assert!(atlas_cells(&[1], &[0.; 2], 1).is_empty());
        assert!(atlas_cells(&[0], &[f64::NAN, 0.], 1).is_empty());
    }
}
