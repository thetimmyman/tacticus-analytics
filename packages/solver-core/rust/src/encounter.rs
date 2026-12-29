//! One row per distinct encounter, columns in original roster order.
//! Zero represents missing signal, excluded from the divisor.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn encounter_means(overall: &[f64], guild: &[f64], specific: &[f64]) -> Vec<f64> {
    if overall.is_empty()
        || specific.len() > 100_000
        || guild.len().checked_mul(overall.len()) != Some(specific.len())
        || overall
            .iter()
            .chain(guild)
            .chain(specific)
            .any(|v| !v.is_finite())
    {
        return vec![];
    }
    specific
        .chunks_exact(overall.len())
        .zip(guild)
        .map(|(row, &pooled)| {
            let mut sum = 0.;
            let mut count = 0;
            for (&target, &player) in row.iter().zip(overall) {
                let value = if target > 0. {
                    target
                } else if player > 0. {
                    player
                } else {
                    pooled
                };
                if value > 0. {
                    sum += value;
                    count += 1;
                }
            }
            if count > 0 {
                sum / f64::from(count)
            } else {
                0.
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn precedence_and_missing_signal() {
        assert_eq!(
            encounter_means(&[3., 4., 0.], &[7., 0.], &[8., 0., 0., 0., 0., 0.]),
            vec![19. / 3., 3.5]
        );
        assert_eq!(encounter_means(&[0.], &[0.], &[0.]), vec![0.]);
        assert!(encounter_means(&[1.], &[2.], &[]).is_empty());
        assert!(encounter_means(&[], &[2.], &[]).is_empty());
        assert!(encounter_means(&[1.], &[2.], &[f64::NAN]).is_empty());
    }

    #[test]
    fn accumulates_in_member_order() {
        assert_eq!(
            encounter_means(&[1e16, 1., 1.], &[0.], &[0.; 3]),
            vec![1e16 / 3.]
        );
    }
}
