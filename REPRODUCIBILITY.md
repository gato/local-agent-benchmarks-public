# Reproducibility

Three different levels of reproducibility should not be conflated.

## 1. Public recalculation (available now)

```sh
python3 scripts/verify_public_release.py
```

The script reads the public data projections, verifies the nine original source fingerprints in `provenance/experiment-manifest.json`, reconstructs outcomes and time ratios, and checks selected derived forensic quantities. `provenance/public-verification.json` records its initial result. This is a consistency check, not an independent measurement of the withheld artifacts.

The six quantitative publication figures and their generation script are in `reports/marathon-v023/figures/`. They use the audited values directly; the historical generator has fixed values rather than a live data pipeline. The optional generator uses NumPy and Matplotlib. The pre-rendered figures require no dependencies.

## 2. Author-side historical reconstruction (inputs withheld)

The scripts in `scripts/analysis/` include the original analyzers and the author-side primary audit. They require the original archive(s) and, for some analyses, locked joined human-review JSON and CSV. These contain private traces, generated implementations and review metadata and are intentionally not distributed. The filenames and SHA-256 values are in `provenance/private-input-fingerprints.json`.

For readers who already have authorized access to the original evidence, for example:

```sh
python3 scripts/analysis/audit_primary_results.py \
  /path/to/marathon-v023-deep-forensics.zip \
  /path/to/joined-review.json \
  --output /tmp/primary-results-audit.json
```

Historical report commands should write to a separate private analysis directory. Do not compare a freshly regenerated full private report with a projected public JSON as if they were identical formats. The public data directory cannot be supplied as the private report input directory to `audit_consolidated_research.py`.

The previous author-side publication audit reproduced nine forensic outputs plus the human evaluation analysis and 184 consolidated consistency checks. It did not repeat inference, rerate games, or independently re-label every manually classified example. `reports/marathon-v023/PUBLICATION-AUDIT.md` describes the evidence levels and limits.

## 3. Historical source and fresh-run adaptation

Historical configuration:

- Frozen private Git revision: `4aa67587215c5d31f8136211a09a1a2d1030e3e3`.
- Pi 1.6.0; Node v26.8.1; local Unsloth Desktop; Qwen3.6-35B-A3B-GGUF, UD-Q4_K_XL, 65,536 tokens, thinking off.
- Four policies; ten interleaved attempts each, global 90-minute agent budget; D reserves repair time and caps repairs at two.
- `browser-game-semantic` v0.2.3; see frozen task and source for exact behavioral requirements. The manifest contains the canonical prompt-text hash and separately the raw prompt file hash; they are not interchangeable.

The original archive contributed A/B/C/D runners, the independent evaluation wrapper, managed diagnostic helper, diagnostic outcome validator, semantic verifier and original prompt. Eight additional files were recovered from the same frozen Git revision: the original launcher, package manifest and lockfile, task YAML, and four offline regression tests. The recovered launcher independently matches the historical `launcherSha256` in the experiment manifest. The additional files are pinned in `provenance/export-manifest.json` and `SHA256SUMS`.

The manifest and lockfile are unmodified historical files. Their root ISC license field and original repository links are historical package metadata, not a new grant of rights or the address of the public companion repository. Their npm scripts refer to earlier benchmark functionality not included in this curated release; use the explicit commands below rather than `npm test`. The historical task YAML also describes earlier generic-runner behavior and references an earlier prompt path; the marathon uses the actual frozen prompt in `verifier-v02/tasks/doom/greenfield/marathon-prompt-v02.txt`.

### Offline checks (no model, browser or dependencies required)

```sh
node test/diagnostic-outcome.test.mjs
node test/evaluate-marathon-run.test.mjs
node test/run-managed-diagnostic.test.mjs
node test/run-marathon.test.mjs
node scripts/run-marathon.mjs --self-test
node scripts/run-baseline-d.mjs --self-test
node verifier-v02/verifier/browser-game/verify-v02.mjs --self-test
```

All seven commands passed during source review using Node v22.16.0 on Linux. That is an offline source check, not a reproduction of the original macOS/Node v26.8.1 inference environment.

### What a fresh run requires

This is not a turnkey replay of the private experiment. Two historical game fixtures are deliberately withheld: the reference game and the generated runtime-crash fixture. The latter is required only by D's separate `--repair-self-test` integration probe. The two browser regression scripts requiring unpublished fixtures are also withheld.

The normal A/B/C/D sandbox preflight uses the reference file only as a readable target whose access must be denied inside `sandbox-exec`; it does not execute or provide its contents to the model. In a separate disposable clone, a fresh-run adaptation can use a locally created harmless text sentinel at the expected path. The historical launcher also checks ancestry against an original private commit, which cannot be present in the clean public history. To adapt it, change only that ancestry anchor to the public release commit in a separate clone and commit the adaptation. Keep the original public release untouched. Never weaken the sandbox checks or pretend the replacement sentinel is the historical game.

On an isolated macOS host with the required versions of Node and Pi and the specified local model loaded, a prospective adaptation procedure is:

```sh
# In a fresh clone of the public release, not the publishing checkout:
base=$(git rev-parse HEAD)
python3 - "$base" <<'PYTHON'
from pathlib import Path
import sys
p = Path('scripts/run-marathon.mjs')
s = p.read_text()
old = "export const FROZEN_SHA = '6736866ad9ac76f0225315c85b3ea3786f9c4fdc';"
assert s.count(old) == 1
p.write_text(s.replace(old, "export const FROZEN_SHA = '" + sys.argv[1] + "';"))
f = Path('tasks/doom/alpha-repair/fixtures/working-reference/doom.html')
assert not f.exists()
f.parent.mkdir(parents=True, exist_ok=True)
f.write_text('Public sandbox read-denial sentinel; not a historical game.\n')
PYTHON
git add scripts/run-marathon.mjs tasks/doom/alpha-repair/fixtures/working-reference/doom.html
git commit -m "Adapt public clone for fresh-run sandbox preflight"
npm ci
npx playwright install chromium
node scripts/run-marathon.mjs --self-test
node scripts/run-baseline-a.mjs --prepare-only
```

Only after preflight succeeds, initialize a new evidence root outside the clone with `node scripts/run-marathon.mjs --init --root PATH`, then use `--start --root PATH --max-new-runs 1` for the first new scored slot. Use the same new root for `--resume`. Never overwrite original evidence. Record the adapted commit, sentinel and launcher hashes, environment and any divergences. The commands above were reviewed against the historical source but have **not** been executed end-to-end on macOS, with Playwright or with model inference. They are instructions for a new experiment, not evidence that a new run reproduces historical results.

The new public Git commit will differ from the original private Git commit, even if the nine pinned files match. The original manifest identifies the historical revision, not the new repository's HEAD. Fresh evaluations will report the revision used for those evaluations. The exact model backend build, all sampling settings and cache state were not captured; fresh stochastic runs are not expected to reproduce individual submissions byte-for-byte.

### Safety

Agent tools and generated JavaScript are untrusted code. Use a disposable isolated machine/account/VM with no sensitive files or credentials and appropriate network restrictions. The original macOS `sandbox-exec` policy denies access to the benchmark repository, not all other resources. Playwright browser contexts are not OS security boundaries. Do not run original or new generated artifacts in the publishing repository or expose them through GitHub Pages.

### Recreate the public projections

For an authorized holder of the exact private archive, locked review and full derived report JSON files:

```sh
python3 scripts/analysis/project_public_data.py \
  --archive /path/to/marathon-v023-deep-forensics.zip \
  --review /path/to/joined-review.json \
  --reports /path/to/full-private-analysis-jsons \
  --output /tmp/new-public-projections
```

This produces the 40-attempt JSON and CSV and 14 public analysis projections. It does not copy the audit summaries, reports, figures, or original private inputs. The staged projections were regenerated byte-for-byte using this utility. It is not a general-purpose anonymizer for arbitrary future archives; it is an explicit projection of the recorded v023 schema and inputs.
