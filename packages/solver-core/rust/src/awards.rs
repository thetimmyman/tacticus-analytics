//! Champion statistics and stage medals use different sweep rules.

/// Rows are player index, damage, and positive maximum HP for finishing hits
/// (zero otherwise). Output is damage, counted hits, sweeps, one-shots, crashes.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn award_totals(rows: &[f64], players: usize) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<3>();
    if !tail.is_empty() || hits.len() > 1_000_000 || !(1..=hits.len()).contains(&players) {
        return Vec::new();
    }
    let mut totals = vec![0.0; players * 5];
    for &[player, damage, finish_hp] in hits {
        if player.fract() != 0.0
            || !(0.0..players as f64).contains(&player)
            || !damage.is_finite()
            || !finish_hp.is_finite()
            || finish_hp < 0.0
        {
            return Vec::new();
        }
        let i = player as usize * 5;
        if damage <= 0.0 {
            totals[i + 4] += 1.0;
        } else if damage < finish_hp {
            totals[i + 2] += 1.0;
        } else {
            totals[i] += damage;
            totals[i + 1] += 1.0;
            if finish_hp > 0.0 {
                totals[i + 3] += 1.0;
            }
        }
    }
    totals
}

type Time = (i64, usize);

#[derive(Default, Clone)]
struct Player {
    first: Time,
    damage: f64,
    tokens: usize,
    adjusted: f64,
    meaningful: usize,
}

impl Player {
    fn average(&self) -> f64 {
        self.adjusted / self.meaningful.max(1) as f64
    }
}

struct Encounter {
    players: Vec<Player>,
    sweeps: Vec<(usize, f64)>,
    damage: f64,
    hits: usize,
}

impl Encounter {
    fn new(players: usize) -> Self {
        Self {
            players: vec![Player::default(); players],
            sweeps: Vec::new(),
            damage: 0.,
            hits: 0,
        }
    }

    fn record(&mut self, id: usize, time: Time, damage: f64, finish_hp: f64) {
        let player = &mut self.players[id];
        if player.tokens == 0 || time < player.first {
            player.first = time;
        }
        player.damage += damage;
        player.tokens += 1;
        if damage < finish_hp {
            self.sweeps.push((id, damage));
        } else {
            self.damage += damage;
            self.hits += 1;
            player.adjusted += damage;
            player.meaningful += 1;
        }
    }

    fn medals(&mut self, eligible: &[u8], places: &mut [[f64; 2]]) {
        // Freeze both averages before adding any sweeps. Excluded players
        // affect the reference but cannot win a place.
        if self.hits > 0 && !self.sweeps.is_empty() {
            let reference = self.damage / self.hits as f64;
            let gates: Vec<_> = self
                .players
                .iter()
                .map(|p| reference.max(p.average()))
                .collect();
            for &(id, damage) in &self.sweeps {
                if damage >= gates[id] {
                    self.players[id].adjusted += damage;
                    self.players[id].meaningful += 1;
                }
            }
        }
        let mut ranked: Vec<_> = self
            .players
            .iter()
            .enumerate()
            .filter(|(id, p)| eligible[*id] == 1 && p.meaningful >= 2)
            .collect();
        ranked.sort_unstable_by(|(_, a), (_, b)| {
            b.average()
                .total_cmp(&a.average())
                .then_with(|| b.meaningful.cmp(&a.meaningful))
                .then_with(|| a.first.cmp(&b.first))
        });
        for (award, (id, player)) in places.iter_mut().zip(ranked) {
            *award = [(id + 1) as f64, player.average()];
        }
    }
}

/// The same hits as award_totals, with [level (0..9 or -1), loop, main,
/// side, timestamp] per hit. Each of ten levels appends a one-based source
/// row for its name (-1 excluded, 0 absent) and seven [player + 1, value]
/// pairs: medals, total, both side winners and biggest hit.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn award_standings(rows: &[f64], stages: &[f64], eligible: &[u8]) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<3>();
    let (context, rest) = stages.as_chunks::<5>();
    let players = eligible.len();
    if !tail.is_empty()
        || !rest.is_empty()
        || hits.len() != context.len()
        || hits.len() > 10_000
        || players > 1024
        || eligible.iter().any(|&v| v > 1)
    {
        return vec![];
    }
    let mut out = award_totals(rows, players);
    if out.is_empty() {
        return out;
    }
    let mut groups: [[Encounter; 3]; 10] =
        std::array::from_fn(|_| std::array::from_fn(|_| Encounter::new(players)));
    let mut names = [0; 10];
    let mut biggest = [(0., (0, 0), 0); 10];
    let mut restart = 10;
    let mut total = 0.;
    for (index, (&[id, damage, hp], &[level, lap, main, side, ms])) in
        hits.iter().zip(context).enumerate()
    {
        total += damage.max(0.);
        if damage.fract() != 0.
            || total > crate::MAX_SAFE_INT_F64
            || level.fract() != 0.
            || !(-1.0..=9.0).contains(&level)
            || !matches!(lap, 0. | 1.)
            || !matches!(main, 0. | 1.)
            || !matches!(side, 0. | 1. | 2.)
            || ms.fract() != 0.
            || ms.abs() > crate::MAX_SAFE_INT_F64
        {
            return vec![];
        }
        if damage <= 0. || level < 0. {
            continue;
        }
        let (stage, id, time) = (level as usize, id as usize, (ms as i64, index));
        if lap == 1. {
            restart = restart.min(stage);
        }
        // The source can assign the same hit to a main and a side.
        if main == 1. {
            if names[stage] == 0 {
                names[stage] = index + 1;
            }
            groups[stage][0].record(id, time, damage, hp);
            let (peak, when, _) = biggest[stage];
            if eligible[id] == 1 && (damage > peak || (damage == peak && time < when)) {
                biggest[stage] = (damage, time, id + 1);
            }
        }
        if side != 0. {
            groups[stage][side as usize].record(id, time, damage, hp);
        }
    }
    for (stage, [main, left, right]) in groups.iter_mut().enumerate() {
        if restart < 10 && stage < restart {
            out.push(-1.);
            out.extend([0.; 14]);
            continue;
        }
        out.push(names[stage] as f64);
        let mut awards = [[0.; 2]; 7];
        main.medals(eligible, &mut awards[..3]);
        // With no qualifiers even the biggest hit and side awards are blank.
        if awards[0][0] != 0. {
            let best = main
                .players
                .iter()
                .enumerate()
                .filter(|(id, p)| eligible[*id] == 1 && p.tokens > 0)
                .max_by(|(_, a), (_, b)| {
                    a.damage
                        .total_cmp(&b.damage)
                        .then_with(|| a.tokens.cmp(&b.tokens))
                        .then_with(|| b.first.cmp(&a.first))
                });
            // An unqualified leader leaves this award empty.
            if let Some((id, p)) = best.filter(|(_, p)| p.meaningful >= 2) {
                awards[3] = [(id + 1) as f64, p.damage];
            }
            left.medals(eligible, &mut awards[4..5]);
            right.medals(eligible, &mut awards[5..6]);
            let (damage, _, winner) = biggest[stage];
            awards[6] = [winner as f64, damage];
        }
        out.extend_from_slice(awards.as_flattened());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::{award_standings, award_totals};

    #[test]
    fn medals_include_qualifying_sweeps_and_rank_by_first_token() {
        let hits = [
            [0., 80., 0.],
            [1., 90., 0.],
            [1., 90., 0.],
            [2., 100., 0.],
            [0., 100., 120.],
            [3., 200., 240.],
            [0., 0., 0.],
        ];
        let stages = [
            [1., 0., 1., 1., 40.],
            [1., 0., 1., 0., 4.],
            [1., 0., 1., 0., 8.],
            [1., 1., 1., 0., 5.],
            [1., 0., 1., 1., 3.],
            [1., 0., 1., 0., 1.],
            [0., 1., 1., 0., 0.],
        ];
        let out = award_standings(hits.as_flattened(), stages.as_flattened(), &[1, 1, 0, 1]);
        assert_eq!(out.len(), 170);
        assert_eq!(&out[..5], &[80., 1., 1., 0., 1.]);
        assert_eq!(out[20], -1.);
        // The top total is a single sweep, so only the biggest hit goes to that player.
        assert_eq!(
            &out[35..50],
            &[1., 1., 90., 2., 90., 0., 0., 0., 0., 1., 90., 0., 0., 4., 200.]
        );
        assert_eq!(out[50..], [0.; 120]);
    }

    #[test]
    fn excluded_players_raise_the_gate_and_empty_medals_suppress_side_wins() {
        let hits = [0., 10., 0., 0., 20., 40., 1., 50., 0.];
        let stages = [0., 1., 1., 2., 2., 0., 0., 1., 2., 1., 0., 0., 1., 0., 3.];
        let out = award_standings(&hits, &stages, &[1, 0]);
        assert_eq!(out[10], 1.);
        assert_eq!(out[11..], [0.; 149]);
        assert!(award_standings(&hits, &stages[1..], &[1, 0]).is_empty());
        assert!(award_standings(&hits, &stages, &[1]).is_empty());
        assert!(award_standings(&hits, &stages, &[2, 0]).is_empty());
        assert!(award_standings(&hits, &[0.; 10], &[1, 0]).is_empty());
        assert!(award_standings(&hits, &[f64::NAN; 15], &[1, 0]).is_empty());
    }

    #[test]
    fn crashes_precede_sweeps_and_full_kills_count() {
        let rows = [0., 0., 8., 1., 7., 8., 1., 8., 8., 0., 4., 0.];
        assert_eq!(
            award_totals(&rows, 2),
            [4., 1., 0., 0., 1., 8., 1., 1., 1., 0.]
        );
        assert!(award_totals(&rows[..11], 2).is_empty());
        assert!(award_totals(&rows, 1).is_empty());
        assert!(award_totals(&[0., f64::NAN, 0.], 1).is_empty());
        assert!(award_totals(&[], 0).is_empty());
    }
}
