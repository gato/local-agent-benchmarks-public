# Deep dive 1 — Plan-to-code propagation

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Marathon:** v023. **Frozen commit:** `4aa67587215c5d31f8136211a09a1a2d1030e3e3`.

## Executive findings

The planning layer is not an authoritative source of engineering truth. In this experiment a repeated, elementary coordinate-convention error appears in generated plans and in the implementations that follow them. Six of seven explicit wrong C/D plans have the same reversed lateral vectors in their initial implementations; all six matching source patterns first appear in the movement worker (worker 03) and remain at subsequent implementation-session boundaries. The counterexample, 003-C, already had correct movement code from worker 01 and retained it through the contradictory movement assignment. However, six of eleven C/D plans without an explicit wrong key-to-vector assignment also produce reversed vectors. Reviewing plans alone cannot catch all such defects.

This report formalizes the earlier exploratory deep dive. It does not assert that the planning architecture caused the defect rate, or that more explicit plans would improve it without further controlled experiments.

## 1. Scope and provenance

- Input: `marathon-v023-deep-forensics.zip`, SHA-256 `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`.
- Frozen repository source hashes: 9/9 verified. All 40 evaluation records included; 38 final artifact hashes verified; 8/8 D initial diagnostic artifact hashes reproduced by replaying successful direct source mutations. The two non-submitting D attempts (006-D and 035-D) are excluded from plan-to-code rates, not counted as correct implementations. Their plans failed validation.
- A/B/C source checkpoint: final submission. D source checkpoint: diagnostic-00 (before repair). D final-source labels are stored separately. Thus the initial cohort has 38 source artifacts, of which eight are D0 rather than final versions. Do not describe the 14 initial reversed implementations as 14 final reversed implementations.
- B plans are extracted from the final assistant planning-phase message; C/D accepted plans are read from `plan.json`, and their movement objective is checked against the actual worker prompt. The source labels, plan labels and selected line ranges are manually reviewed classifications, not an automated semantic proof. The accompanying script re-extracts evidence, reconstructs checkpoints, preserves anchors and derives the aggregate counts from those classifications.
- Source replay uses successful direct write/edit operations; it does not execute Bash, JavaScript or any archived command. Two final direct-mutation histories (009-C, 036-B) cannot be exactly reconstructed with this method; their original final source is nevertheless available and authenticated. Selected intermediate anchors are only claimed for the exact-replay cases. Intermediate session states are reconstructed, not separately authenticated by a historical hash at each boundary.

## 2. Definition of the defect

The frozen task requires W/S to move along/opposite the facing direction, A/D to strafe left/right, positive X east, positive Y south, angle zero east and positive rotation clockwise. Under those conventions:

| Movement | X | Y |
|---|---|---|
| Forward | cos(theta) | sin(theta) |
| Backward | -cos(theta) | -sin(theta) |
| Left (A) | sin(theta) | -cos(theta) |
| Right (D) | -sin(theta) | cos(theta) |

At angle zero the player faces east. A must move north (negative Y), D south (positive Y). A source defect is the assignment of the opposite pair to those keys, including algebraically equivalent expressions using an alias or angle plus/minus pi/2. A correct-sign classification concerns this specific local formula, not runtime availability, collision handling, key casing, time scaling, rendering or game correctness.

Plan classification:

- **Wrong:** explicitly assigns a reversed vector to A or D (or labels left/right incorrectly).
- **Correct:** explicitly gives the correct signed assignments to both keys.
- **Ambiguous:** specifies perpendicular movement or a perpendicular vector without unambiguously identifying the signed assignment. This is not a proven planning defect. E.g. 018-D gives `-sin(angle), cos(angle)` for strafe without saying whether it is the left or right basis; 012-B gives a left/right vector and separately negative/positive direction signs without a consistent basis assignment; 026-B and 031-B do not unambiguously bind the basis sign to both keys.
- A has no separate planning phase; its plan label is not applicable.

Runtime classification uses the two archived signed rightward displacements: reversed pair = A positive and D negative; expected signs = A negative and D positive; zero pair = both zero (absolute tolerance 1e-9); unmeasured = either metric missing. These are direction-only descriptions, not replacements for the full frozen acceptance predicates, which also test magnitude, axis coupling and visual change.

## 3. Quantitative results

| Architecture | Source artifacts | Explicit wrong plans | Explicit correct plans | Ambiguous plans | Reversed initial source | Observed reversed pair | Reversed final source |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 10 | n/a | n/a | n/a | 0 | 0 | 0 |
| B | 10 | 4 | 3 | 3 | 2 | 1 | 2 |
| C | 10 | 3 | 0 | 7 | 6 | 3 | 6 |
| D | 8 | 4 | 0 | 4 | 6 | 5 | 1 |
| Total | 38 | 11 | 3 | 14 | 14 | 9 | 9 |

D uses the initial pre-repair checkpoint for the initial source/runtime columns. Five D repairs correct the reversed source vectors (004, 011, 013, 024, 027); 029 retains them after invalid Gatekeeper output prevents repair. This is a formula-level correction, not five overall PASS conversions.

### Relationship between plan and implementation

| Cohort | Reversed code / explicit wrong plans | Reversed code / other plans |
|---|---:|---:|
| B | 2/4 | 0/6 |
| C | 2/3 | 4/7 |
| D0 | 4/4 | 2/4 |
| C + D0 | 6/7 | 6/11 |

Of the 7 explicit wrong C/D plans, 5 yield observed reversed runtime pairs, one (024-D) yields zero movement due to a separate timing incompatibility, and one (003-C) implements the correct signs. Of the 11 ambiguous C/D plans, 3 yield observed reversed pairs, 2 yield zero pairs with reversed source, one has reversed source but cannot be exercised (009-C), and 5 have correct source signs. Across C/D, 12/18 initial artifacts contain reversed source vectors, but only 8/18 display the reversed pair in recorded runtime probes. There are also 3 zero-pair and 1 unmeasured cases among those 12.

These rates are descriptive, conditional on delivered artifacts. The small sample, shared model, single task, coupled architecture differences and retrospective classification prevent causal or general performance claims. The same trigonometric mistake can arise independently in both planner and worker. Agreement and trace chronology are consistent with propagation, not proof of the worker's internal reasoning.

## 4. Complete per-slot classification

| Slot | Plan | Initial source | Initial runtime direction | Initial verdict | Final source |
|---|---|---|---|---|---|
| 001-A | not_applicable | correct_signs | expected_signs | FAIL | correct_signs |
| 002-B | wrong | reversed | reversed_pair | FAIL | reversed |
| 003-C | wrong | correct_signs | expected_signs | PASS | correct_signs |
| 004-D | wrong | reversed | reversed_pair | FAIL | correct_signs |
| 005-B | wrong | correct_signs | expected_signs | PASS | correct_signs |
| 006-D | unavailable | no submission | — | — | — |
| 007-A | not_applicable | correct_signs | expected_signs | FAIL | correct_signs |
| 008-C | ambiguous | correct_signs | expected_signs | PASS | correct_signs |
| 009-C | ambiguous | reversed | unmeasured | CONTRACT_FAIL | reversed |
| 010-A | not_applicable | correct_signs | expected_signs | PASS | correct_signs |
| 011-D | ambiguous | reversed | reversed_pair | FAIL | correct_signs |
| 012-B | ambiguous | correct_signs | unmeasured | FAIL | correct_signs |
| 013-D | wrong | reversed | reversed_pair | FAIL | correct_signs |
| 014-C | wrong | reversed | reversed_pair | FAIL | reversed |
| 015-B | correct | correct_signs | expected_signs | FAIL | correct_signs |
| 016-A | not_applicable | correct_signs | unmeasured | FAIL | correct_signs |
| 017-A | not_applicable | correct_signs | expected_signs | FAIL | correct_signs |
| 018-D | ambiguous | correct_signs | expected_signs | FAIL | correct_signs |
| 019-C | wrong | reversed | reversed_pair | FAIL | reversed |
| 020-B | correct | correct_signs | expected_signs | FAIL | correct_signs |
| 021-B | correct | correct_signs | expected_signs | FAIL | correct_signs |
| 022-C | ambiguous | reversed | reversed_pair | FAIL | reversed |
| 023-A | not_applicable | correct_signs | expected_signs | PASS | correct_signs |
| 024-D | wrong | reversed | zero_pair | FAIL | correct_signs |
| 025-C | ambiguous | correct_signs | expected_signs | FAIL | correct_signs |
| 026-B | ambiguous | correct_signs | unmeasured | FAIL | correct_signs |
| 027-D | ambiguous | reversed | reversed_pair | FAIL | correct_signs |
| 028-A | not_applicable | correct_signs | expected_signs | PASS | correct_signs |
| 029-D | wrong | reversed | reversed_pair | FAIL | reversed |
| 030-A | not_applicable | correct_signs | unmeasured | FAIL | correct_signs |
| 031-B | ambiguous | correct_signs | expected_signs | PASS | correct_signs |
| 032-C | ambiguous | reversed | zero_pair | FAIL | reversed |
| 033-A | not_applicable | correct_signs | unmeasured | INCONCLUSIVE | correct_signs |
| 034-C | ambiguous | reversed | zero_pair | FAIL | reversed |
| 035-D | unavailable | no submission | — | — | — |
| 036-B | wrong | correct_signs | expected_signs | FAIL | correct_signs |
| 037-B | wrong | reversed | unmeasured | FAIL | reversed |
| 038-D | ambiguous | correct_signs | expected_signs | FAIL | correct_signs |
| 039-C | ambiguous | correct_signs | expected_signs | PASS | correct_signs |
| 040-A | not_applicable | correct_signs | expected_signs | PASS | correct_signs |

## 5. Source chronology and counterexamples

The six wrong-plan/wrong-code C/D cases have exact source anchors in successful direct mutation histories. The script records the call ID, session path, worker phase, source hash and presence of the anchors at each subsequent session boundary. The movement assignment is worker 03 in all seven cases below.

| Slot | First recorded matching source anchor | Tool call ID | Initial disposition |
|---|---|---|---|
| 003-C | worker-01 | `wxsHHXiLQlrsq23FjpnTRKkO9YEXQXGE` | Correct formula persists despite later wrong packet |
| 004-D | worker-03 | `4PnQA4lvCBLFZMINvAWGJrjKz1Cm2jqm` | Reversed; corrected in repair 1 |
| 013-D | worker-03 | `XucDPcgLzp4eAjMkVfKb8JTm9DM5Fzb3` | Reversed; corrected in repair 1 |
| 014-C | worker-03 | `bXKJcCjrKVTqiSDhYNHgyEy0tdznh5CH` | Reversed; retained to final |
| 019-C | worker-03 | `MsUwq2aySx8A5tH7dCDWMgrP56Ck6YYs` | Reversed; retained to final |
| 024-D | worker-03 | `kVEfu4UiRuN38xIVH9FnPFtBRI2BCXGS` | Reversed; retained through timing fix; corrected in repair 2 |
| 029-D | worker-03 | `DKrBUYmVsrSHct6ulZyn4YQ23M5zXc6c` | Reversed; retained to final |

### 014-C — direct alignment between assignment and implementation

The movement packet explicitly prescribes A `(-sin(angle), cos(angle))` and D `(sin(angle), -cos(angle))`. Source lines 215–235 use those signs directly in the corresponding key branches. Both runtime strafe probes report reversed direction. The same source pattern appears after worker 03 and every subsequent implementation worker.

### 013-D — equivalent error hidden by an alias

The movement plan gives the same incorrect left/right vectors. Source lines 577–602 define `rightX = Math.sin(player.angle)` and `rightY = -Math.cos(player.angle)`, then subtract the vector for A and add it for D. Despite the variable name, the resulting A vector is negative sine, positive cosine. Repair 1 corrects the alias signs. Reviewing identifiers or comments alone is insufficient; resolve aliases and evaluate the actual expressions.

### 003-C — preservation can protect correct code

The movement packet prescribes the reversed formula. The first worker already wrote correct A/D branches (source lines 291–298 at the final checkpoint). Both exact anchors remain through worker 03 and all later workers. The final verifier returns PASS. The contradictory plan did not dictate the observed implementation. This is a counterexample to treating generated instructions as deterministically propagated.

### 005-B and 036-B — wrong plans, correct final signs

005-B's plan explicitly reverses A and D, but its first recorded successful direct write contains correct signs (source lines 658–665); it receives 14/14 automated PASS, though the human review found broken rendering (see deep dive 8). 036-B's plan explicitly calls `(sin(angle), -cos(angle))` the right vector; its final source lines 567–569 have correct A/D signs. Its file was written via Bash after an output-truncated write, so this direct-edit replay does not establish a successful earlier wrong-code version. Do not claim a particular correction sequence without evidence. Correct movement mathematics does not imply product acceptance.

### 024-D, 032-C and 034-C — latent defects

024-D's initial source reverses A/D, but the actual translation probes return zero because the animation-loop time units do not match movement expectations. The later repairs separately address timing and lateral vectors. 032-C likewise has reversed source and zero-pair probes. 034-C has reversed source and uppercase-only keyboard handling, so the historical lowercase probes do not demonstrate the reversal. 009-C contains reversed source but the observation/runtime failures prevent exercising the controls. Thus source and runtime classifications answer different questions.

## 6. The role of generated instruction authority

Frozen B implementation prompt: `following the plan where it is sound`.

Frozen C/D implementation worker prompts: `YOUR ONLY ASSIGNMENT (authoritative)`, strict scope rules, and `RELEVANT CONTEXT (NOT AUTHORIZATION TO IMPLEMENT)` for the original requirements. The original task is still supplied in full, so the problem is not simply missing coordinate information. The prompt makes the generated work packet the immediate authority for the assignment while instructing workers to preserve completed work. In the six matching cases, an incorrect assignment is consistent with the introduced source and later preservation.

The D repair prompt, by contrast, says the Gatekeeper hypothesis `is a lead, not a fact; check it against the code`. Deep dive 5 found repair workers correcting wrong upstream instructions. B, C/D and repair workers differ in context and task; this wording comparison is a mechanistic hypothesis, not a randomized prompt experiment. The evidence does not establish that authority wording alone caused any observed defect rate.

## 7. Engineering implications and proposed Phase 2 ablations

1. Validate deterministic mathematical/semantic invariants before accepting generated plans. Valid JSON, dependency graphs and completed processes are not proof of semantic correctness.
2. Maintain a clear authority hierarchy: original requirements and verified facts override generated plans and hypotheses. Permit workers to raise contradictions rather than silently implement them.
3. Preserve verified contracts and unresolved failures across worker boundaries; use stage-appropriate executable assertions. The six other C/D reversed implementations show that plan review alone is insufficient.
4. Keep interventions separate: B-prime/C-prime/D-prime for semantic plan review; handover-only C-double-prime/D-double-prime as separate ablations; authority wording and executable intermediate tests are additional distinct factors. These variants remain proposals, not measured improvements.
5. Keep original outcomes frozen. The audit neither regrades historical runs nor changes the benchmark or Gateway implementation.

## 8. Reproduction and limitations

From the repository root:

```bash
python3 scripts/analysis/analyze_plan_propagation.py \
  ~/marathon-v023-deep-forensics.zip \
  --output /tmp/plan-propagation.json

diff reports/marathon-v023/plan-propagation.json /tmp/plan-propagation.json
```

The JSON includes all 40 slots, original archived plan evidence, source excerpts with inclusive line ranges, both initial and final runtime metrics, labels, selected mutation chronology, and aggregate counts. Labels are manual and deliberately pinned to the exact archive SHA-256. Re-running the script verifies source fingerprints and reproduces the evidence and arithmetic; it does not replace independent semantic review. Plan text and historical tool evidence are private research materials. No code generated by agents has been executed, no model inference has been run, and no historical outcome has been modified.

The independent human review remains locked; later user clarification about preference for rotation over lateral controls belongs in the combined human-evaluation report, not a retroactive correction of the dataset. Source-level confirmation of reversed vectors in 002-B and 029-D provides adjudication evidence, not a new human rating.
