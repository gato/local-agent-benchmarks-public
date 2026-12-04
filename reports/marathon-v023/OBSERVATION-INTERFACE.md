# Marathon v023 — Observation interface and verifier validity

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Investigation:** Deep dive 8 (post-hoc forensic analysis, 2026-11-29)

**Frozen revision:** `4aa67587215c5d31f8136211a09a1a2d1030e3e3`
**Verifier:** browser-game-semantic v0.2.3
**Deep archive SHA-256:** `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`
**Locked joined-review JSON SHA-256:** `215abe46e6b77e62d34756b2daf0e492d50e5a33b41adce93c5d72f3a8e81f25`

## Executive findings

- 36/38 delivered artifacts return a valid initial observation snapshot; one contract rejection (009-C) and one unsuccessful initial inspection (033-A). Initial validity is not semantic correctness.
- 410/450 jointly definitive human/verifier checks agree (91.11%). There are 26 automated FAIL/human yes and 14 automated PASS/human no. The other 82 of 532 pairs are inconclusive or unknown. Neither evaluator is designated ground truth.
- All 186 control checks with complete numerical metrics reproduce their original verdict. 16 satisfy direction but not image motion; 11 satisfy image motion but not direction; 8 satisfy neither; 151 satisfy both.
- All 16 direction-only successes were rated yes by the human, including five controls in a known broken application (020-B). Threshold relaxation is not an adequate general solution.
- 005-B demonstrates a genuine rendering defect coexisting with production-state telemetry and 14/14 automated checks. 033-A demonstrates an observation-specific startup defect. 009-C demonstrates an absent public binding and an independent application runtime error.
- Synthetic inputs to the actual frozen verifier reproduce predicate weaknesses without executing any submitted game. These are unit-level counterexamples, not demonstrations of full adversarial applications or proof that submissions exploited them.
- Preserve the original 11/40 PASS outcomes. The threshold sweep is a post-hoc metric replay, not an experiment or a recommendation to tune the historical verifier.

## 1. Method and integrity

`analyze_observation_interface.py` reads the supplied archive and locked joined JSON without extracting or executing submissions. It validates the frozen revision, nine repository-source hashes, all 40 evaluation identities/statuses, 38 final submission hashes (verifier path-plus-content hash and blind-copy content hash), 14 check identities per delivered submission, all 532 paired check identities/statuses, and the four repeated entries' copied inventories and automatic-check records. Repetitions are excluded from analysis. The two missing submissions remain in overall success-rate denominators but not check-pair denominators. The human JSON is the source for this analysis; the CSV is not independently checked by this script. The lock timestamp and repeat records are checked, not cryptographic proof of reviewer blinding.

Optional `--check-predicates` imports the fingerprint-validated frozen verifier module into Node in a temporary directory, invokes only its exported pure validation functions with synthetic values, and never invokes the browser or any generated application code. The Node version in the analysis environment need not match the historical runtime. Two complete runs produced byte-identical JSON. Python compilation succeeded.

The archive contains verdict metrics and screenshot filenames but no PNGs. This investigation cannot re-evaluate the original pixel arrays, verify screenshot contents, or simulate different viewport/timing choices from the data alone. Manual source observations are selected cases with exact source anchors in the JSON, not an exhaustive semantic proof of getter purity or state fidelity. No new inference or browser gameplay was run.

## 2. Measurement architecture and trust boundaries

The frozen task requires a live, read-only, side-effect-free `window.__DOOM_BENCH__.getSnapshot()` usable independently of input, with player position/orientation, game state, combat counters and UI rectangles. The verifier uses real Playwright keyboard inputs, fresh browser contexts per control and combat probe, a 960×600 viewport and a 260 ms control hold followed by 120 ms wait. `start()` accepts a reported playing state or tries a Start button/Enter. `capture()` saves a browser screenshot but separately samples the largest readable Canvas 2D element, cropping x=25%, y=15%, width=65%, height=65%, then resizing to 48×32 RGB. It checks scene non-dark ratio, palette bins and horizontal edges; control probes additionally require pixel change. These measurements do not identify which objects change or whether the image depicts the expected camera motion. Screenshots are evidence files, not themselves evaluated by a semantic image classifier.

Combat checks trust application counters; they do not independently observe target health or rendered muzzle feedback. Overlay checks trust application-reported rectangles. Snapshot validation checks state enumeration, finite coordinates/counters and integer shots/hits/enemy count; no nonnegative constraint or cross-counter consistency constraint. The initial validation does not require `ui.overlays`, check purity or detect exposed mutators. Runtime cleanliness means no recorded uncaught errors during exercised gameplay probes, not correctness or indefinite stability. The original task requires more than the verifier covers (see requirements coverage audit).

## 3. Human and automated check comparison

Counts below compare original, non-repeated reviews on delivered artifacts. Unknown and inconclusive answers are retained separately in the machine-readable output. Agreement is descriptive; check pairs within games are correlated.

| Check | Comparable | Agree | Auto FAIL / human yes | Auto PASS / human no |
| --- | ---: | ---: | ---: | ---: |
| Browser loads | 38 | 36 | 0 | 2 |
| Runtime clean | 37 | 34 | 0 | 3 |
| Game starts | 36 | 34 | 0 | 2 |
| Visible scene | 34 | 33 | 1 | 0 |
| Forward | 31 | 27 | 3 | 1 |
| Backward | 31 | 18 | 12 | 1 |
| Strafe left | 31 | 26 | 4 | 1 |
| Strafe right | 31 | 25 | 4 | 2 |
| Turn left | 31 | 31 | 0 | 0 |
| Turn right | 31 | 30 | 1 | 0 |
| Weapon fires | 31 | 30 | 0 | 1 |
| Enemy takes damage | 29 | 29 | 0 | 0 |
| Enemy defeated | 29 | 28 | 1 | 0 |
| HUD unobstructed | 30 | 29 | 0 | 1 |
| Total | 450 | 410 | 26 | 14 |

Game-level cross-tab for delivered artifacts: 10 PASS/playable; 1 PASS/unplayable; 15 FAIL/playable; 10 FAIL/unplayable; 1 CONTRACT_FAIL/unplayable; 1 INCONCLUSIVE/unplayable. Two additional attempts did not submit. Human playability and formal compliance are different constructs. Reviewer knew earlier aggregate findings, single reviewer, different viewport and serving origin, and interruptions/nonuniform gameplay duration. Do not label every discrepancy a verifier error.

## 4. Replay and threshold sensitivity

The direction predicate uses signed projection along the player's initial forward and right axes, min translation 0.12, cross-axis max 0.12, min turn 0.12 radians. Image change requires at least 3.5% of 1,536 sampled pixels to differ in average RGB channel absolute difference by more than 18. The smallest integer count that passes is 54.

| Direction passes | Visual passes | Count |
| --- | --- | ---: |
| Yes | Yes | 151 |
| Yes | No | 16 |
| No | Yes | 11 |
| No | No | 8 |

All 186 measured controls have definitive human answers; 157 agree at the frozen threshold. The 16 direction-pass/visual-fail controls span 11 submissions; all human yes. Eleven have sufficient pixel change but wrong direction/cross-axis motion. Seven of those eleven receive human no, four receive yes (both strafes of 002-B and 029-D). These reversed-direction cases demonstrate why pixel change alone or human playability alone cannot replace signed semantic checks.

| Visual threshold | Agreement /186 | Converted control failures | Hypothetical overall PASS /40 |
| ---: | ---: | ---: | ---: |
| 0.035 | 157 | 0 | 11 |
| 0.030 | 158 | 1 | 12 |
| 0.025 | 160 | 3 | 13 |
| 0.020 | 161 | 4 | 14 |
| 0.010 | 164 | 7 | 15 |
| 0.005 | 166 | 9 | 17 |
| 0 | 173 | 16 | 19 |

Replay retains all other check statuses and the initial contract requirement. It changes only metric-bearing controls with sufficient direction and newly sufficient visual ratio. At zero, eight additional overall passes: 001-A, 007-A, 017-A, 013-D, 018-D, 024-D, 025-C, 038-D. This is not a new verdict. Five more individual controls in 020-B would pass at zero despite a rendering/runtime failure, and 020-B would still fail overall. 015-B has invalid overlay metadata and 014-C also has reversed strafes; neither becomes PASS. Zero effectively disables the visual-motion gate where a numerical ratio exists. No threshold should be selected using these historical human labels as a tuning set and then claimed to have independent validity.

## 5. Selected source-level case studies

### 005-B — truthful position does not establish correct rendering

All 14 historical checks pass; human playability no, score 28.75/100. All four translation probes have correct signs, zero cross-axis and zero angle drift. Forward/backward projections +0.9334/-0.9334; left/right approximately -0.7468/+0.7468. Visual changes respectively 60.16%, 6.32%, 37.57%, 11.65%. The getter reads actual `player` coordinates and counters, rounding position to four decimals (source lines 746–759). The renderer's `tan` helper at lines 202–206 returns `Math.cos(angle) / s` where `s=Math.sin(angle)`, i.e. cotangent, with a special large value near zero. The ray intersection equations use this helper where tangent is expected (146–175). For an east-facing ray, tangent should be zero, not huge. Sprite projection also appears to swap forward-depth and lateral coordinates (268–283). These are concrete mathematical inconsistencies consistent with the user's report of broken rendering/navigation. They do not prove the exact visual symptom without executing the original game. The observation getter is not proven fraudulent; the player-state and rendered-world relationship is defective.

The same application reports constant HUD and minimap rectangles (762–764) differing from the rendering functions' computed dimensions (378–437). At the reference width 960, rendered health width is 192 vs reported 250; ammo width 144 vs 200; minimap core width 124.8 vs 162 (border adds 4). This is a reporting inconsistency even though the reported area is within allowed bounds. Static calculation only, not pixel segmentation.

### 033-A — observation failure before initialization

The archived initial snapshot exception is `Cannot read properties of undefined (reading 'length')` at getter line 744. The enemy array is declared but populated in `resetGame()` called by `startGame()` and `restartGame()` (110–172). The initial getter iterates it before start. The verifier checks the bridge before initiating gameplay, hence it cannot establish the remaining behavior and returns INCONCLUSIVE (one browser-load PASS). The exception occurs inside `page.evaluate`, not as a recorded uncaught page exception. Human says yes to all 14 individual items but no to overall playability (movement quality 0/4, total 31.25/100); notes report enemies visually moving with rotation and difficulty. This is evidence that a bridge problem can prevent evaluation of otherwise accessible gameplay, not evidence that the game deserves overall PASS.

### 009-C — defined locally but not bound to the required global

A local `BenchmarkInterface` provides `init` and `getSnapshot` (963–1001), and is initialized at line 1052. The source contains no assignment exposing it as `window.__DOOM_BENCH__`; the global name appears only in the section comment. Initial bridge check records `Missing valid state`, and the independent runtime exception is `input.justPressed is not a function`. Human sees a black screen and scores 0. Two distinct problems coexist. Fixing the bridge alone would not fix the application runtime failure.

### 015-B — malformed overlay reporting

`drawHUD()` assigns `hudOverlay` as x/y/width/height without the required `type`; `getOverlays()` forwards that object as-is (493, 920–943). The frozen verifier reports `Invalid overlay rectangle or type`. Human says HUD unobstructed and game playable, but also reports an enemy embedded in a wall. This is an actual interface schema defect, not necessarily a visual HUD defect.

### 037-B — empty overlay acceptance

Runtime error `innerY is not defined` in sprite rendering prevents proper gameplay; reported overlay coverage is zero and HUD check passes. Human cannot assess HUD (unknown), not yes/no. The frozen overlay predicate accepts an empty list; task allows empty only if no overlays exist while requiring visible health/ammo. The runtime failure means overall FAIL, but the individual HUD check does not establish presence.

### 025-C and 032-C — read-only contract gaps

025-C exposes `restart()` on the frozen benchmark object (1124–1129), calling `startGame()` which resets player, enemies, ammo, shots and hits (1134–1145). A frozen object is not equivalent to a side-effect-free API. The verifier never calls this extra method; its existence violates the interface's read-only intent, not evidence that the recorded measurements were manipulated. 032-C returns `game.ui.overlays` by reference (343), allowing in-page consumers to mutate telemetry-owned state; Playwright serializes returned values and did not mutate them in this experiment. Several other getters return shallow array copies or shared rectangle references; no complete mutability census is claimed.

### 011-D — mirrored state adds synchronization obligations

Getter returns a JSON-deep-copied `benchState` (151–153), with separate gameplay state declarations (157–173) and updates in gameplay/reset paths (274–278, 312–316, 794–805). This is a mirror maintained through synchronization, not proof of inaccurate telemetry. Prefer projections from a single authoritative state where practical. The observed historical PASS remains intact.

### 034-C — keyboard correctness, not a threshold problem

The actual listener stores `e.key` (180–181); movement checks uppercase `W/S/A/D` (350–362), whereas the verifier sends lowercase letters. All four translation checks record zero displacement; human reports the uppercase-only problem. Human checklist yes means movement was available under an alternative input condition, not compliance under normal lowercase controls. Threshold relaxation cannot fix zero displacement. This demonstrates that the human and automated probes may test different behavioral conditions.

## 6. Pure predicate counterexamples

The optional Node procedure imports the exact frozen verifier and tests synthetic data only. Results:

| Synthetic input | Actual result | Interpretation |
| --- | --- | --- |
| Negative integer ammo/shots/enemies, hits=99 | validateSnapshot returns null (accepted) | Basic validation lacks domain invariants |
| Empty overlay array | known=true, pass=true, all fractions zero | No HUD presence assurance |
| Forward displacement 0.5 with simultaneous angle change 1 radian | directionCheck passes | Translation does not constrain unintended rotation |
| Repeating six gray stripes, no scene geometry | non-dark=1, palette bins=6, edge ratio=1 | Scene-feature thresholds pass for non-3D pattern |
| Uniform image brightness increase from 64 to 96 | imageMotion=1 | Motion metric detects changed pixels, not camera causality |

The last two are pure-image counterexamples, not full runnable benchmark adversarial cases. No evidence that games intentionally gamed the verifier. These checks are potential regression fixtures for a separately versioned future verifier, not modifications to v0.2.3.

## 7. Engineering implications and proposed future changes

1. Keep the observation contract and independent pixels, but explicitly separate schema, availability, state semantics, presentation, input and product lifecycle outcomes. Do not silently drop unknowns.
2. Validate getter availability before and after start/restart, nonnegative counters and relevant state transitions. Treat thrown getters as observation failures distinct from gameplay exceptions; test defensive copies and extra mutation surfaces separately. Avoid requiring a particular internal architecture merely to satisfy the bridge.
3. Use a no-input baseline and multiple poses/scenes when designing visual-response tests. Compare expected motion direction or invariant geometry where appropriate; retain evidence images and frame timing. A stronger verifier should distinguish camera motion from unrelated animation. Validate new predicates against positive and negative fixtures and held-out examples before new experiments.
4. Exercise ordinary lowercase inputs, collision, visible HUD content, combat feedback and the full gameplay lifecycle. Do not use the observation API to drive state changes that a user could not perform. Development-facing deterministic tests and independent acceptance remain separate.
5. Keep original results and publish the exact historical verifier version with explicit limitations. Do not apply a post-hoc tuned acceptance threshold to the historical comparison. No changes to the Gateway or benchmark runtime are made in this investigation.

## 8. Reproduction

```bash
python3 scripts/analysis/analyze_observation_interface.py \
  ~/marathon-v023-deep-forensics.zip \
  ~/local-agent-runs/v023-human-results/joined-review.json \
  --check-predicates --output /tmp/observation-interface.json
```

The JSON stores per-check contingency counts, all 40 definitive disagreements, all 186 replayable control measurements, threshold sensitivity and hypothetical pass slots, selected source anchors, source/input hashes and synthetic predicate results. Keep this detailed report and JSON in the private research repository. The public release can use sanitized aggregate findings without distributing game code, raw traces, personal paths or reviewer notes.
