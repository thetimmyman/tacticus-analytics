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
    // Source order breaks ties, including +0 and -0, even across the cutoff.
    let compare = |&a: &u32, &b: &u32| {
        let (i, j) = (2 * a as usize, 2 * b as usize);
        scores[j]
            .partial_cmp(&scores[i])
            .unwrap()
            .then_with(|| scores[j + 1].partial_cmp(&scores[i + 1]).unwrap())
            .then(a.cmp(&b))
    };
    let mut result = Vec::with_capacity(cells.len().min(groups * 50));
    for mut bucket in buckets {
        if bucket.is_empty() {
            return vec![];
        }
        if bucket.len() > 50 {
            bucket.select_nth_unstable_by(50, compare);
            bucket.truncate(50);
        }
        bucket.sort_unstable_by(compare);
        result.extend(bucket);
    }
    result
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
