//! One row per distinct encounter, columns in original roster order.
//! Zero represents missing signal, excluded from the divisor.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn encounter_means(overall: &[f64], guild: &[f64], specific: &[f64]) -> Vec<f64> {
    resolve(overall, guild, specific, false)
}

/// Means followed by target-major player damage for the season simulation.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn encounter_projections(overall: &[f64], guild: &[f64], specific: &[f64]) -> Vec<f64> {
    resolve(overall, guild, specific, true)
}

fn resolve(overall: &[f64], guild: &[f64], specific: &[f64], retain: bool) -> Vec<f64> {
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
    let mut output = Vec::with_capacity(guild.len() + if retain { specific.len() } else { 0 });
    output.resize(guild.len(), 0.);
    for (index, (row, &pooled)) in specific.chunks_exact(overall.len()).zip(guild).enumerate() {
        let mut sum = 0.;
        let mut count = 0;
        for (&target, &player) in row.iter().zip(overall) {
            let value = if target > 0. {
                target
            } else if player > 0. {
                player
            } else {
                pooled.max(0.)
            };
            if retain {
                output.push(value);
            }
            if value > 0. {
                sum += value;
                count += 1;
            }
        }
        if count > 0 {
            output[index] = sum / f64::from(count);
        }
    }
    output
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn projections_retain_zeroes_and_member_order() {
        let rows = [8., 0., 0., 0., 0., 0.];
        let result = encounter_projections(&[3., 4., 0.], &[7., -1.], &rows);
        assert_eq!(result, vec![19. / 3., 3.5, 8., 4., 7., 3., 4., 0.]);
        assert!(encounter_projections(&[1.], &[2.], &rows).is_empty());
        assert!(encounter_projections(&[1.], &[2.], &[f64::NAN]).is_empty());
    }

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
