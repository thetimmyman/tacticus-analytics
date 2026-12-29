use std::collections::HashSet;

/// Cumulative ends partition local calendar hours by member.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn hourly_activity(hours: &[u32], ends: &[u32]) -> Vec<u32> {
    if ends.len() > 4096 || hours.len() > 262144 || ends.last().copied() != Some(hours.len() as u32)
    {
        return vec![];
    }
    let mut counts = vec![0; 24 * ends.len()];

    let mut start = 0;
    for (row, &end) in counts.as_chunks_mut::<24>().0.iter_mut().zip(ends) {
        let Some(group) = hours.get(start..end as usize) else {
            return vec![];
        };
        let mut seen = HashSet::new();
        for &hour in group {
            if seen.insert(hour) {
                row[(hour % 24) as usize] += 1;
            }
        }
        start = end as usize;
    }
    counts
}

const HOUR: i64 = 3_600_000;
const DAY: i64 = 24 * HOUR;

/// Each bit selects a local hour. Resolve the guild's distinct day/hour pairs
/// once, then return cumulative member ends followed by UTC milliseconds.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn guild_sessions(masks: &[u32], offsets: &[f64], start: f64, end: f64) -> Vec<f64> {
    if masks.is_empty()
        || masks.len() > 1024
        || masks
            .iter()
            .any(|&m| m == 0 || m >> 24 != 0 || m.count_ones() > 3)
        || start.fract() != 0.
        || end.fract() != 0.
        || start < 0.
        || end > 253_402_300_800_000.
        || start >= end
        || end - start > (32 * DAY) as f64
        || offsets.is_empty()
        || offsets.len() > 32
        || !offsets.len().is_multiple_of(2)
    {
        return vec![];
    }
    let zones = offsets.as_chunks::<2>().0;
    if zones[0][0] > start - (3 * DAY) as f64
        || zones.iter().any(|&[at, offset]| {
            at.fract() != 0. || offset % 1000. != 0. || offset.abs() >= DAY as f64
        })
        || zones.windows(2).any(|w| w[0][0] >= w[1][0])
    {
        return vec![];
    }
    let offset_at = |at: i64| {
        let i = zones.partition_point(|row| row[0] <= at as f64);
        zones[i - 1][1] as i64
    };
    let (start, end) = (start as i64, end as i64);
    let local_day = |at| (at + offset_at(at)).div_euclid(DAY);
    let hours = masks.iter().fold(0, |all, mask| all | mask);
    let mut calendar = Vec::new();
    for day in local_day(start)..=local_day(end) {
        for hour in 0..24 {
            let bit = 1 << hour;
            if hours & bit == 0 {
                continue;
            }
            let local = day * DAY + hour * HOUR;
            // Match zonedTimeToUtc even for an ambiguous or nonexistent hour.
            // A gap can oscillate, so the fourth guess matters.
            let mut at = local;
            for _ in 0..4 {
                let next = local - offset_at(at);
                if at == next {
                    break;
                }
                at = next;
            }
            if (start..end).contains(&at) {
                calendar.push((at, bit));
            }
        }
    }
    calendar.sort_unstable();
    let mut out = vec![0.; masks.len()];
    for (i, &mask) in masks.iter().enumerate() {
        for &(at, bit) in &calendar {
            if mask & bit != 0 {
                out.push(at as f64);
            }
        }
        out[i] = (out.len() - masks.len()) as f64;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn separate_calendar_hours() {
        let counts = hourly_activity(&[2, 26, 2, 2], &[3, 3, 4]);
        assert_eq!((counts[2], counts[26], counts[50]), (2, 0, 1));
        assert!(hourly_activity(&[1], &[1, 0, 1]).is_empty());
        assert!(hourly_activity(&[1], &[0]).is_empty());
    }

    #[test]
    fn guild_boundaries_and_empty_members() {
        let h = HOUR as f64;
        let zone = [-72. * h, 0.];
        assert_eq!(
            guild_sessions(&[1, 2, 3], &zone, 0., h),
            [1., 1., 2., 0., 0.]
        );
        assert_eq!(guild_sessions(&[3], &zone, 1., 25. * h), [2., h, 24. * h]);
        for bad in [
            &zone[..1],
            &[0., 0.],
            &[-72. * h, 0., -72. * h, h],
            &[-72. * h, f64::NAN],
        ] {
            assert!(guild_sessions(&[1], bad, 0., h).is_empty());
        }
        assert!(guild_sessions(&[1 << 24], &zone, 0., h).is_empty());
        assert!(guild_sessions(&[15], &zone, 0., h).is_empty());
    }

    #[test]
    fn gap_keeps_coincident_hours_and_fold_uses_the_first_guess() {
        let h = HOUR as f64;
        let gap = [-72. * h, -5. * h, 7. * h, -4. * h];
        assert_eq!(
            guild_sessions(&[0b1110], &gap, 5. * h, 10. * h),
            [3., 6. * h, 6. * h, 7. * h]
        );
        let fold = [-72. * h, -4. * h, 6. * h, -5. * h];
        assert_eq!(
            guild_sessions(&[0b110], &fold, 4. * h, 9. * h),
            [2., 5. * h, 7. * h]
        );
    }
}
