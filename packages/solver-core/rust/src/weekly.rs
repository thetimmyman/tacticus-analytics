//! Officer briefing. Each row carries a member/boss/tier index, time and damage.
//! One flag per group lets the caller count a member only once across bosses.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn weekly_improvement(rows: &[f64], groups: usize, week_ago: f64) -> Vec<u8> {
    let (hits, tail) = rows.as_chunks::<3>();
    if !tail.is_empty()
        || hits.len() > 5000
        || !(1..=hits.len()).contains(&groups)
        || !week_ago.is_finite()
    {
        return Vec::new();
    }
    let mut totals = vec![[(0.0, 0usize); 2]; groups];
    for &[id, time, damage] in hits {
        if id.fract() != 0.0
            || !(0.0..groups as f64).contains(&id)
            || !time.is_finite()
            || !damage.is_finite()
        {
            return Vec::new();
        }
        let (sum, count) = &mut totals[id as usize][usize::from(time >= week_ago)];
        *sum += damage;
        *count += 1;
    }
    totals
        .into_iter()
        .map(|[(prior, n), (recent, m)]| {
            u8::from(n >= 2 && m >= 2 && recent / m as f64 > (prior / n as f64) * 1.05)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::weekly_improvement;

    #[test]
    fn inclusive_week_strict_gain_and_minimum_samples() {
        let mut hits = [0., 1., 100., 0., 1., 100., 0., 2., 105., 0., 2., 105.];
        assert_eq!(weekly_improvement(&hits, 1, 2.), [0]);
        hits[11] = 106.;
        assert_eq!(weekly_improvement(&hits, 1, 2.), [1]);
        assert_eq!(weekly_improvement(&hits[3..], 1, 2.), [0]);
        assert!(weekly_improvement(&hits[1..], 1, 2.).is_empty());
        hits[0] = 1.;
        assert!(weekly_improvement(&hits, 1, 2.).is_empty());
    }
}
