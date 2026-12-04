# Controlled release-candidate performance run

This procedure produces review evidence for ADR-18/Y13-11. It does not authorize a release. Use a quiet, reserved desktop host and two separate clean checkouts: one at the pinned reference and one at the exact candidate SHA. Do not run another build, test suite, browser session, or benchmark on the host during collection. Keep the terminal logs and all raw files, including runs later judged infrastructure-invalid.

## Revisions and evidence boundary

The proposed reference is `75fd56b0589f454e9fb10d1a227c0815fed37fb3`. Treat it as the pinned reference only for this procedure; do not move it to a newer commit during ordinary comparisons. Set `CANDIDATE_SHA` to the exact release-candidate commit. Both commits must be available locally and the benchmark-relevant tracked source, fixture, lockfile, and configuration must match the intended revisions. A dirty development tree is not a candidate.

The reference hosted evidence is [run 46835534294](https://github.com/MARKjotep/yvee/actions/runs/46835534294): commit `75fd56b0589f454e9fb10d1a227c0815fed37fb3`, job **Install, checks, and browsers**, verdict **success**. The browser step reported 433 passes and 20 explicit skips; the production smoke/startup step reported 10 passes and 2 explicit skips. This evidence applies only to that SHA. For a later candidate, inspect its Actions run and record the exact candidate SHA, run/job, verdict, browser pass/skip counts, production pass/skip counts, and the names/reasons for every skip. A successful run on another SHA does not cover it. Earlier reconciliation is recorded in T568 and T563.

T571's 14-fixture inputs were uncommitted during the earlier hosted run. Do not present that run as covering them. For a controlled candidate comparison, first commit the harness inputs: `benchmarks/framework-comparison/build.ts`, `benchmarks/framework-comparison/src/`, `benchmarks/framework-comparison/measure.ts`, and their pinned framework dependencies in `package.json`/`bun.lock`. The candidate's `benchmarks/framework-comparison/build/` bundles and manifest and `raw-*.json` are generated outputs; build them from the committed source and preserve them as evidence. Do not mistake current-worktree output files or measurements for committed release evidence. Fingerprint tracked inputs and the lockfile separately from generated bundles, manifests, logs, and raw measurements.

## Prepare two clean checkouts

Run from a parent directory with enough free disk space. Set `SOURCE_REPO` to the local repository containing both commits. Replace the quoted candidate placeholder with the full 40-character SHA. The evidence directory must be outside both checkouts.

```sh
REF_SHA=75fd56b0589f454e9fb10d1a227c0815fed37fb3
CANDIDATE_SHA='<full-candidate-sha>'
SOURCE_REPO=/absolute/path/to/yvee
ROOT=$PWD
REF=$ROOT/yvee-reference
CANDIDATE=$ROOT/yvee-candidate
EVIDENCE=$ROOT/yvee-evidence-$CANDIDATE_SHA
mkdir -p "$EVIDENCE"
git clone "$SOURCE_REPO" "$REF"
git clone "$SOURCE_REPO" "$CANDIDATE"
git -C "$REF" checkout --detach "$REF_SHA"
git -C "$CANDIDATE" checkout --detach "$CANDIDATE_SHA"
git -C "$REF" status --short
git -C "$CANDIDATE" status --short
```

Both status commands must be empty before installing or measuring. If either requested SHA is not present in the local clone source, use a clone/fetch that contains that commit, then verify `git rev-parse HEAD`; do not substitute a branch tip. Install dependencies in each checkout with the exact committed lockfile:

```sh
(cd "$REF" && bun install --frozen-lockfile)
(cd "$CANDIDATE" && bun install --frozen-lockfile)
```

Use the same Bun version and Playwright browser builds for both. Do not update dependencies or install browser binaries between revisions. Record the host and toolchain before each pass (and whenever the host state changes):

```sh
date -u +%Y-%m-%dT%H:%M:%SZ
sw_vers
uname -a
sysctl -n machdep.cpu.brand_string
sysctl hw.logicalcpu hw.memsize
pmset -g batt
memory_pressure
vm_stat
bun --version
bunx playwright --version
git -C "$REF" rev-parse HEAD
git -C "$CANDIDATE" rev-parse HEAD
shasum -a 256 "$REF/bun.lock" "$CANDIDATE/bun.lock"
```

Record host identifier/model, OS version/build, CPU model/logical cores, RAM, power adapter/battery and power mode, other workload/load, available memory at the start of every pass, Bun, Playwright, browser versions, and start/end times. On macOS, the commands above capture OS, CPU, RAM, battery/power, and a memory snapshot; record the machine's selected power mode and any load not exposed by those commands in the run notes. The keyed/reactive Playwright logs identify engine and browser version. The comparison runner records engine, browser version, Bun, OS, CPU, total/free memory at start and build manifest. `bun.lock` is the lockfile used by this repository.

Fingerprint the tracked harness and fixture inputs in each checkout and save the output under `$EVIDENCE` before measurement. This lists tracked Git object IDs for the selected source/config paths and a content digest for the lockfile:

```sh
for tree in "$REF" "$CANDIDATE"; do
  name=$(basename "$tree")
  git -C "$tree" ls-tree -r HEAD -- package.json bun.lock playwright.config.ts scripts/measure-production-app-graph.ts scripts/measure-ssr.ts browser/keyed-benchmarks.spec.ts browser/reactive-benchmarks.spec.ts benchmarks/framework-comparison > "$EVIDENCE/$name-tracked-inputs.txt"
  shasum -a 256 "$tree/bun.lock" > "$EVIDENCE/$name-lockfile.sha256"
done
```

Keep generated evidence separate from these input fingerprints. Do not remove or overwrite raw results. A run affected by low free memory, thermal/power changes, competing load, browser crash, or other infrastructure trouble is retained and labeled **infrastructure-invalid** with the reason; repeat the whole affected pass after the host is quiet. Do not selectively drop timing samples. Correctness failures remain failures, not infrastructure exclusions.

## Run order and diagnostics

For every pass below, capture the complete command output to a uniquely named file in `$EVIDENCE`. `measure-production-app-graph.ts` and `measure-ssr.ts` print JSON to stdout and do not write result files. Playwright prints its test summary and benchmark JSON to stdout. Redirect both stdout and stderr. The focused browser command runs the two specs across Chromium, Firefox, and WebKit, one worker at a time. The existing config starts its fixture and Bun demo servers. Use `YVEE_PERFORMANCE_SMOKE=0` for the full 1k and 10k workloads. Hosted CI uses `YVEE_PERFORMANCE_SMOKE=1` to exercise all keyed operations at 1k on its shared runner.

Run the **same diagnostic set** at each named step:

```sh
# From the checkout selected for this pass. Set PASS to a unique label first.
mkdir -p "$EVIDENCE/$PASS"
date -u +%Y-%m-%dT%H:%M:%SZ > "$EVIDENCE/$PASS/start.txt"
memory_pressure >> "$EVIDENCE/$PASS/start.txt" 2>&1
bun --version > "$EVIDENCE/$PASS/toolchain.txt"
bunx playwright --version >> "$EVIDENCE/$PASS/toolchain.txt"
git rev-parse HEAD > "$EVIDENCE/$PASS/sha.txt"
bun run scripts/measure-production-app-graph.ts > "$EVIDENCE/$PASS/graph-1.json"
bun run scripts/measure-production-app-graph.ts > "$EVIDENCE/$PASS/graph-2.json"
bun run scripts/measure-ssr.ts > "$EVIDENCE/$PASS/ssr.json"
YVEE_PERFORMANCE_SMOKE=0 bun run test:browser -- --workers=1 browser/keyed-benchmarks.spec.ts browser/reactive-benchmarks.spec.ts > "$EVIDENCE/$PASS/keyed-reactive-playwright.log" 2>&1
date -u +%Y-%m-%dT%H:%M:%SZ > "$EVIDENCE/$PASS/end.txt"
```

Execute passes in this order, finishing each pass before starting another:

1. `reference-reference-1`: `$REF`
2. `reference-reference-2`: `$REF` — compare the two reference graph builds and diagnostic timings for obvious drift before proceeding.
3. `pair-1-reference`: `$REF`
4. `pair-1-candidate`: `$CANDIDATE`
5. `pair-2-candidate`: `$CANDIDATE`
6. `pair-2-reference`: `$REF`

For each step, set `PASS` to the exact listed label and run the block from that checkout, for example:

```sh
PASS=pair-1-reference
cd "$REF"
# Run the diagnostic block above.
```

The order gives a reference/reference drift check followed by reference/candidate and candidate/reference pairs. Compare the keyed and reactive medians and within-run IQR by workload and browser. Retain every raw sample. Apply ADR-18's advisory investigation rule only: if candidate timing exceeds `max(25% of reference median, 2 × the larger within-run IQR)` for the same workload in both pairs, investigate and attach the result to candidate review. Zero or timer-limited medians are inconclusive. Timing alone does not fail CI or the release size budget.

Run T579's candidate size checker from the exact clean candidate checkout and preserve its complete output. The log's reference SHA, repeated reference/candidate byte counts, gzip delta, maximum allowed bytes, and final pass line are the evidence for the size verdict; an error or missing final pass line is not a pass.

```sh
cd "$CANDIDATE"
bun run scripts/check-performance-budget.ts > "$EVIDENCE/performance-budget.log" 2>&1
```

## Candidate 14-fixture production comparison

This run is candidate-only and uses the committed framework-comparison source/build inputs. From `$CANDIDATE`, build once, preserve the emitted manifest, then run all three engines serially. `build.ts` writes bundles and `build/manifest.json` under `benchmarks/framework-comparison/build/`. `measure.ts` writes each raw JSON beside itself as `raw-<engine>-<timestamp>.json` and prints the generated filename; it has no output-directory option. Move each newly named raw file into the external evidence directory immediately after its engine run. Do not redirect the JSON filename into the source tree or overwrite older runs.

```sh
cd "$CANDIDATE"
mkdir -p "$EVIDENCE/candidate-framework-comparison"
date -u +%Y-%m-%dT%H:%M:%SZ > "$EVIDENCE/candidate-framework-comparison/start.txt"
bun run benchmarks/framework-comparison/build.ts > "$EVIDENCE/candidate-framework-comparison/build.log" 2>&1
cp benchmarks/framework-comparison/build/manifest.json "$EVIDENCE/candidate-framework-comparison/build-manifest.json"
for engine in chromium firefox webkit; do
  log="$EVIDENCE/candidate-framework-comparison/$engine.log"
  if ! FRAMEWORK_COMPARISON_BROWSER="$engine" FRAMEWORK_COMPARISON_PORT=39871 bun run benchmarks/framework-comparison/measure.ts > "$log" 2>&1; then
    echo "Engine run failed; preserve $log, mark it invalid or failed, and stop for review." >&2
    exit 1
  fi
  raw=$(sed -nE 's/.*"file": "(raw-'"$engine"'-[^"]+\.json)".*/\1/p' "$log" | tail -n 1)
  test -n "$raw" || { echo "Could not find raw output filename in $log" >&2; exit 1; }
  mv "benchmarks/framework-comparison/$raw" "$EVIDENCE/candidate-framework-comparison/$raw"
done
date -u +%Y-%m-%dT%H:%M:%SZ > "$EVIDENCE/candidate-framework-comparison/end.txt"
```

The runner's valid environment names are `FRAMEWORK_COMPARISON_BROWSER` (`chromium`, `firefox`, `webkit`; default `chromium`) and `FRAMEWORK_COMPARISON_PORT` (default `39871`). It starts a local HTTP server and launches the chosen browser headlessly. Run one engine at a time. If the port is occupied or loopback is unavailable, preserve the failed log, choose a recorded free port by changing `FRAMEWORK_COMPARISON_PORT`, and repeat the affected engine. Never run another benchmark concurrently.

Require 14 fixtures and seven workloads per fixture in each raw engine result, correctness assertions passing, expected browser/build versions, and the build manifest's framework versions and bundle byte counts. The report explicitly distinguishes actual keyed, actual native-unkeyed, and synthetic positional fixtures. Preserve the output and any failure rather than selecting only favorable results.

## Close and checksum the evidence

The evidence package should include the input fingerprints, host/toolchain notes, six diagnostic pass directories, three comparison logs, three comparison raw JSON files, and candidate build manifest. Add a concise index recording both SHAs, whether either worktree became dirty from generated build files, command exits, browser versions, all skips, any infrastructure-invalid pass and repeat, and the timing interpretation. Hash all evidence files after the index is complete:

```sh
find "$EVIDENCE" -type f ! -name SHA256SUMS -exec shasum -a 256 {} + > "$EVIDENCE/SHA256SUMS"
```

Before accepting Y13-11, verify that the later candidate's hosted workflow run succeeded on the exact candidate SHA, inspect the **Install, checks, and browsers** job and both browser/production steps, record every pass and explicit skip, and link the run. Then attach this controlled evidence package to that same candidate review. Hosted smoke proves only its recorded correctness/smoke scope; it does not replace the controlled measurements. A successful older run and a clean local benchmark do not combine into evidence for a new SHA unless both identify that exact candidate.

## Existing commands and limits

The procedure uses the current repository commands and paths: `bun install --frozen-lockfile`, `bun run scripts/check-performance-budget.ts`, `bun run scripts/measure-production-app-graph.ts`, `bun run scripts/measure-ssr.ts`, `bun run test:browser -- --workers=1 ...`, and the build/measure scripts documented in [framework-comparison](framework-comparison/README.md). The budget checker prints its SHA/byte/verdict evidence to stdout; the production graph and SSR scripts print JSON to stdout; the comparison runner writes raw output in its script directory; the keyed/reactive specs emit measurements to the Playwright log. This procedure does not run benchmarks or builds in the developer's shared workspace.

The reference is provisional and owner/host availability is still required. A later candidate must be committed and have hosted CI on that exact SHA before the controlled run can close Y13-11. CI runs on hosted Linux; this procedure targets a reserved desktop and does not make desktop timing a CI threshold. It documents evidence collection but does not change the Y13-09 size checker/workflow, accept a performance budget, or release the package.
