/// Each event carries time, value (score or level), team and kind.
/// Kinds 0/1 are other/selection. Battles encode two roster sides
/// (0 absent, 1 ours, 2 theirs) as 2 + activity + 3 * zone.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn war_activity(rows: &[f64], our_team: f64) -> Vec<f64> {
    if rows.len() > 400_000 || !rows.len().is_multiple_of(4) {
        return vec![];
    }
    let mut out = vec![0.; 8];
    let mut first = f64::INFINITY;
    let mut last = f64::NEG_INFINITY;
    let mut selected = f64::NEG_INFINITY;
    out[7] = f64::NAN;
    let known = our_team > 0. && our_team.fract() == 0.;
    for row in rows.as_chunks::<4>().0 {
        let (time, value, team, kind) = (row[0], row[1], row[2], row[3]);
        if time.is_finite() {
            first = first.min(time);
            last = last.max(time);
        }
        if kind == 0. {
            continue;
        }
        if kind == 1. {
            let at = if time.is_finite() { time } else { 0. };
            if value.is_finite() && at >= selected {
                selected = at;
                out[7] = value;
            }
            continue;
        }
        if !(2.0..=10.0).contains(&kind)
            || kind.fract() != 0.
            || value.abs() > u32::MAX as f64
            || value.fract() != 0.
        {
            return vec![];
        }
        out[4] += 1.;
        let sides = kind as usize - 2;
        let by_team = if team == our_team { 1 } else { 2 };
        let activity = if team.is_nan() { sides % 3 } else { by_team };
        let zone = if sides / 3 == 0 {
            0
        } else if known && !team.is_nan() {
            by_team
        } else {
            sides / 3
        };
        if activity != 0 {
            out[activity - 1] += value;
        }
        if zone != 0 {
            out[zone + 1] += value;
        }
    }
    out[5] = if first.is_finite() { first } else { 0. };
    out[6] = if last.is_finite() { last } else { 0. };
    out
}

#[cfg(test)]
mod tests {
    use super::war_activity;
    #[test]
    fn separate_credit_and_last_selection_on_ties() {
        let n = f64::NAN;
        let rows = [
            5., 3., n, 7., 5., 3., n, 7., 1., 7., 0., 8., n, 4., n, 1., 0., 6., n, 1., 2., 8., 1.,
            2.,
        ];
        assert_eq!(war_activity(&rows, 0.), [7., 14., 6., 7., 4., 0., 5., 6.]);
        assert_eq!(war_activity(&rows, 1.), [8., 13., 6., 7., 4., 0., 5., 6.]);
        assert!(war_activity(&rows[..3], 1.).is_empty());
        assert!(war_activity(&[1., 0.5, n, 2.], 1.).is_empty());
    }
}
