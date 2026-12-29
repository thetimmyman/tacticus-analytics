//! Candidate rows contain five 3-bit attacker slots, battle index, recorded
//! outcome, survivor flag, score (NaN if absent), zone and debuff indices,
//! then five defender indices (zero padding). Only indices cross the boundary.
use std::collections::HashMap;

fn exact_team(mut slots: u32) -> bool {
    let mut mask = 0;
    for _ in 0..5 {
        mask |= 1 << (slots & 7);
        slots >>= 3;
    }
    slots == 0 && mask == 0b11111
}

// Return the first row for each label to retain input order on locale ties.
#[derive(Default)]
struct Groups<const N: usize> {
    indices: HashMap<[u32; N], usize>,
    entries: Vec<[f64; 3]>,
}

impl<const N: usize> Groups<N> {
    fn count(&mut self, key: [u32; N], row: usize, win: bool) {
        let index = *self.indices.entry(key).or_insert_with(|| {
            self.entries.push([row as f64, 0., 0.]);
            self.entries.len() - 1
        });
        self.entries[index][1] += 1.;
        self.entries[index][2] += u8::from(win) as f64;
    }
}

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn war_team(input: &[f64]) -> Vec<f64> {
    let (rows, tail) = input.as_chunks::<12>();
    if !tail.is_empty() || rows.len() > 100_000 {
        return vec![];
    }
    let mut seen = vec![false; rows.len()];
    let mut totals = [0.; 5]; // uses, wins, losses, score sum, scored uses
    let mut zones = Groups::default();
    let mut debuffs = Groups::default();
    let mut defenses = Groups::<5>::default();
    for (i, row) in rows.iter().enumerate() {
        if !exact_team(row[0] as u32) {
            continue;
        }
        let Some(used) = seen.get_mut(row[1] as usize) else {
            return vec![];
        };
        if std::mem::replace(used, true) {
            continue;
        }
        let win = row[2] == 1. && row[3] == 0.;
        totals[0] += 1.;
        if win {
            totals[1] += 1.;
        } else if row[2] != 0. {
            totals[2] += 1.;
        }
        if !row[4].is_nan() {
            totals[3] += row[4];
            totals[4] += 1.;
        }
        zones.count([row[5] as u32], i, win);
        debuffs.count([row[6] as u32], i, win);
        if row[7] != 0. {
            let mut defense = std::array::from_fn(|j| row[7 + j] as u32);
            defense.sort_unstable();
            defenses.count(defense, i, win);
        }
    }
    let mut result = totals.to_vec();
    for entries in [zones.entries, debuffs.entries, defenses.entries] {
        result.push(entries.len() as f64);
        result.extend(entries.into_iter().flatten());
    }
    result
}

#[test]
fn exact_before_dedup_and_unknowns_count_as_uses() {
    let team = 0o1234 as f64;
    let n = f64::NAN;
    let rows = [
        [0o1233 as f64, 0., 1., 0., 99., 0., 0., 0., 0., 0., 0., 0.],
        [team, 0., 1., 1., 0., 0., 0., 1., 2., 0., 0., 0.],
        [team, 0., 1., 0., 99., 0., 0., 0., 0., 0., 0., 0.],
        [0o43210 as f64, 1., 1., 0., n, 0., 1., 2., 1., 0., 0., 0.],
        [team, 2., 0., 0., n, 0., 1., 0., 0., 0., 0., 0.],
        [team, 3., 2., 0., 4., 0., 1., 0., 0., 0., 0., 0.],
    ];
    assert_eq!(
        war_team(rows.as_flattened()),
        [4., 1., 2., 4., 2., 1., 1., 4., 1., 2., 1., 1., 0., 3., 3., 1., 1., 1., 2., 1.]
    );
}

#[test]
fn empty_and_invalid_batches_are_distinct() {
    assert_eq!(war_team(&[]), [0.; 8]);
    assert!(war_team(&[0.; 11]).is_empty());
    assert!(war_team(&[0o1234 as f64, 1., 0., 0., 0., 0., 0., 0., 0., 0., 0., 0.]).is_empty());
}
