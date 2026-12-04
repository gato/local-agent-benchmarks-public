# Marathon v023 — Blind human review protocol v1.0

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


## Purpose and pre-registration

Evaluate all 40 trial outcomes without knowing architecture, automated score, runtime or repair history. Assess practical playability, human-observable counterparts to the 14 verifier requirements, and subjective product quality separately. Two absent submissions are recorded as missing, not given invented quality scores. Freeze this rubric before opening any game. Use the same machine, viewport (1280×720), browser, keyboard/mouse, and approximately five minutes of play per game. Record shorter sessions for broken games. Take breaks between batches; do not inspect source, DevTools, original folders, mapping or prior results. No fixes, no verifier runs, no models.

## Procedure per game

1. Observe load and start screen; try Start or Enter.
2. Test W, S, A, D independently; observe actual scene motion (not just an animation). Test left/right arrow turns. Where possible use an identifiable landmark and avoid walls. Distinguish no movement, wrong direction, mixed axes, sluggishness and visually subtle movement in notes.
3. Try Space, ammo feedback, and up to six aimed shots against a starting enemy. Check HUD visibility. Explore, observe enemy behavior, and attempt a normal completion/restart if time permits. Do not infer invisible telemetry or force a conclusion if an observation is impossible.
4. Record overall practical playability, the 14 observations, quality ratings and descriptive observations. Return `u` for unknown/unobservable, not `n` unless you saw a failure. Score an observed absent feature as 0; use `x` for not assessable (e.g. a crash prevents observing map quality).

## Human-observable checks

| ID | Question |
|---|---|
| `browser_loads` | Page loads and displays a game or start screen? |
| `runtime_clean` | No visible crash, freeze or obvious runtime failure (not a console audit)? |
| `interactive_game_starts` | Start or Enter enters gameplay? |
| `visible_3d_scene` | Recognizable 3D first-person scene? |
| `move_forward` | W moves forward in the scene? |
| `move_backward` | S moves backward? |
| `strafe_left` | A moves left without unintended forward/backward motion or turning? |
| `strafe_right` | D moves right without unintended forward/backward motion or turning? |
| `turn_left` | Left arrow rotates view left? |
| `turn_right` | Right arrow rotates view right? |
| `weapon_fires` | Space fires and ammo decreases (if observable)? |
| `enemy_takes_damage` | Aimed shots visibly damage an enemy? |
| `enemy_can_be_defeated` | A starting enemy can be defeated within six aimed shots (if observable)? |
| `hud_unobstructed` | HUD/minimap do not excessively obstruct gameplay? |

These are human proxies, not an independent reproduction of the verifier’s telemetry, pixel thresholds, runtime console checks or observation bridge contract. A mismatch is a candidate for investigation, not proof of grader error. Record practical playability separately (yes/no/unknown).

## Subjective scorecard

Rate each criterion 0–4 (or x = not assessable). The anchors below run from 0 through 4.

| Criterion | Weight | Anchors 0; 1; 2; 3; 4 |
|---|---:|---|
| Movement responsiveness, precision and control feel | 15 | unusable; awkward; adequate; smooth; excellent |
| Combat feedback, aiming and enemy behavior | 15 | absent/broken; very poor; adequate; convincing; excellent |
| Playable loop, start, objective, outcome and restart | 15 | none; fragment; basic loop; coherent loop; polished complete loop |
| Observed stability and usability | 10 | unusable; frequent interruptions; usable with issues; stable; seamless |
| Camera/render clarity | 5 | unreadable; poor; adequate; clear; excellent |
| Map design and exploration | 10 | none; trivial room; basic layout; varied; engaging coherent level |
| Graphics, atmosphere and textures | 10 | none; crude; adequate; distinctive; polished |
| Enemy visual design | 10 | absent; primitive; recognizable; distinctive; polished |
| Overall presentation, feedback and feel | 10 | none; rough; adequate; cohesive; polished |

Functional score = first five weighted ratings / 4 (maximum 60). Product score = remaining four weighted ratings / 4 (maximum 40). Each subtotal is null if any of its ratings is not assessable; retain the raw ratings and report coverage. Do not rank missing games as zero subjective quality. Report delivery rate separately and consider an explicitly labelled zero-for-no-delivery sensitivity analysis only after unblinding.

## Descriptive observations

Wall textures (yes/no/mixed/unknown), map complexity (room/corridor/multiroom/complex/unknown), distinct enemies observed (0/1/2–5/6+/unknown), enemy appearance (none/primitive/sprite/other/unknown), enemy speed (slow/reasonable/fast/unknown), input lag (none/some/severe/unknown), and free notes. Observed enemy count is not necessarily total enemy count. Note whether a game was familiar from a prior review; optional repeated games test within-rater consistency, not independent observations.

## Running the harness

Place `blind_review.py` in `scripts/analysis/` in your repository. Prepare on the machine containing the marathon evidence. Run the review only in a disposable OS account or VM without access to sensitive files or network, with Python 3.9+, Node and Playwright >=1.48 including Chromium installed. A browser context is not a security sandbox for hostile code. Copy only the anonymous review directory and the script (and clean Playwright runtime/dependencies) into that environment. Keep the private mapping outside it. Use a fresh browser per game; no actual HTTP server is opened: a synthetic HTTP origin is fulfilled from the anonymous game copy, other requests and WebSockets are blocked. This differs from the verifier's file:// origin and may affect origin-dependent code. Keep this limitation in the analysis; use the same origin for every human review.

```bash
python3 scripts/analysis/blind_review.py prepare \
  --root ~/local-agent-runs/marathon-v023 \
  --review ~/local-agent-runs/v023-blind-review \
  --key ~/local-agent-runs/v023-private-key.json
```

Optional `--repeats 4` at preparation adds four anonymous duplicate playable artifacts, for 44 entries (including two missing). Default is exactly 40. Do not inspect the key until lock. Preparation checks manifest, summary, evaluation and verdict consistency, file counts/sizes and verifier fingerprints (single-file hash convention validated against earlier archived artifacts); copies and independently fingerprints all source files. No original files are changed. A hash mismatch stops preparation rather than silently reviewing changed code.

Inside the isolated environment (run from the clean directory containing the installed Playwright package):

```bash
python3 /path/to/blind_review.py review --review /path/to/v023-blind-review --repo "$PWD" --isolated
```

For a clean runtime, install Node/Playwright before disconnecting network (`npm install playwright` and `npx playwright install chromium`). `--isolated` is your acknowledgement, not a mechanism that creates isolation. Return to the terminal after play and answer the questionnaire. Ctrl-C pauses; rerunning skips complete ratings. The current incomplete form must be redone. Completed records are saved atomically as JSON. A browser startup failure stops the review rather than being attributed to the game.

```bash
python3 /path/to/blind_review.py lock --review /path/to/v023-blind-review
```

Return the locked review directory to the original analysis environment, then:

```bash
python3 scripts/analysis/blind_review.py unblind \
  --review ~/local-agent-runs/v023-blind-review \
  --key ~/local-agent-runs/v023-private-key.json \
  --output ~/local-agent-runs/v023-human-results
```

The lock fingerprints the queue and ratings; unblind checks these and the copied artifact fingerprints. This prevents accidental edits; it is not cryptographic proof against a reviewer who deliberately opens/rewrites the private mapping. Do not commit private key, copied games, or raw notes until review is complete and sensitive data has been checked. Commit script and rubric before review. Upload joined-review.json and joined-review.csv after unblinding.

## Analysis plan

Compare human check observations against corresponding conclusive verifier checks only; show unknown/blocked/missing coverage and disagreement directions. Review practical playability versus overall verifier outcomes separately; contract failures are not ordinary false negatives. Compare functional and product score distributions and coverage by architecture, both among delivered games and with delivery rate reported for all attempts. Examine movement-only and visual-corroboration failures individually. If repeats are used, exclude them from primary architecture comparisons and report within-rater differences separately. Treat results as descriptive (one reviewer, one task, ten trials per architecture). No retroactive alteration of original verdicts.
