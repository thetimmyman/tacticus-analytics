//! CLI helper for cross-language parity testing and release-mode benchmarking.
//!
//! Modes:
//! - Default: reads a single `SolverInputs` JSON object from stdin, prints `SolverResult` JSON.
//! - `--batch`: reads a JSON array of `SolverInputs` from stdin, prints a JSON array of `SolverResult`.
//! - `--bench <N>`: reads a single `SolverInputs` JSON object from stdin, runs `solve_raid_assignments`
//!   `N` times (after a warmup run), and prints JSON timing stats (`iterations`, `totalMs`, `avgMs`,
//!   `totalTokensAssigned`, `totalScore`).

use std::env;
use std::io::{self, Read};
use std::time::Instant;

use solver_core::{solve_raid_assignments, SolverInputs, SolverResult};

fn main() {
    let args: Vec<String> = env::args().collect();

    let mut input = String::new();
    io::stdin()
        .read_to_string(&mut input)
        .expect("failed to read stdin");

    if args.get(1).map(String::as_str) == Some("--batch") {
        let cases: Vec<SolverInputs> =
            serde_json::from_str(&input).expect("failed to parse batch SolverInputs JSON");
        let results: Vec<SolverResult> = cases.iter().map(solve_raid_assignments).collect();
        println!(
            "{}",
            serde_json::to_string(&results).expect("failed to serialize batch results")
        );
        return;
    }

    if args.get(1).map(String::as_str) == Some("--bench") {
        let iterations: usize = args
            .get(2)
            .and_then(|s| s.parse().ok())
            .unwrap_or(100);
        let parsed: SolverInputs =
            serde_json::from_str(&input).expect("failed to parse SolverInputs JSON");

        // Warmup
        let mut last = solve_raid_assignments(&parsed);

        let start = Instant::now();
        for _ in 0..iterations {
            last = std::hint::black_box(solve_raid_assignments(std::hint::black_box(&parsed)));
        }
        let elapsed_ms = start.elapsed().as_secs_f64() * 1000.0;
        let avg_ms = elapsed_ms / (iterations as f64);

        println!(
            "{{\"iterations\":{},\"totalMs\":{:.4},\"avgMs\":{:.6},\"totalTokensAssigned\":{},\"totalScore\":{}}}",
            iterations, elapsed_ms, avg_ms, last.total_tokens_assigned, last.total_score
        );
        return;
    }

    let parsed: SolverInputs =
        serde_json::from_str(&input).expect("failed to parse SolverInputs JSON");
    let result = solve_raid_assignments(&parsed);
    println!(
        "{}",
        serde_json::to_string(&result).expect("failed to serialize SolverResult")
    );
}
