# `solver-core` (Rust / WASM)

Pure-Rust implementation of the `@tacticus/solver-core` min-cost max-flow raid
assignment solver with exact behavioral, tie-breaking, and camelCase JSON-schema
parity to `packages/solver-core/src/solver.ts`.

## Layout

- `src/flow.rs` — `MinCostFlow` residual network with Bellman-Ford shortest augmenting paths (`1e-9` epsilon, deterministic `(node, edge)` tie-breaking).
- `src/lib.rs` — `run_flow`, `merge_assignments`, `solve_raid_assignments` (and `solve_assignments` alias), serde JSON types, and optional `wasm-bindgen` bindings under `--features wasm`.
- `tests/solver_tests.rs` — unit and integration test suite covering all TypeScript solver edge cases.
- `examples/parity_cli.rs` — stdin/stdout JSON CLI (`--batch`, `--bench <N>`) for cross-language parity checks and benchmarking.

## Native Build & Test

```bash
cargo test
cargo clippy --all-targets -- -D warnings
```

## WASM Build

To build the WebAssembly package (requires the `wasm32-unknown-unknown` target
and `wasm-pack`):

```bash
rustup target add wasm32-unknown-unknown
wasm-pack build --target bundler -- --features wasm
```

For Node.js or Deno / edge runtimes, substitute `--target nodejs` or
`--target web`. The exported entrypoint is:

```ts
solve_raid_assignments_json(inputJson: string): string
```

which accepts a camelCase `SolverInputs` JSON string and returns a camelCase
`SolverResult` JSON string.
