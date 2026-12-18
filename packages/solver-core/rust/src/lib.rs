//! Min-cost max-flow raid assignment solver core.
//!
//! Pure-Rust implementation with exact behavioral and JSON-schema parity to the
//! TypeScript `@tacticus/solver-core` package, plus optional `wasm-bindgen`
//! exports behind the `wasm` Cargo feature.

pub mod flow;

use std::collections::{BTreeMap, HashMap};

use serde::{Deserialize, Serialize};

pub use flow::{Edge, MinCostFlow, MinCostFlowResult};

/// Score matrix: `scores[player_id][boss_id]`.
///
/// A missing entry or explicit `None` (`null` in JSON) means the player is
/// ineligible for that boss (no edge). An explicit `Some(0.0)` is eligible as a
/// zero-preference last-resort edge.
pub type ScoreMatrix = BTreeMap<String, BTreeMap<String, Option<f64>>>;

/// Player input to the raid assignment solver.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverPlayer {
    pub id: String,
    pub name: String,
    pub max_tokens: i64,
}

/// Boss input to the raid assignment solver.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverBoss {
    pub id: String,
    pub name: String,
    pub level: String,
    pub is_prime: bool,
    pub required_tokens: i64,
    pub min_tokens: i64,
    pub max_tokens: i64,
    pub priority_rank: i64,
    /// Optional per-(player, boss) token cap. Without it, min-cost max-flow can
    /// route one player's entire budget onto a single boss.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_tokens_per_player: Option<i64>,
}

/// Full input payload for [`solve_raid_assignments`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverInputs {
    pub players: Vec<SolverPlayer>,
    pub bosses: Vec<SolverBoss>,
    #[serde(default)]
    pub scores: ScoreMatrix,
}

/// A single player-to-boss token assignment.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverAssignment {
    pub player_id: String,
    pub boss_id: String,
    pub tokens: i64,
    pub score: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reasoning: Option<String>,
}

/// Alias matching the TypeScript `Assignment` interface name.
pub type Assignment = SolverAssignment;

/// Per-boss coverage summary in [`SolverResult`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverCoverage {
    pub required: i64,
    pub assigned: i64,
    pub gap: i64,
    pub percentage: f64,
}

/// Output of [`solve_raid_assignments`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverResult {
    pub assignments: Vec<SolverAssignment>,
    pub total_tokens_assigned: i64,
    pub total_score: f64,
    pub coverage: BTreeMap<String, SolverCoverage>,
}

/// Output of a single [`run_flow`] pass.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowRunResult {
    pub assignments: Vec<SolverAssignment>,
    pub total_flow: i64,
    pub total_cost: f64,
    pub player_usage: Vec<i64>,
    pub boss_usage: Vec<i64>,
}

struct EdgeRef {
    player_index: usize,
    boss_index: usize,
    edge_index: usize,
}

fn lookup_score(scores: &ScoreMatrix, player_id: &str, boss_id: &str) -> Option<f64> {
    scores
        .get(player_id)
        .and_then(|boss_scores| boss_scores.get(boss_id))
        .and_then(|opt| *opt)
}

/// Run a single min-cost max-flow pass for `players` and `bosses` using the
/// provided per-player and per-boss token capacities.
pub fn run_flow(
    players: &[SolverPlayer],
    bosses: &[SolverBoss],
    scores: &ScoreMatrix,
    player_caps: &[i64],
    boss_caps: &[i64],
) -> FlowRunResult {
    let node_count = 2 + players.len() + bosses.len();
    let source = 0usize;
    let player_offset = 1usize;
    let boss_offset = player_offset + players.len();
    let sink = boss_offset + bosses.len();

    let mut flow = MinCostFlow::new(node_count);
    let mut edge_refs: Vec<EdgeRef> = Vec::new();

    for player_index in 0..players.len() {
        let cap = player_caps.get(player_index).copied().unwrap_or(0).max(0);
        if cap > 0 {
            flow.add_edge(source, player_offset + player_index, cap, 0.0);
        }
    }

    for boss_index in 0..bosses.len() {
        let cap = boss_caps.get(boss_index).copied().unwrap_or(0).max(0);
        if cap > 0 {
            flow.add_edge(boss_offset + boss_index, sink, cap, 0.0);
        }
    }

    for (player_index, player) in players.iter().enumerate() {
        let Some(player_scores) = scores.get(&player.id) else {
            continue;
        };
        let player_node = player_offset + player_index;
        for (boss_index, boss) in bosses.iter().enumerate() {
            let boss_node = boss_offset + boss_index;
            let Some(raw_score) = player_scores.get(&boss.id).and_then(|opt| *opt) else {
                continue;
            };
            let score = raw_score.max(0.0);
            let mut raw_cap = player.max_tokens.min(boss.max_tokens);
            if let Some(per_player_cap) = boss.max_tokens_per_player {
                if per_player_cap > 0 {
                    raw_cap = raw_cap.min(per_player_cap);
                }
            }
            let capacity = raw_cap.max(0);
            if capacity <= 0 {
                continue;
            }
            let edge_index = flow.add_edge(player_node, boss_node, capacity, -score);
            edge_refs.push(EdgeRef {
                player_index,
                boss_index,
                edge_index,
            });
        }
    }

    let total_demand: i64 = boss_caps.iter().map(|&c| c.max(0)).sum();
    let total_supply: i64 = player_caps.iter().map(|&c| c.max(0)).sum();
    let target_flow = total_demand.min(total_supply);

    let result = flow.min_cost_max_flow(source, sink, target_flow);
    let graph = flow.graph();

    let mut assignments: Vec<SolverAssignment> = Vec::new();
    let mut player_usage = vec![0i64; players.len()];
    let mut boss_usage = vec![0i64; bosses.len()];

    for edge_ref in edge_refs {
        let player_node = player_offset + edge_ref.player_index;
        let Some(edge) = graph
            .get(player_node)
            .and_then(|edges| edges.get(edge_ref.edge_index))
        else {
            continue;
        };
        let used = edge.original_cap - edge.cap;
        if used > 0 {
            let player = &players[edge_ref.player_index];
            let boss = &bosses[edge_ref.boss_index];
            let score = lookup_score(scores, &player.id, &boss.id)
                .map(|raw| raw.max(0.0))
                .unwrap_or(0.0);
            assignments.push(SolverAssignment {
                player_id: player.id.clone(),
                boss_id: boss.id.clone(),
                tokens: used,
                score,
                reasoning: None,
            });
            player_usage[edge_ref.player_index] += used;
            boss_usage[edge_ref.boss_index] += used;
        }
    }

    FlowRunResult {
        assignments,
        total_flow: result.flow,
        total_cost: result.cost,
        player_usage,
        boss_usage,
    }
}

/// Merge duplicate `(player_id, boss_id)` assignments by summing their tokens,
/// preserving first-seen insertion order (matching JS `Map` iteration order).
pub fn merge_assignments(assignments: &[SolverAssignment]) -> Vec<SolverAssignment> {
    let mut merged: Vec<SolverAssignment> = Vec::with_capacity(assignments.len());
    let mut index_by_key: HashMap<(&str, &str), usize> = HashMap::with_capacity(assignments.len());

    for entry in assignments {
        let key = (entry.player_id.as_str(), entry.boss_id.as_str());
        if let Some(&idx) = index_by_key.get(&key) {
            merged[idx].tokens += entry.tokens;
        } else {
            let idx = merged.len();
            index_by_key.insert(key, idx);
            merged.push(entry.clone());
        }
    }

    merged
}

/// Solve raid token assignments across boss priority tiers in ascending
/// `priority_rank` order.
pub fn solve_raid_assignments(inputs: &SolverInputs) -> SolverResult {
    if inputs.players.is_empty() || inputs.bosses.is_empty() {
        return SolverResult {
            assignments: Vec::new(),
            total_tokens_assigned: 0,
            total_score: 0.0,
            coverage: BTreeMap::new(),
        };
    }

    let mut remaining_player_caps: Vec<i64> = inputs
        .players
        .iter()
        .map(|player| player.max_tokens.max(0))
        .collect();

    let mut bosses_by_priority: BTreeMap<i64, Vec<SolverBoss>> = BTreeMap::new();
    for boss in &inputs.bosses {
        bosses_by_priority
            .entry(boss.priority_rank)
            .or_default()
            .push(boss.clone());
    }

    let mut assignments: Vec<SolverAssignment> = Vec::new();

    for tier_bosses in bosses_by_priority.values() {
        if tier_bosses.is_empty() {
            continue;
        }

        let tier_target_caps: Vec<i64> = tier_bosses
            .iter()
            .map(|boss| boss.required_tokens.max(boss.min_tokens).max(0))
            .collect();

        let tier_demand: i64 = tier_target_caps.iter().map(|&c| c.max(0)).sum();
        let tier_supply: i64 = remaining_player_caps.iter().map(|&c| c.max(0)).sum();
        if tier_demand <= 0 || tier_supply <= 0 {
            continue;
        }

        let first_run = run_flow(
            &inputs.players,
            tier_bosses,
            &inputs.scores,
            &remaining_player_caps,
            &tier_target_caps,
        );
        assignments.extend(first_run.assignments);
        for (cap, &used) in remaining_player_caps
            .iter_mut()
            .zip(first_run.player_usage.iter())
        {
            *cap = (*cap - used).max(0);
        }
    }

    let merged_assignments = merge_assignments(&assignments);

    let total_score: f64 = merged_assignments
        .iter()
        .map(|entry| entry.score * (entry.tokens as f64))
        .sum();
    let total_tokens_assigned: i64 = merged_assignments.iter().map(|entry| entry.tokens).sum();

    let mut assigned_by_boss: HashMap<&str, i64> = HashMap::new();
    for entry in &merged_assignments {
        *assigned_by_boss.entry(entry.boss_id.as_str()).or_insert(0) += entry.tokens;
    }

    let mut coverage: BTreeMap<String, SolverCoverage> = BTreeMap::new();
    for boss in &inputs.bosses {
        let assigned = assigned_by_boss.get(boss.id.as_str()).copied().unwrap_or(0);
        let required = boss.required_tokens.max(0);
        let gap = (required - assigned).max(0);
        let percentage = if required > 0 {
            (assigned as f64 / required as f64) * 100.0
        } else {
            0.0
        };
        coverage.insert(
            boss.id.clone(),
            SolverCoverage {
                required,
                assigned,
                gap,
                percentage,
            },
        );
    }

    SolverResult {
        assignments: merged_assignments,
        total_tokens_assigned,
        total_score,
        coverage,
    }
}

/// Alias matching the TypeScript `solveAssignments` function name.
pub fn solve_assignments(inputs: &SolverInputs) -> SolverResult {
    solve_raid_assignments(inputs)
}

/// JSON string entrypoint usable from FFI, CLI, or WASM boundaries.
pub fn solve_raid_assignments_json_str(input_json: &str) -> Result<String, serde_json::Error> {
    let inputs: SolverInputs = serde_json::from_str(input_json)?;
    let result = solve_raid_assignments(&inputs);
    serde_json::to_string(&result)
}

#[cfg(feature = "wasm")]
pub mod wasm {
    use wasm_bindgen::prelude::*;

    /// Solve raid assignments from a camelCase JSON [`crate::SolverInputs`] string,
    /// returning a camelCase JSON [`crate::SolverResult`] string.
    #[wasm_bindgen]
    pub fn solve_raid_assignments_json(input_json: &str) -> Result<String, JsValue> {
        crate::solve_raid_assignments_json_str(input_json)
            .map_err(|err| JsValue::from_str(&err.to_string()))
    }
}
