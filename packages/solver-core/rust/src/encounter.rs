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

/// Resolve each distinct target once. Return occurrence budgets followed by
/// the distinct score rows, so later loops can change HP and officer intent.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn unified_encounters(
    overall: &[f64],
    guild: &[f64],
    specific: &[f64],
    indices: &[u32],
    limits: &[f64],
    options: &[f64],
) -> Vec<f64> {
    let [minimum, pessimism, multiplier] = *options else {
        return vec![];
    };
    let (pairs, tail) = limits.as_chunks::<2>();
    if indices.is_empty()
        || indices.len() > 100_000
        || !tail.is_empty()
        || pairs.len() != indices.len()
        || !minimum.is_finite()
        || minimum < 0.
        || minimum.fract() != 0.
        || !pessimism.is_finite()
        || pessimism <= 0.
        || !multiplier.is_finite()
        || multiplier < 1.
        || multiplier.fract() != 0.
    {
        return vec![];
    }
    let projected = encounter_projections(overall, guild, specific);
    let Some((means, scores)) = projected.split_at_checked(guild.len()) else {
        return vec![];
    };
    let mut result = Vec::with_capacity(indices.len() * 5 + scores.len());
    for (&index, &[hp, cap]) in indices.iter().zip(pairs) {
        let Some(&mean) = means.get(index as usize) else {
            return vec![];
        };
        if !mean.is_finite() || !hp.is_finite() || hp <= 0. || !cap.is_finite() || cap < 0. {
            return vec![];
        }
        result.extend(crate::encounter_token_budget(
            mean, hp, minimum, pessimism, multiplier, cap,
        ));
    }
    result.extend_from_slice(scores);
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shared_scores_keep_occurrence_limits() {
        let run = |indices: &[u32], limits: &[f64]| {
            unified_encounters(
                &[100., 0.],
                &[0., 80.],
                &[0., 0., 120., 0.],
                indices,
                limits,
                &[2., 0.7, 2.],
            )
        };
        assert_eq!(
            run(&[1, 0, 1], &[281., 1.9, 70., 0., 141., 0.]),
            vec![1., 1., 1., 5., 1., 2., 2., 2., 2., 0., 2., 3., 6., 3., 0., 100., 0., 120., 80.]
        );
        assert!(run(&[0, 2], &[1., 0., 1., 0.]).is_empty());
        assert!(run(&[0], &[1., 0., 1.]).is_empty());
        assert!(run(&[0], &[f64::NAN, 0.]).is_empty());
    }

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
