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

The hosted and saved-queue planners load the optional Node.js bundle on the
first planning request. Start Next.js from the app root and keep the generated
`solver_core.js` and `solver_core_bg.wasm` together under
`packages/solver-core/rust/pkg/` there. The TypeScript implementation handles
planning if the bundle is absent or fails to load. Restart the server after
adding or replacing the bundle.

The production image builds both files from the committed Cargo.lock and
checks token regeneration as the runtime user. To export the same bundle
and run the parity check from the app root, use

```bash
docker buildx build -f docker/Dockerfile.prod --target solver-wasm \
  --output type=local,dest=packages/solver-core/rust/pkg .
node packages/solver-core/scripts/wasm-parity.mjs
```

For a local build without Docker, match the CLI to the locked crate version.

```bash
(
  set -euo pipefail
  cd packages/solver-core/rust
  rustup target add wasm32-unknown-unknown
  cargo build --locked --target wasm32-unknown-unknown --features wasm --release
  WB_VER="$(cargo metadata --locked --format-version 1 --features wasm | node -e '
    const fs = require("node:fs");
    const meta = JSON.parse(fs.readFileSync(0, "utf8"));
    const pkg = meta.packages.find((p) => p.name === "wasm-bindgen");
    if (!pkg) process.exit(1);
    process.stdout.write(pkg.version);
  ')"
  cargo install --locked wasm-bindgen-cli --version "${WB_VER}"
  wasm-bindgen --target nodejs --out-dir pkg \
    target/wasm32-unknown-unknown/release/solver_core.wasm
)
node packages/solver-core/scripts/wasm-parity.mjs
```

The parity script verifies the solver and both token exports using the generated
bundle. The main solver entrypoint is:

```ts
solve_raid_assignments_json(inputJson: string): string
```

which accepts a camelCase `SolverInputs` JSON string and returns a camelCase
`SolverResult` JSON string.
