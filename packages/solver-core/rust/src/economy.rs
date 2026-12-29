//! Numeric season pace in roster order. Member identity stays with the caller.

/// Input triples: bank, season attacks, recent attacks. Output starts with raw
/// used, remaining, waste and risk count, then used/remaining/waste per member.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn season_economy(
    rows: &[f64],
    regen: f64,
    days: f64,
    window: f64,
    cap: f64,
    daily: f64,
) -> Vec<f64> {
    if rows.len() > 30_000
        || !rows.len().is_multiple_of(3)
        || !rows.iter().copied().all(f64::is_finite)
        || ![regen, days, window, cap, daily]
            .iter()
            .all(|&n| n.is_finite() && n >= 0.0)
        || window == 0.0
        || regen.fract() != 0.0
    {
        return Vec::new();
    }
    let mut result = Vec::with_capacity(4 + rows.len());
    result.resize(4, 0.0);
    for &[bank, attacks, recent] in rows.as_chunks::<3>().0 {
        let used = attacks.floor().max(0.0);
        let room = (cap - used).max(0.0);
        let remaining = (bank.max(0.0) + regen).min(room);
        let deficit = (daily - recent.max(0.0) / window).max(0.0);
        let waste = regen.min(room).min(deficit * days);
        result[0] += used;
        result[1] += remaining;
        result[2] += waste;
        if waste >= 1.0 {
            result[3] += 1.0;
        }
        result.extend([used, remaining, waste]);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fractional_room_and_risk_boundary() {
        assert_eq!(
            season_economy(
                &[0.25, 1.9, 2., 3., 4.1, -1., 1., 6., 0.],
                2.,
                1.,
                2.,
                4.5,
                2.
            ),
            [11., 2.75, 1.5, 1., 1., 2.25, 1., 4., 0.5, 0.5, 6., 0., 0.]
        );
    }

    #[test]
    fn rejects_bad_batches() {
        let oversized = vec![0.; 30_003];
        for rows in [&[1.][..], &[1., f64::NAN, 0.], &oversized] {
            assert!(season_economy(rows, 1., 1., 1., 1., 1.).is_empty());
        }
    }
}
