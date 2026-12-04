# Marathon v023 — Requirements coverage audit (exploratory)

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Date:** 2026-11-26
**Investigation:** Deep dive 2 — requirements coverage
**Frozen experiment:** `4aa67587215c5d31f8136211a09a1a2d1030e3e3`
**Task:** DOOM-like Game — Benchmark Task v0.2.2
**Verifier:** browser-game-semantic v0.2.3
**Evidence:** `marathon-v023-deep-forensics.zip` (SHA-256 `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`)

## Executive findings

- The 14-check verifier establishes a bounded subset of the full task contract. It does not independently establish wall collision correctness, sustained playability, visible weapon feedback, victory, defeat, or either restart transition.
- Product scope differs markedly by architecture. Static inspection of initialization code found multiple enemies in all 20 delivered A/B games, but only two of 18 delivered C/D games. The remaining 16 C/D games initialize one enemy, which is permitted by the original specification. This is a descriptive finding, not a causal explanation or product-quality verdict.
- Combat telemetry independently supports the pattern: all 14 recorded A/B combat starting snapshots report multiple live enemies, versus two of 17 C/D snapshots. The other 15 C/D snapshots report one enemy.
- Every archived valid C/D plan mentions collision, defeat, restart and at least one enemy in objectives or completion criteria. Omitting these terms is therefore not the explanation for missing behavioral assurance.
- One B game passes the HUD area check with zero reported overlay area despite containing HUD/minimap rendering code; the same game fails runtime cleanliness. This is a case where telemetry-based overlay coverage cannot establish visible HUD compliance.
- Historical verdicts remain unchanged. No new browser execution or inference was performed.

## 1. Method and integrity

`analyze_requirements_coverage.py` reads the archive directly, checks the frozen manifest revision and all nine exported repository source fingerprints, validates 40 independent evaluation records against the summary, and verifies all 38 final single-file submission hashes using the verifier's `SHA256(path + bytes)` convention. It requires the expected 14 unique check IDs and evaluator immutability flags. The result is `requirements-coverage.json`, containing aggregate counts only. No submitted JavaScript is executed.

The traceability matrix below is a manual inspection of the frozen `marathon-prompt-v02.txt` and `verify-v02.mjs` as exported. Initial enemy rosters were manually inspected in all 38 final HTML submissions, using explicit array initializers, spawn calls, loop bounds and restart/setup functions. The companion script reproduces the combat telemetry distribution, but not the complete manual roster classification. This limitation must remain explicit; it is not an automated proof of the source-level counts. No per-game classification table or distinctive excerpts are distributed before human review is locked.

## 2. Traceability matrix

Coverage labels describe what the existing verifier actually tests; direct telemetry checks remain dependent on the application reporting the correct underlying state.

| Task requirement | Coverage | Frozen verifier evidence / limitation |
| --- | --- | --- |
| Root index.html and file:// startup | Direct | Static file check and Chromium navigation |
| Static, self-contained application; no external dependencies | Partial | Module/external-script checks, request routing, observed network errors; not a general static dependency audit |
| Canvas 2D game graphics | Direct/partial | Largest readable Canvas 2D is sampled; no proof all game graphics use it |
| No uncaught JS errors | Bounded | Runtime errors during the exercised probes; not indefinite stability |
| Start screen and start transition | Partial | `start()` accepts already-playing state, otherwise tries a named button or held Enter; does not require actual initial menu |
| Recognizable first-person walls and corridors | Heuristic | Centered scene non-dark ratio, palette bins, edges; not geometry proof |
| W/S/A/D and arrow controls | Bounded | Each key is exercised once in a fresh page; signed displacement or orientation and pixel change |
| No unintended turn during translation | Gap in predicate | `deltaAngle` recorded but not part of translation pass predicate; no passing translation had abs(deltaAngle) >= 0.12 in this archive |
| Navigable space and wall collisions | Not directly tested | No deliberate wall approach, penetration or collision edge-case test |
| Visible weapon and firing feedback | Not directly tested | Combat counters, not weapon-specific image or animation assertions |
| Ammo decreases when firing | Direct telemetry | Total ammo decreases and shots increase; no individual-shot assertion |
| Enemy takes damage | Direct telemetry | Hits increase; health itself is not exposed or inspected |
| Starting enemy defeated in <=6 Space presses | Direct telemetry | Up to six held-key presses, stops on enemy-count decrease or victory; not a full-level completion test |
| Victory after defeating enemies | Incidental | Final combat state recorded; victory is not necessary for PASS |
| Defeat when health reaches zero | Not tested | No player-health field or defeat-path probe |
| Restart after victory or defeat | Not tested | No end-state restart/reset probe |
| Start clearance >=0.5 units all directions | Indirect | Short movement probes require >0.12 units of signed translation, not a clearance measurement |
| Enemy starts in crosshair, unobstructed, in range | Indirect | Combat begins without intentional aiming/navigation; starting geometry not measured |
| Firing cooldown approximately 300 ms | Indirect | Key presses spaced by waits; no cooldown measurement |
| Observation interface shape | Partial | State, finite position/angle/counters, integer selected counters; overlays checked separately |
| Truthful, read-only and side-effect-free telemetry | Partial | Visual corroboration for movement, but no full independent audit of getters or side effects |
| HUD and minimap area | Direct reported rectangles | Checks reported bounds and area; overlap counted conservatively, no independent segmentation of actual overlays |
| Visible player health and ammunition | Not directly tested | Overlay area is not proof of displayed content |
| Complete gameplay lifecycle | Not established | Short independent probes; no start-to-restart journey |

## 3. Combat scope and product breadth

### Manual source-level roster audit

| Architecture | Delivered | One enemy | Multiple enemies | Median initialized roster |
| --- | ---: | ---: | ---: | ---: |
| A | 10 | 0 | 10 | 5 |
| B | 10 | 0 | 10 | 5 |
| C | 10 | 9 | 1 | 1 |
| D | 8 | 7 | 1 | 1 |

A/B roster sizes range from 3 to 9 combined; C/D roster sizes are one or three. These are intended initialized enemy counts, not a guarantee of reachability, actual spawning, or distinct enemies observed by a human. D refers to final submissions, not D0. Two absent D submissions are not assigned invented feature counts.

### Archived runtime evidence

| Architecture | Combat before/after available | Starting roster distribution | Enemy defeated | Victory at end of probe | Still playing after confirmed kill |
| --- | ---: | --- | ---: | ---: | ---: |
| A | 7 | 4×2, 5×2, 7×1, 8×1, 9×1 | 7 | 0 | 7 |
| B | 7 | 3×1, 5×6 | 4 | 0 | 4 |
| C | 9 | 1×8, 3×1 | 9 | 8 | 1 |
| D | 8 | 1×7, 3×1 | 8 | 7 | 1 |

Distribution notation: roster count × number of games. All 15 reported victory states have zero remaining enemies. This is application-reported evidence and is not independent proof of meaningful victory or correct UI. Among the 11 overall PASS games, four report victory in the probe, seven remain playing. None is independently tested for restart by this verifier.

All 31 combat before/after records have matching aggregate ammo decrease and shotsFired increase (including zero). One non-PASS B trial records eight shots over the six Space-press probe. Press count is not necessarily shot count; this motivates a future explicit cadence check but does not establish a violation of the six-press defeat criterion by itself. That trial does not defeat an enemy.

## 4. Requirement mentions in plans and source

| Indicator | Count |
| --- | ---: |
| Valid C/D plans mention “at least one enemy” in objective/doneWhen | 18/18 |
| Valid C/D plans mention collision | 18/18 |
| Valid C/D plans mention defeat | 18/18 |
| Valid C/D plans mention restart | 18/18 |
| Final inline JavaScript contains victory | 38/38 |
| Contains defeat | 38/38 |
| Contains health | 38/38 |
| Contains ammo | 38/38 |
| Contains cooldown | 38/38 |
| Contains getSnapshot | 38/38 |
| Contains restart | 36/38 |
| Contains collision | 37/38 |

These are case-insensitive substring indicators, including comments and identifiers. They are deliberately not counted as functionality, and absent wording does not establish missing functionality (e.g. reset rather than restart). The original task requires only one enemy minimum. More enemies are not required and are not an automatic quality advantage. Scope differences may reflect plan wording, narrow worker stopping rules, whole-product ownership, or other architecture differences; the archive cannot isolate the cause.

## 5. HUD evidence and verifier limitations

34 final verdicts pass `hud_unobstructed`; five of these also fail runtime cleanliness (one A and four B). It is appropriate to preserve independent observed check outcomes, rather than automatically invalidate all checks after unrelated exceptions. However, one B case passes with all reported fractions zero even though source contains health/ammo HUD rendering, minimap rendering and a function registering overlay rectangles. A runtime error may interrupt the update path; this is not evidence of intentional telemetry fabrication. The checker accepts an empty overlay list because its numerical area is zero. It cannot independently establish whether a HUD was visible or accurately reported.

The current verdict remains correct under the implemented predicates. We should not silently change the original results. Future verifier versions could distinguish `overlay coverage not established` from a positive area assertion when the game requires a visible HUD, test visible health/ammo independently, and exercise a complete victory/defeat/restart lifecycle.

## 6. Implications for harness research

The results suggest a distinction between satisfying local completion criteria and delivering a useful product. Fresh workers appear to implement the minimum permissible enemy population far more often than continuous agents, despite consuming more inference and producing larger source files in this dataset. That is a candidate scope/ownership effect, not proof that strict worker scope causes minimalism. A future study could measure coverage and optional feature richness separately, preserve a clear product-level goal alongside local contracts, and evaluate incremental behavioral feedback.

Traditional requirements traceability, integration tests, executable contracts and end-to-end acceptance tests address different failure modes. More plan detail is not itself proof of implementation correctness; more passing local checks are not necessarily proof of product completeness. A harness should use each mechanism where its cost is justified.

## 7. Blind review and publication guardrails

Keep the frozen v1.0 human rubric and original automated verdicts. The existing procedure already permits exploring, attempting normal completion and restarting when feasible. Record factual observations in existing notes; use unknown where the behavior is not observable. Do not silently add mandatory scored questions after reviewing aggregate outcomes. Any later full-lifecycle audit should be a separate follow-up with its own protocol and version.

Although no identity mapping is disclosed, the strong enemy-count association may allow the reviewer to infer architecture. The study is identity-blinded, not fully naive: the reviewer has seen aggregate results. This is a limitation to report; hidden duplicates assess consistency, not elimination of expectancy bias. An independent reviewer unaware of aggregates would strengthen the study if feasible, but is not required for the planned engineering case study.

For the article, use “PASS under verifier v0.2.3” rather than “fully satisfies the task.” Present one controlled model/hardware/task configuration; broader applicability remains an open question. The present analysis neither demonstrates that stricter SDLC improves success nor rules out benefits on larger models.

## 8. Reproduction

```bash
python3 scripts/analysis/analyze_requirements_coverage.py \
  ~/marathon-v023-deep-forensics.zip \
  --output /tmp/v023-requirements-coverage.json
```

The script refuses to overwrite an existing output. Compare the aggregate output against the versioned report JSON. The manual traceability and source roster audit require reviewing the frozen verifier and original source; defer per-game disclosure until the human ratings are locked.
