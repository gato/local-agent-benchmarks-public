# Marathon v023 — Cross-architecture failure profile

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


Frozen commit: `4aa67587215c5d31f8136211a09a1a2d1030e3e3`

Input: `marathon-v023-full-forensics.zip` (449 entries), SHA-256 `281233d04013e8e7b591f4cefa3d618beffa906cfe8785e4ba2bb18c4343b25f`.

Model: Qwen3.6-35B-A3B-GGUF, UD-Q4_K_XL, 65,536 context, thinking off. Verifier: browser-game-semantic v0.2.3.

## 1. Scope and integrity

All 40 final evaluations agree with summary.json. Their recorded Git revisions match the frozen manifest; all report unchanged submission during evaluation. The 38 detailed final verdicts agree with evaluation counts and verifier-reported hashes. Two D trials have no artifact; eight D0 diagnostics exist. These are recorded provenance checks, not independent verification of source bytes (not included). D0 and D refer to the same trials. No games or models were executed.

## 2. Outcome and execution cost

| Cohort | PASS | FAIL | CONTRACT_FAIL | INCONCLUSIVE | NO_SUBMISSION | Agent min | Min/PASS |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 4 | 5 | 0 | 1 | 0 | 73.74 | 18.44 |
| B | 2 | 8 | 0 | 0 | 0 | 99.59 | 49.80 |
| C | 3 | 6 | 1 | 0 | 0 | 361.46 | 120.49 |
| D0 | 0 | 8 | 0 | 0 | 2 | — | — |
| D | 2 | 6 | 0 | 0 | 2 | 356.77 | 178.39 |

| Passing checks | A | B | C | D0 | D |
|---|---:|---:|---:|---:|---:|
| 14 | 4 | 2 | 3 | 0 | 2 |
| 13 | 2 | 1 | 1 | 2 | 5 |
| 11–12 | 1 | 3 | 3 | 5 | 1 |
| 7–10 | 0 | 0 | 2 | 1 | 0 |
| 0–6 | 3 | 4 | 1 | 0 | 0 |
| No submission | 0 | 0 | 0 | 2 | 2 |

Passing-count bands are descriptive, not a new grade. Low counts can reflect unresolved probes, not observed defects. B has six at 11 or more and four at five or fewer.

## 3. Requirement-level matrix

Cells are PASS / FAIL / INCONCLUSIVE / MISSING. Blocked checks are included in INCONCLUSIVE, not double counted.

| Requirement | A | B | C | D0 | D |
|---|---|---|---|---|---|
| browser_loads | 10/0/0/0 | 10/0/0/0 | 10/0/0/0 | 8/0/0/2 | 8/0/0/2 |
| runtime_clean | 7/2/1/0 | 6/4/0/0 | 9/1/0/0 | 8/0/0/2 | 8/0/0/2 |
| interactive_game_starts | 8/1/1/0 | 10/0/0/0 | 9/0/1/0 | 8/0/0/2 | 8/0/0/2 |
| visible_3d_scene | 7/1/2/0 | 8/2/0/0 | 9/0/1/0 | 8/0/0/2 | 8/0/0/2 |
| move_forward | 6/1/3/0 | 6/1/3/0 | 7/2/1/0 | 7/1/0/2 | 8/0/0/2 |
| move_backward | 4/3/3/0 | 5/2/3/0 | 5/4/1/0 | 4/4/0/2 | 4/4/0/2 |
| strafe_left | 7/0/3/0 | 5/2/3/0 | 4/5/1/0 | 2/6/0/2 | 6/2/0/2 |
| strafe_right | 7/0/3/0 | 5/2/3/0 | 4/5/1/0 | 2/6/0/2 | 7/1/0/2 |
| turn_left | 7/0/3/0 | 7/0/3/0 | 9/0/1/0 | 8/0/0/2 | 8/0/0/2 |
| turn_right | 7/0/3/0 | 6/1/3/0 | 9/0/1/0 | 8/0/0/2 | 8/0/0/2 |
| weapon_fires | 7/0/3/0 | 6/1/3/0 | 9/0/1/0 | 8/0/0/2 | 8/0/0/2 |
| enemy_takes_damage | 7/0/3/0 | 5/2/3/0 | 9/0/1/0 | 8/0/0/2 | 8/0/0/2 |
| enemy_can_be_defeated | 7/0/3/0 | 4/3/3/0 | 9/0/1/0 | 8/0/0/2 | 8/0/0/2 |
| hud_unobstructed | 8/0/2/0 | 9/0/1/0 | 9/0/1/0 | 8/0/0/2 | 8/0/0/2 |

### Movement patterns

A: 0/7 conclusive left and right strafe failures; three movement-only failures are exclusively visual corroboration failures despite correct signed movement. B: 2/7 strafe failures per side, of which one trial reverses both directions and one has correct signs but weak visual change amid runtime errors. C: 5/9 per side, comprising three reversed pairs and two zero-translation games. D0: 6/8 per side, comprising five reversed pairs and one zero-strafe case. D final: 2/8 left, 1/8 right; one coupled movement regression and one remaining reversed pair.

Across final trials, 16/40 fail exclusively on movement with all other checks PASS (A 3, B 1, C 6, D 6). Eight of these fail exclusively because the visual corroboration criterion is insufficient despite correct signed movement (A 3, C 1, D 4). Across final trials, 11 PASS + 16 movement-only failures = 27/40; this is a descriptive grouping, NOT a revised pass rate.

The reversal pattern is concentrated in C/D0. Both use sequential fresh workers; every valid plan in the archive (10 C, 8 D) has raycasting as step 2 and player movement/collision as step 3. This suggests an interface/coordinate convention investigation, but the same plan pattern occurs in passing C games and cannot establish causation. A/B differ in failure profile. A has no observed sign failures; B has four runtime-error trials and three combat-failure trials (overlapping categories).

## 4. All 40 final trials

| Slot | Verdict | P/F/I | Failure or unresolved IDs | Diagnostic interpretation / candidate inspection |
|---|---|---|---|---|
| 001-A | FAIL | 13/1/0 | move_backward | Visual corroboration only: backward −0.7995, change 2.73%. Inspect camera/rendering and probe fixture. |
| 002-B | FAIL | 12/2/0 | strafe_left, strafe_right | Both strafing signs reversed (+0.8 left, −0.8 right); strong localized-control candidate, not a proven patch. |
| 003-C | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 004-D | FAIL | 13/1/0 | strafe_left | After two repairs left strafe includes +0.3 forward and −0.3 right; inspect movement coupling/collision. Regression from diagnostic 01. |
| 005-B | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 006-D | NO_SUBMISSION | — | — | Invalid planner output; no artifact. See D forensic report and execution record. |
| 007-A | FAIL | 12/2/0 | move_forward, move_backward | Visual corroboration only: W/S translate ±0.64, change 2.54%/1.82%. |
| 008-C | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 009-C | CONTRACT_FAIL | 1/1/12 | runtime_clean; 12 inconclusive | Contract failure plus TypeError input.justPressed is not a function in GameStateMachine.handleInput; possible interface mismatch. Twelve inconclusive. |
| 010-A | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 011-D | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 012-B | FAIL | 4/1/9 | runtime_clean; 9 inconclusive | ReferenceError hudH in drawMinimap; nine blocked. Inspect declaration/scope; re-evaluate after correction. |
| 013-D | FAIL | 13/1/0 | move_backward | Backward −0.8001, visual change 3.26%; final after repair timeout. Strafe failures no longer present. |
| 014-C | FAIL | 11/3/0 | move_backward, strafe_left, strafe_right | Both strafe signs reversed and backward visual change insufficient. At least two observed symptoms; repair scope not established. |
| 015-B | FAIL | 12/1/1 | move_backward; 1 inconclusive | Backward moves −0.75 but visual change 1.82%; HUD overlay rectangle/type inconclusive. Two distinct unresolved signals. |
| 016-A | FAIL | 1/2/11 | runtime_clean, interactive_game_starts; 11 inconclusive | Runtime reference error `cell is not defined` in castRay; remains at menu. Inspect the stack first; downstream checks unresolved. |
| 017-A | FAIL | 13/1/0 | move_backward | Visual corroboration only: backward −0.28, change 0.33%. Inspect collision/start position and camera. |
| 018-D | FAIL | 13/1/0 | move_backward | Backward −0.7495, visual change 0.59%; final after repair timeout. Artifact changed during timed-out repair per D audit. |
| 019-C | FAIL | 12/2/0 | strafe_left, strafe_right | Both strafe signs reversed (±1.0668); strong focused-control candidate. |
| 020-B | FAIL | 5/9/0 | runtime_clean, visible_3d_scene, move_forward, move_backward, strafe_left, strafe_right, turn_right, enemy_takes_damage, enemy_can_be_defeated | Runtime exception in isWall (undefined indexed by NaN); multiple visual and combat failures. Start at exception; no evidence yet that all other failures share this root. |
| 021-B | FAIL | 11/3/0 | weapon_fires, enemy_takes_damage, enemy_can_be_defeated | Space does not change ammo, shots, hits or alive count; three combat failures may share an input/firing root. Inspect input and state wiring. |
| 022-C | FAIL | 12/2/0 | strafe_left, strafe_right | Both strafe signs reversed (±0.74676); strong focused-control candidate. |
| 023-A | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 024-D | FAIL | 13/1/0 | move_backward | Backward −0.9334, visual change 0.91%; other movement failures resolved by final. |
| 025-C | FAIL | 13/1/0 | move_backward | Backward −0.8001, visual change 0.46%; visual corroboration issue only. |
| 026-B | FAIL | 4/1/9 | runtime_clean; 9 inconclusive | ReferenceError size in render; nine blocked. Candidate localized exception repair; latent defects unknown. |
| 027-D | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 028-A | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 029-D | FAIL | 12/2/0 | strafe_left, strafe_right | Both strafe signs reversed; malformed Gatekeeper output prevented repair. Focused-control candidate. |
| 030-A | FAIL | 3/2/9 | runtime_clean, visible_3d_scene; 9 inconclusive | Assignment to constant variable in castRay; scene fails; nine requirements blocked. Candidate localized exception repair; latent defects unknown. |
| 031-B | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 032-C | FAIL | 10/4/0 | move_forward, move_backward, strafe_left, strafe_right | All four translations exactly zero; no visual change. Inspect input, collision, state/bridge and game loop. Common root plausible. |
| 033-A | INCONCLUSIVE | 1/0/13 | 13 inconclusive | getSnapshot throws reading undefined length; inspection fails before initial game state. Investigate observation bridge; game quality unknown. |
| 034-C | FAIL | 10/4/0 | move_forward, move_backward, strafe_left, strafe_right | All four translations exactly zero; visual change under 1%. Same symptom as 032-C, not necessarily same cause. |
| 035-D | NO_SUBMISSION | — | — | Planner validation failure; no artifact. |
| 036-B | FAIL | 13/1/0 | enemy_can_be_defeated | Five shots, five hits, five enemies remain. Inspect target health, damage, timing and fixture; not proven simple. |
| 037-B | FAIL | 3/2/9 | runtime_clean, visible_3d_scene; 9 inconclusive | ReferenceError innerY in renderSprites; scene fails, nine blocked. Inspect scope and re-evaluate. |
| 038-D | FAIL | 13/1/0 | move_backward | Backward −0.2499, visual change 2.34%; final after repair timeout. |
| 039-C | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |
| 040-A | PASS | 14/0/0 | — | All 14 checks PASS; product quality not measured. |

## 5. Repair-scope interpretation

A/B/C final reversed pairs: 002-B, 014-C, 019-C, 022-C. D0 adds 004-D, 011-D, 013-D, 027-D, 029-D. A sign change or key mapping may suffice, but inspect the code first. 014-C has an additional visual failure. D final 029-D retains the reversed pair. Do not count checks as independent bugs.

Visual-only candidates: 001-A, 007-A, 017-A, 025-C, 013-D, 018-D, 024-D, 038-D. Correct signed telemetry does not establish actual visual movement or a false negative. Inspect screenshots and controls, map geometry, camera/collision, timing and verifier stability. 015-B additionally has an inconclusive HUD contract.

Zero-translation cases: 032-C and 034-C; 024-D D0 also shows zero strafing. Common movement/input or reporting problem plausible; not a proven root cause.

Runtime exceptions: 016-A, 030-A, 012-B, 020-B, 026-B, 037-B, 009-C. Several appear to be local scope/API defects; do not infer the blocked requirements would pass after fixing the exception. 033-A has a snapshot inspection exception, not a recorded uncaught browser error. The B combat-only cases 021-B and 036-B warrant separate inspection.

## 6. D contribution and C/D comparison

D0: 0/10 initial PASS (0/8 available); all eight initial verdicts have movement-only failures. D: 2/10 final PASS, both after repair (011-D, 027-D), five at 13/14, one at 12/14, two no submission. The two successful repairs reversed incorrect strafing. C: 3/10 PASS, six movement-only failures and one runtime/contract failure. The evidence supports a shared concentration of C/D0 movement defects, not proof that C and D have different underlying initial generation performance. The fixed repair reserve and C/D prompt label differences remain protocol differences; no source-level proof of causal impact. See D-FORENSIC-REPORT.md for the separate repair-lifecycle audit.

## 7. Recommended next steps

1. Freeze the current findings and preserve the source ZIP externally. Commit this report, JSON and script as post-experiment analysis only.
2. Perform blinded human review of all 40 slots, including launch failures and no submissions; use a sealed mapping. Score contractual behavior separately from product quality. Pay particular attention to visual corroboration disagreements, while keeping the reviewer blind to the flagged cases during the first pass.
3. After unblinding, inspect source and screenshots of selected failure families. Repeat verifier on unchanged copies to test measurement stability; do not adjust the original scores.
4. Consider paired repair trials on frozen copies of eligible failures only after the review. Stratify reversal, visual-only, zero translation, runtime and combat cases; keep original as control. Measure repair time, regression and verified conversion. Do not assume every candidate is cheaply repairable.

## 8. Reproduction and limitations

Run `python3 scripts/analysis/analyze_failures.py /path/to/marathon-v023-full-forensics.zip /path/to/output` using Python standard library. It regenerates failure-analysis.json, including per-check metrics, evidence paths and cohort statistics. This Markdown includes human interpretation and is not generated by that script.

This is one task, one model, ten attempts per architecture. Diagnostic results are not independent samples from final D outcomes. Source code, screenshots, and complete agent event streams were not in the archive; actual repair difficulty, visual quality, grader false negatives and implementation root causes remain unverified. No changes to v023 or its scores are proposed.
