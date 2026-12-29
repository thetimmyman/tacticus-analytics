//! Bidirectional substring membership over JS-lowercased UTF-16 names.

struct Name<'a> {
    text: &'a [u16],
    mask: u64,
}

impl Name<'_> {
    fn overlaps(&self, other: &Self) -> bool {
        let (short, long) = if self.text.len() <= other.text.len() {
            (self, other)
        } else {
            (other, self)
        };
        // A missing code unit rules out containment. Collisions still need an exact check.
        short.text.is_empty()
            || (short.mask & !long.mask == 0
                && long
                    .text
                    .windows(short.text.len())
                    .any(|part| part == short.text))
    }
}

/// Cumulative ends delimit roster names followed by distinct queries.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn roster_coverage(text: &[u16], ends: &[u32], owned: usize) -> Vec<u8> {
    if !(1..=300).contains(&owned)
        || ends.len() <= owned
        || ends.len() > owned + 4096
        || text.len() > 262_144
        || ends.last().copied() != Some(text.len() as u32)
        || !ends.is_sorted()
    {
        return Vec::new();
    }
    let mut start = 0;
    let mut names = ends.iter().map(|&end| {
        let word = &text[start..end as usize];
        start = end as usize;
        Name {
            text: word,
            mask: word
                .iter()
                .fold(0, |bits, &unit| bits | (1_u64 << (unit % 64))),
        }
    });
    let roster: Vec<_> = names.by_ref().take(owned).collect();
    names
        .map(|query| u8::from(roster.iter().any(|hero| hero.overlaps(&query))))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::roster_coverage;

    #[test]
    fn containment_is_symmetric_and_mask_collisions_are_not_matches() {
        assert_eq!(
            roster_coverage(
                &[1, 2, 3, 2, 0, 1, 2, 3, 65, 3, 2],
                &[3, 4, 8, 9, 11, 11],
                1
            ),
            [1, 1, 0, 0, 1]
        );
        assert_eq!(roster_coverage(&[0xd83d, 0xde00, 0xd83d], &[2, 3], 1), [1]);
        assert_eq!(roster_coverage(&[4], &[0, 1], 1), [1]);
    }

    #[test]
    fn rejects_invalid_boundaries() {
        for ends in [&[2, 1][..], &[0, 2], &[1], &[]] {
            assert!(roster_coverage(&[1], ends, 1).is_empty());
        }
        assert!(roster_coverage(&[1], &[0, 1], 0).is_empty());
    }
}
