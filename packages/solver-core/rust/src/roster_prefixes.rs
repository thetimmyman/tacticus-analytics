//! Ordered, bidirectional prefix lookup after exact roster resolution.

/// Cumulative byte ends delimit roster aliases followed by queries. Return
/// one-based alias positions (zero for absent), never a power-based ranking.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn roster_prefixes(text: &[u8], ends: &[u32], owned: usize) -> Vec<u32> {
    if !(1..=900).contains(&owned)
        || ends.len() <= owned
        || ends.len() > owned + 4096
        || text.len() > 262_144
        || ends.last().copied() != Some(text.len() as u32)
    {
        return Vec::new();
    }
    let mut start = 0;
    let mut words = Vec::with_capacity(ends.len());
    for &end in ends {
        let Some(word) = text.get(start..end as usize) else {
            return Vec::new();
        };
        let Some((head, tail)) = word.split_first_chunk::<4>() else {
            return Vec::new();
        };
        words.push((u32::from_le_bytes(*head), tail));
        start = end as usize;
    }
    let (aliases, queries) = words.split_at(owned);
    // Insert backwards so every collision chain retains original roster order.
    let bucket = |key: u32| (key.wrapping_mul(0x9e37_79b9) >> 24) as usize;
    let mut heads = [owned; 256];
    let mut next = vec![owned; owned];
    for (i, &(key, _)) in aliases.iter().enumerate().rev() {
        next[i] = std::mem::replace(&mut heads[bucket(key)], i);
    }
    queries
        .iter()
        .map(|&(key, query)| {
            let mut i = heads[bucket(key)];
            while let Some(&(candidate, tail)) = aliases.get(i) {
                if candidate == key && (tail.starts_with(query) || query.starts_with(tail)) {
                    return i as u32 + 1;
                }
                i = next[i];
            }
            0
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::roster_prefixes;

    #[test]
    fn first_compatible_alias_wins_in_both_directions() {
        let text = b"alphalongalphabetaalphalalphaxbetazzalphother";
        assert_eq!(
            roster_prefixes(text, &[9, 14, 18, 24, 30, 36, 40, 45], 3),
            [1, 2, 3, 1, 0]
        );
    }

    #[test]
    fn rejects_short_or_invalid_ranges() {
        for ends in [[3, 8], [9, 8], [4, 7], [5, 8]] {
            assert!(roster_prefixes(b"abcdefgh", &ends, 1).is_empty());
        }
        assert!(roster_prefixes(b"abcdefgh", &[4, 8], 0).is_empty());
        assert!(roster_prefixes(b"abcdefgh", &[4, 8], 2).is_empty());
    }
}
