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
}
