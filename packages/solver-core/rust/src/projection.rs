//! Signal windows use JavaScript epoch milliseconds. Negative damage marks
//! non-battles, zero marks battles that count only toward activity.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn projection_signals(rows: &[f64], start: f64, end: f64) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<2>();
    if !tail.is_empty() || hits.len() > 200_000 || !start.is_finite() || !end.is_finite() {
        return vec![];
    }
    // Mean followed by per-row flags: event, recent battle, damage record.
    let mut result = vec![0.; hits.len() + 1];
    let mut total = 0.;
    let mut count = 0;
    for (&[time, damage], flags) in hits.iter().zip(&mut result[1..]) {
        if !time.is_finite() || time > end {
            continue;
        }
        if time >= start {
            *flags = if damage >= 0. { 3. } else { 1. };
        }
        if damage > 0. {
            *flags += 4.;
            total += damage;
            count += 1;
        }
    }
    if count > 0 {
        result[0] = total / f64::from(count);
    }
    result
}

/// Candidate-major pairs of personal damage and sample count. Repeated
/// encounters retain their original order, including fractional contributions.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn candidate_fits(rows: &[f64], width: usize) -> Vec<f64> {
    let (cells, tail) = rows.as_chunks::<2>();
    if !tail.is_empty() || width == 0 || cells.len() > 200_000 || !cells.len().is_multiple_of(width)
    {
        return vec![];
    }
    let mut result = Vec::with_capacity(2 * (cells.len() / width));
    for player in cells.chunks_exact(width) {
        let mut sum = 0.;
        let mut count = 0.;
        for &[damage, samples] in player {
            if damage > 0. {
                sum += damage;
                count += samples;
            }
        }
        result.extend([sum.round(), count]);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn inclusive_activity_and_all_prior_damage() {
        let rows = [
            9.,
            20.,
            10.,
            -1.,
            11.,
            0.,
            12.,
            40.,
            13.,
            80.,
            f64::NAN,
            90.,
        ];
        assert_eq!(
            projection_signals(&rows, 10., 12.),
            [30., 4., 1., 3., 7., 0., 0.]
        );
        assert!(projection_signals(&rows[1..], 10., 12.).is_empty());
        assert_eq!(projection_signals(&[], 0., 0.), [0.]);
    }

    #[test]
    fn rounds_after_summing_only_positive_targets() {
        let rows = [1.25, 3., 1.25, 3., 0., 2., 4.4, 1.];
        assert_eq!(candidate_fits(&rows, 2), [3., 6., 4., 1.]);
        assert!(candidate_fits(&rows, 3).is_empty());
        assert!(candidate_fits(&rows[1..], 1).is_empty());
        assert!(candidate_fits(&rows, 0).is_empty());
    }
}
