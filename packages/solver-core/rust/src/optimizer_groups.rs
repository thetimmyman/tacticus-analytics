//! Group damage-ranked candidates without scanning every requested boss per row.
//! Unit slots and type IDs are one-based. Zero means no match.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn optimizer_groups(rows: &[u32], types: &[u32], cap: u32) -> Vec<u32> {
    let (rows, tail) = rows.as_chunks::<2>();
    let n = types.len();
    if !tail.is_empty() || rows.len() > 5000 || !(1..=50).contains(&n) || !(1..=250).contains(&cap)
    {
        return vec![];
    }
    let mut by_type = [0u64; 51];
    for (slot, &kind) in types.iter().enumerate() {
        if kind as usize > n {
            return vec![];
        }
        if kind != 0 {
            by_type[kind as usize] |= 1 << slot;
        }
    }
    let mut remaining = [cap; 50];
    let mut open = (1u64 << n) - 1;
    // Prefix distinguishes a valid empty result from refused input. Each
    // following index addresses the row-major (candidate, boss) matrix.
    let mut out = vec![rows.len() as u32];
    for (i, &[unit, kind]) in rows.iter().enumerate() {
        if unit as usize > n || kind as usize > n {
            return vec![];
        }
        let exact = if unit == 0 { 0 } else { 1 << (unit - 1) };
        let mut hits = (exact | by_type[kind as usize]) & open;
        while hits != 0 {
            let slot = hits.trailing_zeros() as usize;
            hits &= hits - 1;
            out.push((i * n + slot) as u32);
            remaining[slot] -= 1;
            if remaining[slot] == 0 {
                open &= !(1 << slot);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn union_in_request_order_with_independent_caps() {
        assert_eq!(
            optimizer_groups(&[2, 1, 1, 1, 2, 0, 0, 1], &[1, 0, 1], 2),
            [4, 0, 1, 2, 3, 5, 7]
        );
        assert_eq!(optimizer_groups(&[50, 0], &[0; 50], 1), [1, 49]);
        assert_eq!(optimizer_groups(&[0, 0], &[0], 1), [1]);
    }

    #[test]
    fn refuses_invalid_dimensions_and_ids() {
        assert!(optimizer_groups(&[1], &[1], 1).is_empty());
        assert!(optimizer_groups(&[2, 0], &[1], 1).is_empty());
        assert!(optimizer_groups(&[0, 2], &[1], 1).is_empty());
        assert!(optimizer_groups(&[], &[2], 1).is_empty());
        assert!(optimizer_groups(&[], &[0; 51], 1).is_empty());
        assert!(optimizer_groups(&[], &[1], 251).is_empty());
    }
}
