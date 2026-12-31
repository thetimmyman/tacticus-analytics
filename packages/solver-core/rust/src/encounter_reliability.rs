/// One word per battle: group (16 bits), encounter (15), positive damage (1).
/// Return [positive encounters, distinct encounters] per group in input order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn encounter_reliability(rows: &[u32], groups: usize) -> Vec<u32> {
    if rows.len() > 20_000 || groups == 0 || groups > rows.len() {
        return vec![];
    }
    // Link each group's rows, then reuse one encounter table across groups.
    // Both memory and work stay linear even when every row is a new pair.
    let mut heads = vec![None; groups];
    let mut next = Vec::with_capacity(rows.len());
    for (i, &word) in rows.iter().enumerate() {
        let group = (word >> 16) as usize;
        if group >= groups || ((word >> 1) & 0x7fff) as usize >= rows.len() {
            return vec![];
        }
        next.push(heads[group].replace(i));
    }
    let mut seen = vec![0; rows.len()];
    let mut positive = vec![0; rows.len()];
    let mut counts = Vec::with_capacity(groups * 2);
    for (group, mut cursor) in heads.into_iter().enumerate() {
        if cursor.is_none() {
            return vec![];
        }
        let stamp = group + 1;
        let (mut hits, mut total) = (0, 0);
        while let Some(i) = cursor {
            let encounter = ((rows[i] >> 1) & 0x7fff) as usize;
            if seen[encounter] != stamp {
                seen[encounter] = stamp;
                total += 1;
            }
            if rows[i] & 1 != 0 && positive[encounter] != stamp {
                positive[encounter] = stamp;
                hits += 1;
            }
            cursor = next[i];
        }
        counts.extend([hits, total]);
    }
    counts
}

#[cfg(test)]
mod tests {
    use super::encounter_reliability;

    #[test]
    fn interleaved_groups_count_each_encounter_once() {
        assert_eq!(
            encounter_reliability(&[1, 65536, 0, 2, 1, 65539], 2),
            [1, 2, 1, 2]
        );
    }

    #[test]
    fn rejects_missing_groups_and_out_of_range_ordinals() {
        assert!(encounter_reliability(&[0, 0], 2).is_empty());
        assert!(encounter_reliability(&[65536], 1).is_empty());
        assert!(encounter_reliability(&[2], 1).is_empty());
        assert!(encounter_reliability(&[0; 20_001], 1).is_empty());
    }
}
