//! Numeric lifetime raid history from raid-history.ts. Positive season IDs
//! are dense in first-seen order. Season zero contributes only to lifetime stats.
use std::collections::HashSet;

const BATTLE: u8 = 1;
const BOMB: u8 = 2;
const PRIME: u8 = 4;
const SIDE: u8 = 8;
const RECENT: u8 = 16;

#[derive(Default, Clone)]
struct Season {
    damage: f64,
    submissions: usize,
    kills: usize,
    days: HashSet<i32>,
}

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn achievement_stats(rows: &[f64], seasons: usize) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<6>();
    if !tail.is_empty() || hits.len() > 1_000_000 || seasons > hits.len() {
        return Vec::new();
    }
    let mut groups = vec![Season::default(); seasons];
    let mut days = HashSet::new();
    let (mut battles, mut bombs, mut total, mut best_hit, mut best_bomb) =
        (0., 0., 0., 0_f64, 0_f64);
    let (mut kills, mut primes, mut sides, mut perfect, mut near, mut recent) =
        (0., 0., 0., 0., 0., 0.);
    for &[id, day, damage, hp, max, flags] in hits {
        if id.fract() != 0.
            || !(0.0..=seasons as f64).contains(&id)
            || (!day.is_nan() && (day.fract() != 0. || day.abs() > 100_000_000.))
            || !damage.is_finite()
            || hp.is_infinite()
            || max.is_infinite()
            || flags.fract() != 0.
            || !(0.0..=31.).contains(&flags)
        {
            return Vec::new();
        }
        let flags = flags as u8;
        if day.is_finite() {
            days.insert(day as i32);
        }
        if id > 0. {
            let group = &mut groups[id as usize - 1];
            group.damage += damage;
            group.submissions += 1;
            group.kills += usize::from(hp == 0.);
            if day.is_finite() {
                group.days.insert(day as i32);
            }
        }
        total += damage;
        if flags & BATTLE != 0 {
            battles += 1.;
            best_hit = best_hit.max(damage);
        }
        if flags & BOMB != 0 {
            bombs += 1.;
            best_bomb = best_bomb.max(damage);
        }
        if flags & RECENT != 0 {
            recent += 1.;
        }
        if hp == 0. {
            kills += 1.;
            if flags & PRIME != 0 {
                primes += 1.;
            }
            if flags & SIDE != 0 {
                sides += 1.;
            }
            if max > 0. && damage >= max {
                perfect += 1.;
            }
        } else if max > 0. && hp > 0. && hp / max <= 0.05 {
            near += 1.;
        }
    }
    // Damage can decrease, so take maxima only after the last hit.
    let mut damage = 0_f64;
    let (mut submissions, mut sweeps, mut active) = (0, 0, 0);
    for group in groups {
        damage = damage.max(group.damage);
        submissions = submissions.max(group.submissions);
        sweeps = sweeps.max(group.kills);
        active = active.max(group.days.len());
    }
    vec![
        battles,
        bombs,
        total,
        best_hit,
        best_bomb,
        damage,
        submissions as f64,
        kills,
        primes,
        sides,
        sweeps as f64,
        perfect,
        near,
        days.len() as f64,
        active as f64,
        recent,
    ]
}

#[cfg(test)]
mod tests {
    use super::achievement_stats;
    #[test]
    fn unscoped_and_missing_values() {
        let n = f64::NAN;
        let rows = [
            [1., 0., 100., 0., 100., 29.],
            [1., 0., -1., 5., 100., 2.],
            [0., n, 5., n, 100., 2.],
        ]
        .concat();
        assert_eq!(
            achievement_stats(&rows, 1),
            [1., 2., 104., 100., 5., 99., 2., 1., 1., 1., 1., 1., 1., 1., 1., 1.]
        );
        assert!(achievement_stats(&rows, 0).is_empty());
        assert!(achievement_stats(&rows[1..], 1).is_empty());
    }
}
