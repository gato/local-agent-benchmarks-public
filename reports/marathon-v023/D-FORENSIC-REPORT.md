# Marathon v023 — Architecture D forensic report

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Report date:** 2026-11-24  
**Scope:** ten Architecture D trials from the completed 40-slot marathon  
**Source:** `marathon-v023-d-forensics.zip` (79 archived files)  
**Frozen repository SHA:** `4aa67587215c5d31f8136211a09a1a2d1030e3e3`  
**Task-prompt SHA-256:** `eaba7d503174b09323eae9e36847c3269aeaa635a56698f5a3473d4bd92a083d`  
**Model:** `unsloth/Qwen3.6-35B-A3B-GGUF` (`UD-Q4_K_XL`, 65,536 context, thinking off)  
**Verifier:** `browser-game-semantic` v0.2.3 (14 checks); independent final evaluator  
**Agent budget:** 90 minutes shared, with an 8-minute per-repair cap recorded in execution evidence

## Executive verdict

**Architecture D did create value through repair. BOTH of its independent verified PASS results are confirmed FAIL → PASS conversions.**

- **0/8** implementations passed D's first diagnostic among eight trials that reached the verifier; the other **2/10** ended during planning without a submission.
- **011-D** and **027-D** each started at **12/14**, repaired both failing strafing requirements in a single completed repair, reached **14/14**, and independently finished **PASS**.
- **2/10** D trials passed overall; **2/8** initially failing, diagnostic-reached trials were converted to verified PASS. These are descriptive observed rates, not causal estimates from a randomized repair/no-repair experiment.
- **10** repair workers were launched across **7** D trials: **7 completed** and **3 timed out at their 8-minute phase cap**.
- Across **7 complete diagnostic-to-diagnostic repair transitions**, there were **12 failing→passing requirement transitions** and **2 passing→failing transitions**. Both regressions occurred in **004-D**.
- Every first-diagnostic failure was in a **movement requirement**. This is unusually concentrated and suggests a focused implementation/contract alignment issue, not broad failure of raycasting, combat or HUD.
- The evidence does **not** show that D beats C or A in overall success/cost. It shows that the *repair mechanism contributes*, while the end-to-end D policy remains fragile and expensive.

## Marathon context: final independent results

| Architecture | Verified PASS / 10 | Mean agent time | Agent minutes / verified PASS |
|:---|---:|---:|---:|
| A | 4/10 | 7.4 min | 18.4 min |
| B | 2/10 | 10.0 min | 49.8 min |
| C | 3/10 | 36.1 min | 120.5 min |
| D | 2/10 | 35.7 min | 178.4 min |

The marathon completed **40/40** independent evaluations with **11 verified PASS**, **29 non-PASS**, and **0 evaluation errors** in `summary.json`. Timings are agent execution time only; not a measure of quality beyond the 14-check contract.

## Full Architecture D per-run attribution

| Slot | D0 initial diagnostic | Later diagnostic(s) | Repairs | Final independent result | Agent | Explanation |
|:---|:---|:---|:---|:---|:---|:---|
| `004-D` | FAIL 12/14 | FAIL 13/14 → FAIL 13/14 | completed / completed | **FAIL** | completed | Two completed repairs; improved counts but introduced control regressions |
| `006-D` | Not reached | — | 0 | **NO_SUBMISSION** | failed | Planner rejected: step 06 dependsOn refers to a non-earlier step |
| `011-D` | FAIL 12/14 | PASS 14/14 | completed | **PASS** | completed | Verified PASS *because of* repair 1 (strafing) |
| `013-D` | FAIL 11/14 | FAIL 13/14 | completed / timeout | **FAIL** | timeout | Repair 1 improved 11→13; repair 2 timed out |
| `018-D` | FAIL 13/14 | — | timeout | **FAIL** | timeout | First repair timed out; final artifact hash differs from D0 |
| `024-D` | FAIL 10/14 | FAIL 11/14 → FAIL 13/14 | completed / completed | **FAIL** | completed | Two repairs improved 10→13; backward still fails |
| `027-D` | FAIL 12/14 | PASS 14/14 | completed | **PASS** | completed | Verified PASS *because of* repair 1 (strafing) |
| `029-D` | FAIL 12/14 | — | 0 | **FAIL** | failed | Gatekeeper output not valid JSON; no repair launched |
| `035-D` | Not reached | — | 0 | **NO_SUBMISSION** | failed | Planner rejected: step 05 dependsOn refers to a non-earlier step |
| `038-D` | FAIL 13/14 | — | timeout | **FAIL** | timeout | First repair timed out; final artifact matches D0 |

Important: `NO_SUBMISSION` is a real scored end-to-end failure but is **not** evidence of the verifier rejecting an implemented game. Likewise, a repair-worker `timeout` reflects the local phase cap, not exhaustion of the full 90-minute global budget.

## Success attribution — the two decisive trials

### 011-D — repaired success

- After **8 completed coding workers**, `diagnostic-00` was **FAIL, 12/14**; failures: `strafe_left` and `strafe_right`.
- Gatekeeper requested repair. **Repair 1 completed in 126.385 s**, with **6 observed tool-execution starts**.
- `diagnostic-01` became **PASS, 14/14**, with no new failing requirements. Gatekeeper then accepted the result.
- The independent final evaluator returned **PASS, 14/14**; its submission content SHA matched `diagnostic-01`. The diagnostic submission SHA changed between D0 and D1.
- **Attribution:** first-round successful repair is necessary to explain the observed D0 FAIL → D1 PASS transition. This is a verified intervention outcome, not proof of a statistical causal lift over a separately randomized C run.

### 027-D — repaired success

- After **7 completed coding workers**, `diagnostic-00` was **FAIL, 12/14**; failures: `strafe_left` and `strafe_right`.
- Gatekeeper requested repair. **Repair 1 completed in 94.998 s**, with **5 observed tool-execution starts**.
- `diagnostic-01` became **PASS, 14/14**, and Gatekeeper accepted. No regressed checks were observed.
- The independent final evaluator returned **PASS, 14/14** and matched the final diagnostic content SHA. The D0 and D1 SHA values differ.
- **Attribution:** second verified FAIL → PASS correction, again centered on strafe direction.

## Repair transitions: fixes vs regressions

| Slot | Change | Passing checks | Fixed requirement(s) | Regressed requirement(s) |
|:---|:---|:---|:---|:---|
| `004-D` | D0 → D1 | 12 → 13 | `strafe_left`, `strafe_right` | `move_forward` |
| `004-D` | D1 → D2 | 13 → 13 | `move_forward` | `strafe_left` |
| `011-D` | D0 → D1 | 12 → 14 | `strafe_left`, `strafe_right` | — |
| `013-D` | D0 → D1 | 11 → 13 | `strafe_left`, `strafe_right` | — |
| `024-D` | D0 → D1 | 10 → 11 | `move_forward` | — |
| `024-D` | D1 → D2 | 11 → 13 | `strafe_left`, `strafe_right` | — |
| `027-D` | D0 → D1 | 12 → 14 | `strafe_left`, `strafe_right` | — |

**Transition totals:** 12 individual FAIL→PASS transitions, 2 PASS→FAIL transitions, net +10 passing-check states over the seven completed measured transitions. These count the same requirement more than once if it regresses and is later repaired.

### 004-D — the concrete regression example

- **D0:** 12/14; both strafing directions wrong.
- **Repair 1:** both strafing requirements pass, but `move_forward` newly fails with correct signed movement and *insufficient rendered visual change*; 13/14 overall.
- **Repair 2:** `move_forward` passes again, but `strafe_left` now fails; 13/14 overall.
- Gatekeeper stops after the maximum two repairs. Independent final result **FAIL**, matching the D2 content SHA.
- The visual-change metric for forward movement was approximately **0.035807 (D0) vs 0.034505 (D1)**. This is worth a verifier-stability audit but does not, by itself, prove a false positive/negative without the threshold implementation and repeated trials.

### 024-D — useful improvement that still fell short

- **10/14 → 11/14 → 13/14** across two completed repairs, **no observed passing→failing regression**.
- The last remaining failure was `move_backward`. Gatekeeper stopped after repair opportunities were exhausted.
- The final independent evaluator agreed that **13/14** passed, so these repairs had measurable partial value despite no verified success.

## D0 failure concentration: a focused movement problem

| Requirement failing at D0 | Count among 8 first diagnostics |
|:---|---:|
| `strafe_left` | 6/8 |
| `strafe_right` | 6/8 |
| `move_backward` | 4/8 |
| `move_forward` | 1/8 |

All other 10 of the 14 requirement IDs passed in all eight first diagnostics. Thus the pre-repair deficiencies are concentrated in the direction/movement contract rather than equally distributed across game subsystems.

## Failure taxonomy and reproducibility risks

| Category | Slots | Evidence and interpretation |
|:---|:---|:---|
| Planner schema/order rejected | `006-D`, `035-D` | No workers or diagnostics; steps 06 and 05 respectively depend on a non-earlier step. No plan-correction retry occurred. |
| Gatekeeper output parse failure | `029-D` | D0 12/14; the Gatekeeper returned invalid JSON, so no repair was launched. The final evaluator saw the unchanged failing artifact. |
| Repair worker timeout (480,000 ms cap) | `013-D`, `018-D`, `038-D` | The agent was marked `timeout` when a repair phase exceeded its own **8-minute** limit, despite substantially less than 90 minutes of total elapsed trial time. |
| Repairs completed but no full PASS | `004-D`, `024-D` | Some requirements improved; both ended at 13/14 and final FAIL. |
| Repairs converted FAIL to PASS | `011-D`, `027-D` | One completed repair and one successful new diagnostic each; independently confirmed PASS. |

### Timeout artifact integrity needs its own treatment

- `013-D`: repair 1 completed (11→13), repair 2 timed out. The independent final content SHA **matched D1**, indicating the final evaluated content was the same as the last complete diagnostic.
- `018-D`: repair 1 timed out. The independent final content SHA **differed from D0**. This indicates the failed/timed-out phase left a changed artifact, but the archive does not contain a post-repair requirement-level verdict; the independent evaluator still recorded **FAIL, 13/14**.
- `038-D`: repair 1 timed out. The final content SHA **matched D0**, and the evaluator recorded **FAIL, 13/14**.
- Across all eight diagnostic-reached trials, **7/8** independent final content hashes matched the last available diagnostic hash. `018-D` is the exception. This is not a fault in the independent evaluator; it is a reason to improve checkpointing and timeout rollback in a future variant.

### Gatekeeper reasoning contains some incorrect math

The task fixes **+X right/east**, **+Y down/south**, angle zero toward +X, and positive angle clockwise. The correct player-relative movement vectors are:

```text
forward = ( cos(theta),  sin(theta))
backward= (-cos(theta), -sin(theta))
left    = ( sin(theta), -cos(theta))
right   = (-sin(theta),  cos(theta))
```

Some Gatekeeper-generated repair objectives give the **opposite signs** for left/right strafing (notably `004-D`, `011-D` and `024-D`); `027-D` uses the convention-consistent expressions. The fact that `011-D` nevertheless became PASS suggests the repair worker did not blindly reproduce the faulty formula, but the archive alone cannot show its exact code reasoning. This inconsistency is a concrete candidate for future prompt/specification hardening, not a reason to rewrite the frozen v023 evidence.

## What can and cannot be concluded

**Directly supported by the archive:**

- Both D PASS outputs followed a measured, changing, successful repair.
- The final evaluator is a separate invocation but uses the **same semantic verifier v0.2.3**, so it corroborates process independence and artifact immutability, **not** independent measurement criteria. This is why blind human quality review matters.
- The diagnostics and independent final evaluator agree on the final results of both successful repairs, and on the unchanged content SHA at those final checkpoints.
- The D controller is vulnerable to planner dependency validation, malformed Gatekeeper output and bounded repair timeouts; these are separate from ordinary failed games.
- D0 movement failures were highly concentrated; completed repair transitions had both positive changes and observable regressions.

**Not established by this evidence:**

- That D causally outperforms C in an apples-to-apples paired run: D0 is a different stochastic generation with different budgeting; only ten trials per architecture were run.
- The visual or subjective game quality of the 40 submissions: only verifier scores and logs are present.
- That the full source of each pre-repair artifact can be replayed: the archive contains hashes and verdicts, not immutable copies of earlier submission trees.
- The definitive reason for every visual-change FAIL: that requires reproducing the verifier thresholds and/or direct gameplay inspection.
- That a Gatekeeper with a corrected mathematical statement would improve results: this needs a separate controlled test.

## Prioritized roadmap after v023

1. **Freeze the forensic interpretation.** Preserve the original v023 archive and this derived report; do not rewrite experiment outcomes or reclassify `NO_SUBMISSION` as coding success.
2. **Blind human quality review of all 40 final games.** Separate functionality, responsiveness, gameplay completeness, aesthetics, environment complexity and enjoyment. Conceal run/architecture/verdict; retain a sealed mapping and include a few repeated reviews for consistency.
3. **Design a tiny post-v023 D experiment, not a new framework.** Test bounded planner re-prompt after invalid DAG/JSON, explicit coordinate-convention examples, and timed-out repair rollback. Alter one factor at a time.
4. **Make repair evidence first-class in future runs.** Save immutable D0/D1/D2 submission snapshots with hashes, evaluate each after a completed phase and preserve a known-good fallback; for timed-out repairs never silently treat partial edits as completed.
5. **Assess verifier repeatability near borderline visual thresholds.** Repeat unchanged-artifact evaluations under controlled conditions before changing acceptance thresholds.
6. **Combine outcomes with human and static analysis.** Distinguish contract correctness, human-perceived quality, code maintainability, compute cost and repair contribution; don't merge them into one undocumented score.

## Audit trail (paths within uploaded ZIP)

`manifest.json`, `summary.json`, `state.json` define experiment identity and scored outcomes. Each D entry below is derived from the execution record, diagnostic verdicts and independent final evaluation at:

```text
slots/<NNN>-D/runs/<baseline-d-run>/execution.json
slots/<NNN>-D/runs/<baseline-d-run>/diagnostic-00/verdict.json
slots/<NNN>-D/runs/<baseline-d-run>/diagnostic-01/verdict.json (when present)
slots/<NNN>-D/runs/<baseline-d-run>/diagnostic-02/verdict.json (when present)
slots/<NNN>-D/runs/<baseline-d-run>/final-evaluation/evaluation.json
slots/<NNN>-D/runner.log
```

For exact archive-relative paths, SHA values, requirement status maps, Gatekeeper decisions and durations, see `marathon-v023-d-analysis.json`. The companion `analyze_marathon_d.py` regenerates both artifacts from the original ZIP without executing generated games or modifying the benchmark.

---

**Bottom line:** **D did not pass *despite* its repair loop: both times it passed, it passed *because* the loop fixed a diagnosed defect.** The bottleneck appears to be the reliability and efficiency of the surrounding orchestration—especially repeated movement-contract errors, validation failures and repair-timeout handling—not an absence of any repair value.
