//! Encounter summaries and hourly rates share stable chronological hit selection.
use std::collections::{BTreeMap, HashMap};

#[derive(Default)]
struct RaidLoop {
    first: Option<f64>,
    last: Option<f64>,
    tokens: usize,
    final_hit: Option<(f64, Option<bool>)>,
    cap: Option<(f64, f64)>,
    damage: f64,
}

impl RaidLoop {
    fn rate(&self) -> Option<f64> {
        let minutes = (self.last? - self.first?) / 60_000.;
        let defeated =
            self.final_hit?.1? || self.cap.is_some_and(|(_, hp)| hp > 0. && self.damage >= hp);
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
        group.record(start, end, damage, Some(kill == 1.), hp);
    }
    let mut sum = 0.;
    let mut count = 0.;
    for rate in bosses.iter().flatten().filter_map(RaidLoop::rate) {
        sum += rate;
        count += 1.;
    }
    vec![sum, count]
}

impl RaidLoop {
    fn record(&mut self, start: f64, end: f64, damage: f64, kill: Option<bool>, hp: f64) {
        self.tokens += 1;
        self.damage += damage;
        let time = if end.is_nan() {
            0.
        } else {
            self.first = Some(self.first.map_or(start, |t| t.min(start)));
            self.last = Some(self.last.map_or(end, |t| t.max(end)));
            end
        };
        // Stable sort picks the last tied hit but the first tied non-null cap.
        if self.final_hit.is_none_or(|(t, _)| time >= t) {
            self.final_hit = Some((time, kill));
        }
        if !hp.is_nan() && self.cap.is_none_or(|(t, _)| time < t) {
            self.cap = Some((time, hp));
        }
    }
}

/// Encounter rows: set, loop, start/end ms, damage, remaining HP, cap.
/// Missing timestamps and HP use NaN. Unlike hourly rates, explicit remaining
/// HP takes precedence over accumulated damage, and a zero cap is meaningful.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn boss_loops(rows: &[f64]) -> Vec<f64> {
    const SAFE: f64 = 9_007_199_254_740_991.;
    let (hits, tail) = rows.as_chunks::<7>();
    if !tail.is_empty() || hits.len() > 100_000 {
        return vec![];
    }
    let mut groups = BTreeMap::<_, RaidLoop>::new();
    for &[set, number, start, end, damage, remaining, hp] in hits {
        if set.fract() != 0.
            || !(0.0..=SAFE).contains(&set)
            || number.fract() != 0.
            || number.abs() > SAFE
            || damage.fract() != 0.
            || damage < 0.
            || start.is_infinite()
            || end.is_infinite()
            || start.is_nan() != end.is_nan()
            || remaining.is_infinite()
            || hp.is_infinite()
        {
            return vec![];
        }
        let group = groups.entry((number as i64, set as i64)).or_default();
        group.record(
            start,
            end,
            damage,
            (!remaining.is_nan()).then_some(remaining <= 0.),
            hp,
        );
        if group.damage > SAFE {
            return vec![];
        }
    }
    // Traversal by loop then set also visits each set in increasing loop order.
    let mut numbering = HashMap::new();
    for &(number, set) in groups.keys() {
        let (last, zero, steps, multiple) =
            numbering.entry(set).or_insert((None, false, true, false));
        *multiple = last.is_some();
        *steps &= last.is_none_or(|n| number == n + 2);
        *zero |= number == 0;
        *last = Some(number);
    }
    let mut output = Vec::with_capacity(groups.len() * 8);
    for ((number, set), group) in groups {
        let (_, zero, steps, multiple) = numbering[&set];
        let skipping = steps && multiple;
        let display = if skipping {
            number.div_euclid(2) + 1
        } else if zero {
            number + 1
        } else {
            number.max(0)
        };
        let defeated = group
            .final_hit
            .and_then(|(_, kill)| kill)
            .unwrap_or_else(|| group.cap.is_some_and(|(_, hp)| group.damage >= hp));
        output.extend([
            set as f64,
            number as f64,
            display as f64,
            group.tokens as f64,
            group.first.unwrap_or(f64::NAN),
            group.last.unwrap_or(f64::NAN),
            if defeated { 1. } else { 0. },
            group.damage,
        ]);
    }
    output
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

    #[test]
    fn encounter_order_numbering_and_hp_precedence() {
        let n = f64::NAN;
        let rows = [
            [1., 2., 4., 5., 10., 0., 0.],
            [0., 2., 1., 3., 1., n, 0.],
            [1., 0., 1., 2., 2., n, 3.],
            [1., 2., 2., 5., 3., 1., n],
            [1., 2., n, n, 1., 0., n],
        ];
        assert_eq!(
            boss_loops(rows.as_flattened()),
            [
                1., 0., 1., 1., 1., 2., 0., 2., 0., 2., 2., 1., 1., 3., 1., 1., 1., 2., 2., 3., 2.,
                5., 0., 14.
            ]
        );
        assert!(boss_loops(&[0.; 6]).is_empty());
        assert!(boss_loops(&[0., 0., n, 1., 1., n, n]).is_empty());
    }
}
