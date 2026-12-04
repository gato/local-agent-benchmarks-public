# Deep dive 9 — Worker stopping behavior

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


## Scope and evidence

Retrospective audit of marathon v023, frozen revision `4aa67587215c5d31f8136211a09a1a2d1030e3e3`. The accompanying `analyze_worker_stopping.py` reads the original deep forensic ZIP and locked joined human-review JSON. It checks the archive fingerprint, nine frozen repository source fingerprints, 40 evaluation records, final artifact fingerprints against the human inventory, and the frozen revision. It uses `message_end` and lifecycle events from 205 phase streams, not archived reasoning text. There are 195 session histories because the ten B planning and implementation pairs share sessions. No archived commands or generated applications are executed.

## Termination versus acceptance

| Phase | Count | Completed with stop | Timeout |
|---|---:|---:|---:|
| Planning | 30 | 30 | 0 |
| A/B implementation | 20 | 20 | 0 |
| C/D workers | 130 | 130 | 0 |
| Gatekeeper | 15 | 15 | 0 |
| Repair | 10 | 7 | 3 |
| Total | 205 | 202 | 3 |

All 202 completed phases have an agent_end event and final assistant stop reason `stop`. The three timeout phases have last recorded assistant stop reason `toolUse`, not a completed final response. A process completion is not a behavioral test result. Two invalid D planner graphs and one invalid D Gatekeeper response demonstrate that a normally terminating model phase can also fail orchestration validation.

All 150 implementation phases completed before their deadlines. The minimum spare worker allocation in C/D is 324,722 ms (029-D worker-08). Median phase budget consumption: A 7.36%, B 6.66%, C 9.42%, D 11.57%; B uses the approximate remaining shared budget after recorded planning duration, C/D the recorded worker allocation. The allocations differ, so these percentages are descriptive, not a direct efficiency comparison. Minimum remaining global budget among the 34 normally completed runs is 2,150,557 ms (35m 50.557s). This rules out observed implementation timeouts, not all possible budget effects or model awareness of deadlines.

Frozen `scripts/run-baseline-c.mjs` and `scripts/run-baseline-d.mjs` instruct workers to stop when doneWhen is satisfied. Their worker-loop checks require status completed, one fresh session and a nonempty workspace. The status derives from process exit code (with separate launch-error and timeout handling). There is no independent per-packet doneWhen evaluation in these loops. The workspace may already contain files from earlier packets. This is sequential task execution with natural-language completion conditions, not independently enforced incremental acceptance. D subsequently runs diagnostic and repair cycles; the independent final evaluator is separate in every arm.

| Run lifecycle | PASS | FAIL | CONTRACT_FAIL | INCONCLUSIVE | NO_SUBMISSION |
|---|---:|---:|---:|---:|---:|
| completed | 11 | 21 | 1 | 1 | 0 |
| failed | 0 | 1 | 0 | 0 | 2 |
| timeout | 0 | 3 | 0 | 0 | 0 |

Human playable: completed 21/34, failed 1/3 (two missing), timeout 3/3. These are final artifact assessments, not evidence that a timed-out repair improved playability.

## Completion claims

The classifier uses a deliberately narrow case-insensitive regular expression on the final assistant text: an `all` clause followed by a check/validation/verification/requirement/acceptance-criteria word and a pass/verified/met/satisfied word on the same sentence fragment. It is not exhaustive semantic annotation or a confidence score. JSON retains the exact terminal text and response IDs for inspection. D claims are compared to diagnostic-00, not the post-repair final verdict; A/B/C use independent final evaluation. There are 38 final implementation responses, of which 19 match. Nine initial implementations achieve PASS overall (4 A, 2 B, 3 C, 0 D); two additional D passes are obtained after repair.

| Arm | Matched claims | Initial PASS among matches | Other initial verdict among matches |
|---|---:|---:|---:|
| A | 6 | 3 | 3 |
| B | 3 | 1 | 2 |
| C | 6 | 1 | 5 |
| D | 4 | 0 | 4 |
| Total | 19 | 5 | 14 |

Other initial verdicts among claims: 12 FAIL, 1 CONTRACT_FAIL, 1 INCONCLUSIVE. Seven matched claims correspond to final human-unplayable artifacts; twelve to playable artifacts. These are claim/outcome discrepancies, not a false-positive rate: local checks can be valid within their scope, and D's human outcome is measured after repair. The unmatched 19 implementations include four initial PASS and fifteen FAIL.

## Evidence after mutation

A successful direct edit/write is an operational proxy, not necessarily a change to the final application. Bash commands can change files and are not classified as direct mutations. Among the 130 fresh implementation workers, 129 made a successful direct edit/write; 117 of those subsequently invoked Bash, 12 did not. One final integration worker (024-D) made no successful direct mutation. All 20 A/B implementation phases invoked Bash after their last successful direct mutation. Seven completed D repairs and one timed-out repair made direct mutations; none subsequently invoked Bash. D's diagnostic rerun is external to the repair session, and occurs for completed repairs. These counts do not establish that Bash commands tested the application, nor that workers without Bash did no verification. They show why last-tool success or tool volume is inadequate as a stopping criterion.

Only one fresh implementation worker has an explicitly failing final tool result: 024-D worker-01. It ended normally and its final text explains the error as expected in a mocked Node canvas environment. This may be a reasonable explanation of that particular mock failure, not proof of actual browser behavior. All final implementation phases had a non-error last tool result (where present). This cannot establish that the engineering objective was satisfied.

## Cross-investigation cases

**009-C:** final worker reports `All checks pass` and claims the complete gameplay loop verified. Deep dive 4 documents the earlier caught `input.justPressed is not a function` defect and inadequate browser error predicate. The independent final verdict is CONTRACT_FAIL, with the same application TypeError and a missing public observation binding (deep dive 8). Human playability is no. The recorded error must remain an unresolved obligation until evidence shows it is corrected; a weaker subsequent check cannot clear it. Earlier per-worker correctness cannot be inferred solely from the final outcome.

**024-D:** final worker spent 733,156 ms, with 1,124,535 ms of its allocation remaining, no retained direct source modification, and reported 63/63 acceptance checks. Deep dive 4 records actual 59/63 output (call `laGxkxjgKQMex1uPFtD91Iu3C1auv7af`), with four failures dismissed in the terminal response. The production millisecond/second mismatch and reversed strafe vectors were established by the repair history; diagnostic-00 was 10/14, then 11/14 and 13/14 after repairs. The worker's separate simulations did not exercise the production execution path. The final game is playable. This is evidence of insufficient completion evidence, not proof of deliberate deception or a general lack of model ability.

**029-D:** all implementation workers terminate normally, including final worker with 324,722 ms spare. Its initial diagnostic fails both lateral directions. The subsequent Gatekeeper phase terminates normally but its response is invalid JSON; no repair is launched. The final game is playable. Operational termination, protocol validity, technical compliance and usability must be tracked separately.

**038-D:** last implementation worker reports changes verified, after a successful direct mutation followed by nine further tool calls but no Bash. The initial backward visual-only failure leads to a repair timeout. Final game is playable. Lack of a post-edit Bash command is not proof of defect or insufficient verification by itself.

## Engineering implications (hypotheses, not demonstrated interventions)

- Distinguish process settled, protocol valid, artifact present, local objective verified, independent acceptance and user playability.
- Attach executable, stage-appropriate postconditions to work packets where possible. Do not require a complete application from a foundation packet.
- Preserve verified failures and test evidence by artifact fingerprint; invalidate relevant evidence after changes, rather than allowing a later weaker test to erase a known defect.
- Treat a missing test surface or ambiguous measurement as uncertainty, not automatic success or a mandatory source rewrite.
- Bound retries by progress and budget; keep verified checkpoints. Do not turn stricter acceptance into an unbounded repair loop.
- The strongest next experiment isolates executable completion gates from handover, modularity, and planner changes. Do not introduce them during Phase 1 or alter frozen results.

## Limitations

The audit establishes recorded termination behavior, not private model motivation. There are no independent acceptance verdicts for every intermediate packet. Final failures cannot be attributed to individual workers merely because they terminated normally. Broad claims are conservative lexical indicators and are neither exhaustive nor calibrated. Tool-call proxies do not demonstrate test quality. The existing independent verifier is itself incomplete; see OBSERVATION-INTERFACE.md. Human results remain locked and final-only. The observed data cover one model, hardware setting, task and marathon. No inference runs, application executions or changes to historical verdicts were made. The JSON includes private historical paths and response text; retain in the private research repository.
