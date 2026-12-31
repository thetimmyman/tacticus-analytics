//! Keep at most ten distinct teams per encounter slot, in stable rank order.
#[derive(Default)]
struct Slot {
    season: usize,
    winners: Vec<usize>,
}

/// Dense first-seen slot, ascending season priority, team id, p90 and attack count.
/// Return source indices in first-seen slot order. Empty signals refusal.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn herald_top(rows: &[f64], limit: usize) -> Vec<u32> {
    let (rows, tail) = rows.as_chunks::<5>();
    if !tail.is_empty() || rows.len() > 100_000 || !(1..=10).contains(&limit) {
        return vec![];
    }
    let mut slots: Vec<Slot> = Vec::new();
    for (i, &[slot, season, team, damage, attacks]) in rows.iter().enumerate() {
        if [slot, season, team]
            .iter()
            .any(|v| v.fract() != 0. || *v < 0. || *v > u32::MAX as f64)
            || slot > slots.len() as f64
            || team >= rows.len() as f64
            || !damage.is_finite()
            || !attacks.is_finite()
        {
            return vec![];
        }
        let slot = slot as usize;
        let season = season as usize;
        if slot == slots.len() {
            slots.push(Slot {
                season,
                ..Slot::default()
            });
        }
        let group = &mut slots[slot];
        if season > group.season {
            continue;
        }
        let winners = &mut group.winners;
        if season < group.season {
            group.season = season;
            winners.clear();
        }
        // Equal scores stay behind earlier rows, including earlier copies of this team.
        let score = (damage, attacks);
        let pos = winners.partition_point(|&j| (rows[j][3], rows[j][4]) >= score);
        if pos == limit {
            continue;
        }
        if let Some(old) = winners.iter().position(|&j| rows[j][2] == team) {
            if old < pos {
                continue;
            }
            winners.remove(old);
        } else if winners.len() == limit {
            winners.pop();
        }
        winners.insert(pos, i);
    }
    slots
        .into_iter()
        .flat_map(|slot| slot.winners)
        .map(|i| i as u32)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resets_only_newer_slots_and_breaks_ties_by_winning_row_order() {
        let rows = [
            [0., 1., 0., 90., 5.],
            [1., 2., 1., -1., 3.],
            [0., 0., 0., 1., 3.],
            [0., 0., 1., 2., 4.],
            [0., 0., 0., 2., 4.],
            [0., 0., 2., 2., 4.],
            [0., 1., 2., 99., 9.],
            [0., 0., 0., 2., 5.],
        ];
        assert_eq!(herald_top(rows[..7].as_flattened(), 2), [3, 4, 1]);
        assert_eq!(herald_top(rows.as_flattened(), 2), [7, 3, 1]);
        assert_eq!(herald_top(rows.as_flattened(), 1), [7, 1]);
    }

    #[test]
    fn rejects_bad_batches() {
        assert!(herald_top(&[0.; 4], 2).is_empty());
        assert!(herald_top(&[0.; 5], 11).is_empty());
        assert!(herald_top(&[1., 0., 0., 1., 1.], 1).is_empty());
        assert!(herald_top(&[0., 0., 0., f64::NAN, 1.], 1).is_empty());
    }
}
