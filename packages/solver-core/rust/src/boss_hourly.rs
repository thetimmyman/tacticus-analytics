//! Defeated loop rates in first-seen boss, then first-seen loop order.
use std::collections::HashMap;

#[derive(Default)]
struct RaidLoop {
    first: Option<f64>,
    last: Option<f64>,
    final_hit: Option<(f64, bool)>,
    cap: Option<(f64, f64)>,
    damage: f64,
}

impl RaidLoop {
    fn rate(&self) -> Option<f64> {
        let minutes = (self.last? - self.first?) / 60_000.;
        let defeated =
            self.final_hit?.1 || self.cap.is_some_and(|(_, hp)| hp > 0. && self.damage >= hp);
        if minutes > 0. && defeated {
            Some((self.damage * 60.) / minutes)
        } else {
            None
        }
    }
}

/// Rows: dense boss, loop, start/end ms, exact damage, killing hit, max HP.
/// NaN marks missing times or HP. Return rate sum and count for JS rounding.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn boss_hourly(rows: &[f64]) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<7>();
    if !tail.is_empty() || hits.len() > 100_000 {
        return vec![];
    }
    let mut bosses: Vec<Vec<RaidLoop>> = Vec::new();
    let mut slots = HashMap::new();
    for &[boss, number, start, end, damage, kill, hp] in hits {
        if boss.fract() != 0.
            || boss < 0.
            || boss > bosses.len() as f64
            || number.fract() != 0.
            || number.abs() > 9_007_199_254_740_991.
            || damage.fract() != 0.
            || damage < 0.
            || (kill != 0. && kill != 1.)
            || start.is_infinite()
            || end.is_infinite()
            || start.is_nan() != end.is_nan()
            || hp.is_infinite()
        {
            return vec![];
        }
        let id = boss as usize;
        if id == bosses.len() {
            bosses.push(Vec::new());
        }
        let loops = &mut bosses[id];
        let slot = *slots.entry((id, number as i64)).or_insert_with(|| {
            loops.push(RaidLoop::default());
            loops.len() - 1
        });
        let group = &mut loops[slot];
        group.damage += damage;
        let time = if end.is_nan() {
            0.
        } else {
            group.first = Some(group.first.map_or(start, |t| t.min(start)));
            group.last = Some(group.last.map_or(end, |t| t.max(end)));
            end
        };
        // Stable sort picks the last tied hit but the first tied non-null cap.
        if group.final_hit.is_none_or(|(t, _)| time >= t) {
            group.final_hit = Some((time, kill == 1.));
        }
        if !hp.is_nan() && group.cap.is_none_or(|(t, _)| time < t) {
            group.cap = Some((time, hp));
        }
    }
    let mut sum = 0.;
    let mut count = 0.;
    for rate in bosses.iter().flatten().filter_map(RaidLoop::rate) {
        sum += rate;
        count += 1.;
    }
    vec![sum, count]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stable_ties_and_missing_times() {
        let n = f64::NAN;
        let mut rows = [
            [0., 1., 0., 60_000., 2., 1., 0.],
            [0., 1., 0., 60_000., 2., 0., 1.],
            [0., 1., n, n, 1., 1., n],
        ];
        assert_eq!(boss_hourly(rows.as_flattened()), [0., 0.]);
        rows[1][5] = 1.;
        assert_eq!(boss_hourly(rows.as_flattened()), [300., 1.]);
    }

    #[test]
    fn interleaved_loops_preserve_nested_sum_order() {
        let rows = [
            [0., 0., 0., 1., 5_000_000_000., 1., 0.],
            [1., 0., 0., 3_600_000., 2., 1., 0.],
            [0., 1., 0., 3_600_000., 1., 0., 1.],
            [1., 1., 1., 1., 10., 1., 0.],
        ];
        let big = 300_000_000_000. / (1. / 60_000.);
        assert_eq!(boss_hourly(rows.as_flattened()), [big + 1. + 2., 3.]);
        assert!(boss_hourly(&[0.; 6]).is_empty());
        assert!(boss_hourly(&rows[1]).is_empty());
    }
}
