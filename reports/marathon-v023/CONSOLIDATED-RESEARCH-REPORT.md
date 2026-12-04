# Getting More Miles per Gallon from Local LLMs

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


## Marathon v023 — Consolidated technical research report

**Status:** Phase 1 internal technical record, 30 November 2026. **Not the public article.** Historical experiment and locked review unchanged. Related-work review and publication clearance remain separate tasks.

## Abstract

This case study examines how much verified software-engineering value can be extracted from a fixed local model and hardware by varying its execution harness. Forty interleaved attempts at a self-contained browser FPS were conducted using Qwen3.6-35B-A3B on an Apple M4 Pro with 48 GB unified memory. Four policies compared continuous implementation, planning in the same session, sequential fresh-context workers, and fresh workers followed by diagnostic-driven repair. All attempts were independently evaluated against a frozen fourteen-check verifier; a single identity-blinded reviewer subsequently assessed playability and product quality. Eleven attempts achieved automated PASS, and twenty-five were rated playable. Continuous implementation achieved the greatest observed throughput under both outcome definitions: 18.44 minutes per automated PASS and 10.53 minutes per playable game. The repair policy delivered eight playable games, the highest absolute count, but required 44.60 minutes per playable game. Nine retrospective investigations identify recurring failure mechanisms: generated mathematical errors propagated into code, substantial source reacquisition without wholesale rewriting, insufficient behavioral testing, incomplete verifier predicates, ambiguous diagnostic feedback, and process-based rather than evidence-based worker completion. Two targeted repairs converted failing artifacts into independent PASS with only 221.383 seconds of combined repair-worker time. Four visual-only repair attempts consumed 60.76% of repair-worker elapsed time without net improvement in check counts. These observations motivate focused software-engineering interventions; they do not establish the benefits of interventions not yet tested, nor a general superiority of any architecture.

## 1. Research question and scope

The primary question is not whether an agent can generate a game, nor which model tops a leaderboard. It is how the surrounding engineering system converts inference into verified outcomes. The local model is the experimental laboratory; harness engineering is the subject. Time and observed token counters are proxies for resource expenditure, not energy, money, or physical inference measurements. The practical objective is to maximize delivered verified value within reasonable resource budgets, not minimize tokens regardless of outcome.

The original comparison asks whether planning, fresh context and review/repair improve end-to-end outcomes relative to continuous implementation. The retrospective analysis asks where additional execution goes and what failures it resolves. It is a single-task engineering case study; generalization across tasks, models, hardware and frontier inference is untested.

## 2. Experimental design and provenance

| Field | Frozen configuration |
|---|---|
| Experiment | doom-v0.2.2-40-run-harness-v2 (marathon-v023) |
| Execution | 23–24 November 2026; 40 interleaved slots, ten per arm |
| Host | Apple M4 Pro, 48 GB unified memory (project README) |
| Inference | Local Unsloth Desktop endpoint; exact Desktop build not recorded in manifest |
| Model | unsloth/Qwen3.6-35B-A3B-GGUF; UD-Q4_K_XL |
| Context / thinking | 65,536 tokens / off |
| Harness / Node | Pi 1.6.0 / v26.8.1 |
| Budget | 90 minutes per attempt; D reserves 30 minutes for review/repair, each repair capped at 8 minutes |
| Task | Self-contained first-person browser game, root index.html, file:// startup, no external dependencies |
| Verifier | browser-game-semantic v0.2.3; 14 checks |
| Frozen revision | `4aa67587215c5d31f8136211a09a1a2d1030e3e3` |
| Prompt SHA-256 | `eaba7d503174b09323eae9e36847c3269aeaa635a56698f5a3473d4bd92a083d` (manifest prompt identity; raw source file hash recorded separately) |
| Human review lock | 2026-11-29T18:59:30.867130+00:00 |

The scored prompt is the detailed frozen task, not the earlier one-line exploratory game-generation prompt. The earlier aborted v022 exposed a runner bug that treated valid negative diagnostic exit codes as infrastructure errors. It was superseded and is not pooled with v023. The interleaved schedule reduces ordering confounds but is not claimed to be a randomized controlled assignment. Seeds and exact backend build/cache state are not established by the retained manifest.

### 2.1 Execution policies

| Arm | Policy | Key distinction |
|---|---|---|
| A | Continuous coding session | Whole-task ownership; no mandatory external planner |
| B | Planning followed by implementation in same session | Explicit plan, retained conversation |
| C | No-tool planner, sequential fresh coding workers | Shared files, current packet and step titles; no previous conversation or cumulative verified handover |
| D | C-like initial generation plus diagnostic/Gatekeeper/repair | No-tool reviewer, up to two bounded repairs and external diagnostic rechecks |

A/B can use ordinary development tools. C/D plans must pass structural validation. C/D workers receive natural-language `doneWhen` criteria; the runner enforces process completion, session freshness and nonempty workspace, not independent per-packet behavioral postconditions. These are bundled policy comparisons, not isolated causal ablations. D's initial worker allocation differs from C's because of reserved review time. None of the 150 implementation phases timed out, so observed deadline exhaustion cannot explain their implementation failures. D0 is D's pre-repair checkpoint, not a fifth independently assigned arm.

### 2.2 Outcome definitions

- **Delivery:** application artifact exists; missing submissions count against end-to-end yield.
- **Automated PASS:** all fourteen frozen checks pass. Distinguish FAIL, CONTRACT_FAIL, INCONCLUSIVE and NO_SUBMISSION. A pass establishes the checked predicates, not complete specification correctness.
- **End-to-end PASS:** automated PASS plus successful orchestration; all eleven observed passes also satisfy this condition.
- **Human playability:** practical yes/no/unknown assessment, separate from checklist compliance.
- **Quality:** weighted 0–4 ratings, functional 60 plus product 40; incomplete subtotals are null, not imputed zeros.
- **Execution cost:** archived `evaluation.json` `agentDurationMs` summed across all ten attempts per arm, excluding independent final evaluation. Launcher summary durations total 4.706 seconds more across the marathon; use evaluation records consistently. Observed output tokens are session-history counters, not physical compute or energy. Event streams overlap those histories and are not added a second time.

The human review uses anonymous copies, randomized order and four hidden repeats. Four repeats are excluded from primary comparisons; two missing submissions remain in the attempted denominator. Human checklist items are proxies rather than exact replicas of automated console, telemetry and visual checks. The review uses a synthetic HTTP origin and 1280×720 viewport, versus file:// and 960×600 in automated verification. The reviewer had previously seen some aggregate results. The lock protects the recorded review against accidental modification, not a proof of complete blinding.

## 3. Primary results

| Arm | Attempts | Delivered | PASS | FAIL | CONTRACT_FAIL | INCONCLUSIVE | Missing | Playable | Agent min |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 10 | 10 | 4 | 5 | 0 | 1 | 0 | 7 | 73.74 |
| B | 10 | 10 | 2 | 8 | 0 | 0 | 0 | 4 | 99.59 |
| C | 10 | 10 | 3 | 6 | 1 | 0 | 0 | 6 | 361.46 |
| D | 10 | 8 | 2 | 6 | 0 | 0 | 2 | 8 | 356.77 |
| Total | 40 | 38 | 11 | 25 | 1 | 1 | 2 | 25 | 891.57 |

There were zero final evaluation infrastructure errors. This does not imply the measurement predicates were complete. D has eight playable out of ten attempted, and eight out of eight delivered; the distinction must be preserved.

| Arm | Minutes/PASS | Minutes/playable | Playable/hour | Observed output tokens | Output tokens/PASS |
|---|---:|---:|---:|---:|---:|
| A | 18.44 | 10.53 | 5.70 | 194,223 | 48,556 |
| B | 49.80 | 24.90 | 2.41 | 232,396 | 116,198 |
| C | 120.49 | 60.24 | 1.00 | 825,637 | 275,212 |
| D | 178.39 | 44.60 | 1.35 | 794,715 | 397,358 |

A delivered 2.36× B, 5.72× C and 4.23× D's playable-game throughput in this sample. Its verified throughput also leads. D yielded one more playable game than A, not a demonstrated statistically reliable superiority in playability. The throughput ratios include failed attempts and are sample aggregates, not guaranteed rates or estimates of monetary savings. The ten attempts per arm do not support sweeping rankings.

### 3.1 Subjective quality

| Arm | Complete scorecards | Mean composite /100 | Median composite | Mean among playable | Playable quality points/hour |
|---|---:|---:|---:|---:|---:|
| A | 10 | 34.13 | 41.88 | 44.29 | 252.23 |
| B | 9 | 29.86 | 43.75 | 45.00 | 108.44 |
| C | 10 | 37.00 | 40.63 | 46.67 | 46.48 |
| D | 8 | 41.41 | 40.00 | 41.41 | 55.71 |

D has the greatest available-scorecard mean; C has the greatest playable-only mean. Both are conditional comparisons and are susceptible to selection effects. No composite score exceeds 55. The exploratory quality-points/hour measure sums playable scores only and divides by all execution hours; it does not impute missing quality ratings. Its cardinal interpretation is a stronger assumption than the simple playable throughput metric, which remains primary.

### 3.2 Automated versus human outcomes

| Automated verdict | Playable | Unplayable | Unknown |
|---|---:|---:|---:|
| PASS | 10 | 1 | 0 |
| FAIL | 15 | 10 | 0 |
| CONTRACT_FAIL | 0 | 1 | 0 |
| INCONCLUSIVE | 0 | 1 | 0 |
| NO_SUBMISSION | 0 | 0 | 2 |

Across 38 artifacts × 14 items, 450 of 532 pairs are definitive: 387 jointly positive, 23 jointly negative, 26 auto-negative/human-positive, 14 auto-positive/human-negative. Agreement is 410/450 (91.11%), not verifier accuracy. The remaining 82 are unknown or inconclusive. The pairs are clustered within games and dominated by positive checks. Backward movement alone accounts for 13 disagreements; movement/turning total 29 of 40. Four repeated games yield 4/4 playability agreement, 54/56 checklist agreement, 29/36 exact quality-item agreement and mean absolute composite difference 3.4375/100. Two repeats were only one and three queue positions apart. This measures limited within-reviewer consistency, not inter-rater reliability.

After unblinding, the reviewer disclosed normally using forward movement and turning instead of strafing. Source inspection and runtime records confirm reversed strafing in 002-B and 029-D despite positive human direction ratings. The other auto-negative/human-positive strafe pairs involve 020-B's visual failure and 034-C's uppercase-only input. This clarification is post-lock and does not change ratings. It is not proof that all other human judgments are correct.

## 4. Failure landscape and nine forensic investigations

### 4.1 Requirements-level failures

Sixteen of forty final attempts fail exclusively movement requirements with other checks passing; eight of these fail only visual corroboration despite correct recorded direction predicates (001-A, 007-A, 013-D, 017-A, 018-D, 024-D, 025-C, 038-D). All eight are human-playable and have fourteen positive human checklist responses. Do not combine them with the eleven passes to report a revised success rate. D0 has zero passes among eight delivered artifacts, and every failed requirement in those initial diagnostics concerns movement. C has three passes in ten. C versus D0 is not a controlled comparison of an identical generation; stochastic variation, policy labels and budget differences remain possible. D's repair effect on its own artifacts is a more direct observation than D versus C.

### 4.2 Deep dive 1: Plan-to-code propagation

The task fixes X east, Y south, angle zero east and clockwise positive. Forward = (cos θ, sin θ); left = (sin θ, −cos θ); right = (−sin θ, cos θ). Reversing the lateral vectors is a simple, deterministic mathematical defect.

| Arm | Explicit wrong plans | Ambiguous plans | Correct plans | Reversed initial source | Observed reversed pair initially | Reversed final source |
|---|---:|---:|---:|---:|---:|---:|
| A | — | — | — | 0/10 | 0 | 0 |
| B | 4 | 3 | 3 | 2/10 | 1 | 2 |
| C | 3 | 7 | 0 | 6/10 | 3 | 6 |
| D0 | 4 | 4 | 0 | 6/8 | 5 | 1 (after repair) |

Six of seven explicitly wrong C/D plans yield reversed code; six of eleven ambiguous plans also yield reversed code. In all six matching wrong-plan cases the defective pattern first appears in worker 03 and persists through implementation. This supports propagation, without proving a model's internal reasoning or isolating instruction wording. 003-C is a counterexample: its foundation implements the correct signs and later preserves them despite wrong planner instructions. Initial source defects (14/38 overall) and observed reversed pairs (9/38) are distinct because other faults can prevent exercising movement. Final reversed source count is 9/38 after five D corrections. Plan review cannot alone prevent independently introduced defects. Evidence: [plan propagation](PLAN-TO-CODE-PROPAGATION.md), manually classified plans/source and reconstructed trace chronology.

### 4.3 Deep dive 2: Requirements coverage and product scope

The verifier directly checks a bounded subset of the task. Wall collision, visible HUD presence, weapon feedback, full victory/defeat/restart lifecycle and complete enemy elimination are not fully established. A check for one starting enemy defeated is not a full gameplay-loop test. Initial menu presence is not required by the start predicate. All 20 A/B artifacts initialize multiple enemies, versus two of 18 C/D; 16 C/D initialize one, which satisfies the minimum specification. Combat telemetry supports the pattern (14/14 A/B available start snapshots multiple, 2/17 C/D multiple). Human observations identify fourteen single-enemy games, all C/D, with unknown observations retained. All 18 valid C/D plans mention collision, defeat, restart and at least one enemy. Scope differences are compatible with narrow packet ownership or prompt wording, but the mechanism is not isolated. Additional enemies are not necessarily higher quality. Evidence: [requirements coverage](REQUIREMENTS-COVERAGE.md), static inspection plus archived metrics.

### 4.4 Deep dive 3: Static complexity

| Median metric | A | B | C | D |
|---|---:|---:|---:|---:|
| JavaScript bytes | 24,853 | 27,015.5 | 39,353 | 36,253.5 |
| Comment bytes | 2,321 | 4,586.5 | 11,223 | 9,977.5 |
| Lexical parser tokens | 6,771 | 6,490 | 7,137 | 6,847 |
| AST nodes | 5,153 | 4,809 | 5,513 | 5,411.5 |
| Decision points | 107.5 | 112.5 | 112.5 | 120 |

C's median JS is 58% larger than A's, but lexical token and AST node counts are only 5.4% and 7.0% greater. Comments account for a pronounced difference in source volume (separate medians, not an additive decomposition). Decision counts/density are similar. Pooled PASS artifacts have median maximum function decision count 18 versus 27 for non-PASS, an exploratory association. No maintainability or equivalent functionality conclusion follows. All 38 parse with Acorn; parser tokens are not inference tokens. Evidence: [static complexity](STATIC-COMPLEXITY-POST-LOCK.md).

### 4.5 Deep dive 4: Test validity

All 38 final artifacts parse, yet 27 are non-PASS, and 24 of those have earlier positive syntax-output markers. C/D have 158 syntax-related commands with no explicit tool error versus 25 A/B. These markers overlap and are not independent test counts. Of 39 manually reviewed Node application-execution attempts, none establishes a complete gameplay lifecycle; 25 return `isError=false` without such evidence. Five browser attempts in C provide no asserted keyboard gameplay test. Agents actively attempted to validate code, but commonly struggled with mocks and browser APIs. No separate persistent regression suite was delivered, nor was one required.

009-C discovers the genuine `input.justPressed is not a function` defect in a mock execution. A later Chrome DOM check searches for SyntaxError and ReferenceError, not the TypeError; the defect persists. 024-D's separate movement simulation supplies seconds while the production animation loop passes milliseconds; its expected lateral direction is also wrong. The recorded combined check output is 59/63, but the final summary claims 63/63. Thirty all-pass tool-output markers across 19 submissions coexist with 14 final non-PASS outcomes. This is not a false-positive rate: scopes and versions can differ. The relevant improvement is accessible behavior testing, independent expected results, and persistent negative evidence. Evidence: [test validity](TEST-VALIDITY.md).

### 4.6 Deep dive 5: Repair precision and cost

D executes 10 repairs across seven slots; seven complete and three time out. Fifteen diagnostic checkpoints and eight final artifacts reconstruct to their archived fingerprints. Two repairs (011-D and 027-D) convert 12/14 to 14/14 and independently PASS, correcting lateral vectors. Seven completed diagnostic transitions contain 12 FAIL→PASS and two PASS→FAIL changes, net +10 check states, not distinct defect counts. Both regressions occur in 004-D.

| Activity | Elapsed seconds | Observed output tokens |
|---|---:|---:|
| All repair workers | 2,649.776 | 84,666 |
| Completed repairs | 1,209.720 | 43,188 |
| Timed-out repairs | 1,440.056 | 41,478 |
| Successful PASS conversions (subset) | 221.383 | 6,870 |
| Visual-only targets (subset) | 1,609.902 | 47,591 |
| Gatekeeper phases | 254.916 | — |
| Diagnostic phases | 194.321 | — |

Full diagnostic/repair/review phases total 3,099.013 s, 14.48% of D execution. Four visual-only targets consume 60.76% of repair-worker elapsed time, produce no net check-count improvement, and end with playable artifacts. This does not establish that the initial versions were playable or the repairs entirely unnecessary. 004-D's forward visual ratio changes from 3.5807% to 3.4505% after lateral correction, about two sampled pixels; subsequent spawn/FOV changes fix forward and introduce cross-axis strafe failure. 018-D increases speed from 3 to 5 but final backward visual ratio stays 0.5859%; it times out. 024-D corrects milliseconds to seconds in one line and lateral vectors in two lines, improving 10→11→13.

Five of six coordinate-related Gatekeeper requests prescribe incorrect lateral mathematics, while the workers correct the actual defect or discover the time-unit mismatch. Gatekeeper receives a diagnostic summary without source access or tools, not full numerical metrics. Fifteen calls yield ten repair requests, two accepts, two stops and one invalid JSON. Acceptance and exhausted budgets are deterministic under current policy. The repairs demonstrate local improvement; no randomized repair/no-repair study establishes net causal lift or human-quality change. Evidence: [repair precision](REPAIR-PRECISION.md), [D forensics](D-FORENSIC-REPORT.md).

### 4.7 Deep dive 6: Implementation churn and context reacquisition

Direct successful write/edit replay reproduces 36/38 final artifacts exactly; 009-C and 036-B are excluded from line churn (unmatched edits and a Bash heredoc). All 15 D diagnostic checkpoints match. Line changes include comments and formatting. Retained source does not establish correctness or semantic equivalence.

| Metric | A | B | C | D |
|---|---:|---:|---:|---:|
| Removed lines / final lines (aggregate exact cohort) | 9.20% | 15.59% | 5.28% | 5.71% |
| Median per-artifact removal ratio | 0.054% | 0% | 5.96% | 4.99% |
| Direct HTML read bytes (all sessions) | 46,226 | 110,823 | 2,259,774 | 2,262,977 |
| Successful direct HTML reads | 13 | 23 | 330 | 269 |

C/D retain 98.65% of incoming line occurrences at 107 later reconstructed worker boundaries. Two full rewrites (010-A and 026-B) dominate aggregate A/B removal. The fresh workers are not generally rebuilding the application. Instead 111 later mutating workers all inspect existing source before the first successful direct mutation, receiving 2.97 MB in those prefixes. Only 7.16% of C/D's 4.52 MB total returned HTML text exactly duplicates earlier session results; evolving source need not have identical bytes. Source-read bytes are not backend tokens or attributable compute time. Final worker medians rise to 7.04/8.47 minutes for C/D from 1.60/1.57 for foundations. Eighteen final workers consume 141.36 minutes, including new functionality, not exclusively integration overhead. 024-D's final worker spends 12m13s and 28,401 observed output tokens with no retained source change, followed by 10/14 diagnostic. The problem is insufficient verification, not zero change itself. Evidence: [implementation churn](IMPLEMENTATION-CHURN.md).

### 4.8 Deep dive 7: Tool error recovery

Across 195 histories, 1,976 tool calls all match results; 84 explicit errors (4.25%). Rates A/B/C/D: 5.88/4.95/3.36/4.99%. Bash (55) and edit (24) dominate. 79/84 errors are followed by same-tool success within the session; this is a recovery proxy, not resolution of the original objective. Two output-limit failures reject 32,768 generated output tokens before the intended mutations execute. Failed exact-match edits precede two large rewrites, without establishing causation. Immediately following assistant messages total 58,001 observed output tokens and ~25 minutes; surrounding activity includes useful work and cannot be equated to avoidable overhead. C's low explicit error rate despite high cost argues against failure frequency as the primary explanation. A successful process can conceal a failed assertion, as 009-C demonstrates. Evidence: [tool recovery](TOOL-ERROR-RECOVERY.md).

### 4.9 Deep dive 8: Observation interface and verifier validity

36/38 artifacts expose an initially valid snapshot. The verifier combines application-reported state with independent pixel sampling. All 186 complete control probes reproduce their recorded numerical decision: 151 satisfy both direction and visual criteria, 16 direction only, 11 visual only, eight neither. Direction and pixel change are complementary but neither proves causal rendering correctness. The fixed 3.5% threshold is 54 of 1,536 sampled pixels. Removing it in post-hoc metric replay would increase overall pass count to 19, but would also pass five previously failing controls in broken 020-B; do not adopt this as a new threshold or change the historical outcome.

005-B's production telemetry is genuine but ray intersections use cotangent as tangent; it passes all fourteen checks and is unplayable. The exact visual symptom has not been reproduced anew. 033-A's snapshot accesses an uninitialized enemy array before gameplay; 009-C lacks the public binding and has an independent runtime fault. 015-B reports invalid overlay metadata. Synthetic tests of frozen pure verifier functions demonstrate acceptance of negative counters, empty HUD records, translation plus unintended rotation, flat striped images and brightness-only motion. These are predicate-level counterexamples, not full exploit demonstrations. No evidence of deliberate telemetry manipulation is established. Original screenshots are absent from the archive, so numerical replay cannot independently re-evaluate the pixels. Evidence: [observation interface](OBSERVATION-INTERFACE.md).

### 4.10 Deep dive 9: Worker stopping behavior

205 execution-phase streams comprise 30 planning phases, 20 A/B implementation phases, 130 C/D implementation workers, 15 Gatekeepers and ten repairs. 202 terminate normally; three repair phases time out. All 150 implementation phases end before their allocated deadlines. Minimum remaining allocation for C/D workers is 324.722 seconds. Of 34 normally completed runs only eleven independently PASS. All three timed-out runs deliver playable final artifacts. 19 of 38 final implementation responses contain broad positive completion language; only five coincide with initial independent PASS (nine initial passes overall). This conservative lexical match is not a confidence calibration or proof of false claims in every case. The runner does not enforce per-packet `doneWhen`; negative evidence can disappear across boundaries. 009-C and 024-D exemplify this. The research therefore compares sequential execution with natural-language completion, not rigorous executable incremental SDLC. Evidence: [worker stopping](WORKER-STOPPING.md).

## 5. Cross-investigation synthesis

### 5.1 Decomposition and the cost of reacquiring context

The strongest evidence against wholesale rewriting as the main explanation is the 98.65% incoming-line retention across reconstructed C/D boundaries. Large rewrites are rare and occur principally in two A/B cases. The evidence instead documents extensive inspection of evolving source: approximately 49 times the direct HTML read volume per C or D arm compared with A, 111 later mutating workers inspecting existing files before modification, and increasing execution times as packets progress. The difference in median executable syntax size is much smaller than the difference in execution expenditure.

This supports a context-reacquisition hypothesis, not a causal decomposition of elapsed time. Some source inspection is necessary, subsequent assignments differ in complexity, and comments may be useful. No measured quantity is an estimate of the inference savings from a structured handover. The system should preserve verified shared knowledge and enable focused inspection, rather than assume that either long conversations or aggressively fresh contexts are inherently superior.

### 5.2 Instruction authority, interfaces and persistent correctness

The plan-to-code and repair evidence identifies two distinct failure paths: a wrong generated mathematical instruction preserved downstream, and a wrong implementation introduced in the absence of an explicitly wrong instruction. Correct plans and correct source are not interchangeable. In 003-C, preserving the existing correct implementation protects it against contradictory guidance; in the six matching propagation cases, preserving prior code retains the defect. Four later repair workers correct lateral vectors despite incorrect Gatekeeper advice, and another finds the actual timing mismatch instead.

The 024-D timing defect illustrates why local worker objectives need shared interface contracts: an animation loop and movement component can each appear locally reasonable while disagreeing over units. The same problem can occur in ordinary services at API, persistence and message boundaries. That broader analogy motivates an experiment; it does not demonstrate transfer beyond this game. Deterministic cardinal-direction tests and explicit time-unit conventions are cheap ways to establish these particular invariants. A plan review may identify wider design problems, but generated plan text must remain subordinate to original requirements and established evidence.

### 5.3 The feedback loop, not just the model

There are three complementary measurement layers: agent development tests, independent acceptance, and human usability assessment. Development tests often lacked real runtime feedback. Independent acceptance was reproducible but incomplete; its pixel and telemetry predicates could not prove causal rendering correctness. Human assessment detects usability defects outside the technical checks but can overlook direction errors. None should be silently substituted for another.

The 009-C case connects failed test propagation and worker stopping. A real exception is observed, a weaker test returns positive output, the source survives subsequent workers, and the final application fails. The architecture preserves the code but does not preserve the unresolved defect as an enforceable condition. The 005-B case demonstrates the opposite problem at acceptance: genuine movement telemetry and large pixel changes coexist with incorrect rendering geometry and unplayability. The 004-D case shows why a feedback system must distinguish verified semantic failures from borderline measurement results and evaluate regressions, rather than blindly chase a passing count.

### 5.4 Repair can be valuable without making the whole policy efficient

Two D artifacts move from 12/14 to 14/14 after small patches, with independent final acceptance matching the repaired source fingerprints. This is strong evidence that the actual repair mechanism can resolve localized failures. It does not show that the full D orchestration policy is better than A or C. The two missing submissions and the malformed Gatekeeper response are real orchestration failures; the three repair timeouts are genuine costs. At the same time, all eight delivered D applications are human-playable. Both strengths and costs must be retained.

The contrast between 221.383 seconds for the two successful conversion workers and 1,609.902 seconds for the four visual-only targets is an observed cost partition, not a forecast of savings. Better classification, more informative measurements, bounded retries and deterministic routing are plausible interventions. Skipping uncertain repairs may lose value, while pursuing them blindly may waste inference or introduce regressions. Intermediate human assessments and repeated diagnostics are missing, so the trade-off is not quantified here.

### 5.5 Completion must be an evidence-defined state

All implementation phases ended normally, yet only nine initial artifacts independently passed. C/D's natural-language `doneWhen` conditions were not evaluated by the worker loop. A stricter implementation could require stage-appropriate executable postconditions; a foundation packet must not be required to satisfy later product requirements. Negative evidence should survive handovers until resolved, explicitly deferred or escalated. Retry and escalation policies should remain bounded and distinguish measurement uncertainty from localized implementation faults. More elapsed time alone does not establish a path to correctness.

## 6. Claim-to-evidence register

The following register is intended to constrain the eventual article. **Measured** means recomputed from archived outcomes or traces; **classified** means source or natural-language evidence was manually interpreted; **replay** means the historical predicate or reconstructed source was checked without running a generated application; **hypothesis** means a future intervention has not been evaluated. These categories describe evidential support, not a universal confidence score.

| ID | Claim suitable for the research record | Evidence type | Primary source |
|---|---|---|---|
| R01 | A has the highest observed automated and playable throughput; D has the most playable attempts | Measured | HUMAN-EVALUATION.md; FAILURE-PROFILE.md |
| R02 | 14/38 initial artifacts have reversed source vectors; 9/38 final artifacts retain them | Classified | PLAN-TO-CODE-PROPAGATION.md |
| R03 | Six of seven wrong C/D plans correspond to wrong implementation; all six matching anchors first occur in worker 03 | Classified + replay | PLAN-TO-CODE-PROPAGATION.md |
| R04 | C/D tend toward a single-enemy implementation even though their source and execution cost are larger | Classified + measured | REQUIREMENTS-COVERAGE.md; HUMAN-EVALUATION.md; STATIC-COMPLEXITY-POST-LOCK.md |
| R05 | Static validity is not sufficient: all 38 parse, but only 11 independently pass | Measured + parse replay | TEST-VALIDITY.md; STATIC-COMPLEXITY-POST-LOCK.md |
| R06 | 009-C exposes a real exception in development and submits with it still present | Trace + classified | TEST-VALIDITY.md; WORKER-STOPPING.md |
| R07 | Two D repairs convert 12/14 to 14/14 with 221.383 seconds combined marginal worker time | Measured + replay | REPAIR-PRECISION.md; D-FORENSIC-REPORT.md |
| R08 | Four visual-only repairs consume 60.76% of D repair time without net check improvement | Measured + classified | REPAIR-PRECISION.md; OBSERVATION-INTERFACE.md |
| R09 | Fresh workers retain 98.65% of incoming line occurrences at 107 exact-replay boundaries | Replay | IMPLEMENTATION-CHURN.md |
| R10 | C and D each receive about 49 times A's direct HTML read bytes; only 7.16% of combined C/D bytes are exact earlier-session duplicates | Measured | IMPLEMENTATION-CHURN.md |
| R11 | 84/1,976 explicit tool errors; 79 followed by same-tool success, not necessarily semantic recovery | Measured | TOOL-ERROR-RECOVERY.md |
| R12 | 186 numerical control decisions replay exactly; synthetic inputs establish predicate limitations | Replay | OBSERVATION-INTERFACE.md |
| R13 | 410/450 definitive automated/human item pairs agree, with 82 other pairs retained | Measured | HUMAN-EVALUATION.md; OBSERVATION-INTERFACE.md |
| R14 | All 150 implementation phases terminate normally; no independent packet acceptance is enforced | Measured + frozen runner inspection | WORKER-STOPPING.md |
| H01 | Structured handover can reduce repeated context acquisition | Hypothesis | IMPLEMENTATION-CHURN.md |
| H02 | Stage-specific regression tests and preserved failures can improve delivered correctness | Hypothesis | TEST-VALIDITY.md; WORKER-STOPPING.md |
| H03 | Deterministic routing and better diagnostic classification can improve repair economics | Hypothesis | REPAIR-PRECISION.md; OBSERVATION-INTERFACE.md |
| H04 | Requirements-first instruction authority can reduce propagation | Hypothesis | PLAN-TO-CODE-PROPAGATION.md; REPAIR-PRECISION.md |

Do not sum counts across investigations as if independent. They repeatedly inspect the same forty attempts and, in some cases, the same source defect or tool call. In particular 009-C, 024-D and 004-D are useful cross-cutting case studies, not three separate datasets each replicated by every investigation.

## 7. Threats to validity and boundaries of interpretation

### 7.1 Internal validity

- Policies bundle prompts, session handling, decomposition and budgets. Interleaving does not isolate those mechanisms. C/D initial worker prompts and validation logic are very similar but differ in architecture labels and allocation. No observed implementation timeout does not eliminate all possible effects of budget allocation.
- D0 is not an independent randomized repair/no-repair cohort. No repeated run of the same starting artifact under alternate policies establishes comparative repair benefit. The verified checkpoint transitions demonstrate observed changes, not population-level causal effects.
- Ten trials per architecture give imprecise yield estimates. All reported rankings and ratios are descriptive. No significance claim is made. Post-hoc investigations generate hypotheses; they are not preregistered confirmatory tests.

### 7.2 Construct and measurement validity

- The verifier measures specified predicates and not all task requirements. Threshold replay is sensitivity analysis, not new acceptance. The absence of original PNGs prevents independent reanalysis of historic pixels. Synthetic predicate counterexamples do not establish actual exploit prevalence.
- Human playability, technical correctness and optional product ambition are different constructs. Reviewer knew some earlier aggregate findings, had one personal playing style, and recorded a post-lock clarification; original ratings remain immutable. Different viewport and origin may influence results. Four repeats establish limited within-rater consistency, not inter-rater reliability.
- Source labels, command markers and completion-language matches have different strengths. A syntax marker is not a test count; an error flag is not an engineering failure; a positive model summary is not acceptance; an unchanged source line is not verified behavior. Manual labels are auditable but not automatically independently reproduced.
- Elapsed execution time includes agent phases and associated harness activities, not pure model inference time. Tokens are observed accounting counters; source bytes are not tokens. No direct energy, hardware utilization or monetary cost measurement exists. Different cache reuse and model throughput are not separated. Quality-point sums assume more than ordinal ratings strictly warrant, so remain exploratory.

### 7.3 External validity

The task is a particular self-contained browser FPS with an explicit observation contract, one quantized local model, one local hardware setup and one harness. The experiment does not establish the same ranking for existing-code repair, larger repositories, distributed services, other languages, other models or frontier systems. Local inference makes the experiments accessible; the study does not claim that its mechanisms are exclusive to local models. Generalization needs evidence on additional settings, not extrapolation from architecture labels.

### 7.4 Reproducibility and security

The manifest freezes nine source files, task identity and experiment settings, but does not record every aspect of the backend build or sampling state. The trace and artifact archives are authoritative evidence for the historical case; exact stochastic reproduction of outputs is not promised. The project uses targeted repository access restrictions, not a fully isolated hostile-code sandbox. Generated code is untrusted. The human review's isolation acknowledgment and browser network restrictions are not proof of OS isolation. This consolidation reads artifacts as data and does not execute them. A public release should not distribute raw generated games, private logs, source diffs, prompts containing private data or reviewer notes without separate clearance. The original task prompt itself must remain unmodified for reproducibility.

## 8. Phase 2 candidate interventions (not validated)

The objective is to identify which responsibilities can be handled reliably through deterministic engineering and which require probabilistic model judgment. The following table is a research agenda, not an implementation commitment. Do not expand Phase 1 to run these experiments.

| Candidate | Change to isolate | Measure / guardrail |
|---|---|---|
| Reviewed plan (B′, C′, D′ candidates) | Add semantic plan review/correction only, with original requirements taking precedence | Initial defect prevalence, end-to-end outcomes, review cost; do not bundle handover changes |
| Structured handover (C″, D″ candidates) | Preserve bounded cumulative blueprint, actual file/interface contracts, decisions, test outcomes and unresolved defects; separate facts from assertions | Source read bytes, tool activity, output tokens, yield/time; preserve ability to correct previous assumptions |
| Instruction authority | Explicitly place original requirements and verified invariants above generated packet guidance | Propagation and independent-defect counts, regression outcomes |
| Accessible development tests | Sanctioned browser command, actual page errors, stage-appropriate public behavior tests | Test quality, time spent constructing mocks, defects detected before submission; independent final checks stay independent |
| Executable acceptance | Stage-specific postconditions, persistent failing regressions, bounded retries and explicit unresolved outcomes | Verified intermediate results, final yield, cost and new regressions; no full-product gate on early packets |
| Modular delivery | File-layout-neutral guidance and local scripts/styles compatible with file://; avoid unsupported module dependencies | Source inspection scope, edit sizes, output-limit failures, verified behavior; same task constraints across arms |
| Diagnostic and repair routing | Deterministically handle protocol validation, known invariants, acceptance and budgets; use model judgment for uncertain fault localization | Repair precision, check regressions, repair time and tokens; corroborate ambiguous measurement before source edits |
| Verifier negative fixtures | Tests for invalid telemetry, absent HUD, unrelated image motion and incorrect camera behavior | Measurement validity, known positive/negative fixture discrimination; no retrospective threshold tuning |

Plan semantic review and bounded handover should be separate ablations, not a combined package called “better SDLC.” The current plan-review and handover variant names are provisional, not experimental results. A future paired repair study could use existing failed checkpoints with a frozen, independently defined policy; it is not part of this phase. Broader tasks and models are needed for generalization later, not for closing the current case study.

## 9. Cross-report quantitative audit and reproduction

The consolidation includes `consolidated-audit.json` and `scripts/analysis/audit_consolidated_research.py`. The audit reads thirteen existing analysis JSONs plus the deep forensic archive. It verifies the known archive fingerprint, nine frozen source hashes, forty archived evaluation identities, per-slot verdicts and durations against human results, agreement counts, delivered-artifact denominators, tool counts, source replay totals, repair transitions and worker/session counts across reports. All 184 implemented checks passed. The human-analysis script was also rerun against the original JSON and CSV and reproduced its existing output byte-for-byte. This is a targeted cross-investigation consistency audit, not a rerun of every earlier analyzer, independent re-labeling of every source finding or verification of every prose statement.

The audit reconciles one timing-definition difference: the launcher summary uses 53,498,678 ms; independent evaluation records sum to 53,493,972 ms, 4,706 ms less. Earlier D-forensics timing figures use launcher totals, rounded by arm. The canonical consolidated tables use evaluation records, matching FAILURE-PROFILE.md and HUMAN-EVALUATION.md. The difference is immaterial to the throughput ranking, but the two definitions should not be mixed. No original data were edited.

Other denominator rules retained during consolidation:

- 40 attempts, 38 delivered artifacts, 36 exact final-source reconstructions, 18 valid C/D plans, eight initial D artifacts, seven completed repair transitions and ten repair invocations are different populations.
- 195 session histories and 205 phase event streams overlap; B planning and implementation share sessions. Count tool calls and observed output tokens from session histories, phase termination from event streams, and do not add them together.
- 16 movement-only final failures are distinct from the eight visual-only final failures; neither group is relabeled PASS. Four visual-only repair invocations are not four additional independent failures beyond the same final artifacts.
- 14 initial reversed source formulas, nine initial observed reversed pairs and nine final reversed source formulas measure different things. Do not equate initial source defects with final runtime failures.
- 450 definitive human/automatic pairs exclude 82 other pairs; duplicates are excluded from primary analyses and missing quality scores are not set to zero.

Run from the private benchmark repository root, with the original archive available:

```bash
python3 scripts/analysis/audit_consolidated_research.py \
  ~/marathon-v023-deep-forensics.zip \
  --reports reports/marathon-v023 \
  --output /tmp/consolidated-audit.json

diff reports/marathon-v023/consolidated-audit.json /tmp/consolidated-audit.json
```

The script uses Python standard library only. Its input hashes permit precise identification of which derived files were consolidated. If a local file differs, investigate the provenance rather than replacing an intentional revision to force a match. The legacy D-analysis filename is accepted under either the original or committed name. Earlier analyzer-specific reproduction commands are in each corresponding technical report. An exact rebuild of every historical derivative is a further audit task if desired; the consistency audit is not a substitute for it.

## 10. Evidence index and publication boundary

| Research record | Report | Structured result | Analysis script (under scripts/analysis/) |
|---|---|---|---|
| D initial/repair forensic attribution | D-FORENSIC-REPORT.md | d-analysis.json | analyze_marathon_d.py |
| Failure profile | FAILURE-PROFILE.md | failure-analysis.json | analyze_failures.py |
| Deep follow-up | DEEP-FORENSICS-FOLLOWUP.md | deep-followup.json | analyze_deep_followup.py |
| 1 — Plan propagation | PLAN-TO-CODE-PROPAGATION.md | plan-propagation.json | analyze_plan_propagation.py |
| 2 — Requirements | REQUIREMENTS-COVERAGE.md | requirements-coverage.json | analyze_requirements_coverage.py |
| 3 — Static complexity | STATIC-COMPLEXITY-POST-LOCK.md | static-complexity-POST-LOCK.json | analyze_static_complexity.py |
| 4 — Test validity | TEST-VALIDITY.md | test-validity.json | analyze_test_validity.py |
| 5 — Repair precision | REPAIR-PRECISION.md | repair-precision.json | analyze_repair_precision.py |
| 6 — Implementation churn | IMPLEMENTATION-CHURN.md | implementation-churn.json | analyze_implementation_churn.py |
| 7 — Tool recovery | TOOL-ERROR-RECOVERY.md | tool-error-recovery.json | analyze_tool_recovery.py |
| 8 — Observation | OBSERVATION-INTERFACE.md | observation-interface.json | analyze_observation_interface.py |
| 9 — Stopping | WORKER-STOPPING.md | worker-stopping.json | analyze_worker_stopping.py |
| Human review | HUMAN-EVALUATION.md | human-evaluation.json | analyze_human_evaluation.py |
| Consolidation | CONSOLIDATED-RESEARCH-REPORT.md | consolidated-audit.json | audit_consolidated_research.py |

The pre-review protocol is BLIND-REVIEW-RUBRIC.md and tooling is `scripts/analysis/blind_review.py`. The recovery manifest documents earlier file recovery provenance. The original private evidence archives and locked exports must remain preserved separately from Git where appropriate. Deep archive SHA-256: `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`. Locked JSON SHA-256: `215abe46e6b77e62d34756b2daf0e492d50e5a33b41adce93c5d72f3a8e81f25`. Locked CSV SHA-256: `730408fa04cfb9eba5e9c0f9e9ce1c73276cfc024859998f103afe5a9c0ca11c`.

This report is private. The public article should be a shorter practitioner narrative, emphasizing fixed-resource outcomes, evidence-supported mechanisms, and explicit limitations. The related-work review is still pending and no novelty claim relative to published literature is made here. Public repository preparation is a separate curated release with a clean history and explicit allowlist of harness, task, verifier, analysis and sanitized evidence. Preserve the frozen original prompt, use independently created assets or no generated artifacts, document withheld evidence and historical repeatability limitations, and review licensing, trademark and employer policies before publication. A disclaimer is not legal clearance. No employer endorsement or proprietary involvement is implied.

## 11. Conclusion and Phase 1 exit

Continuous implementation produced the strongest throughput in this fixed-resource case study, even under the more permissive human playability measure. Fresh workers preserved rather than repeatedly rewrote previous code, but incurred substantial additional inspection and integration activity. Localized repair produced real value, while ambiguous feedback consumed most repair-worker time without net measured improvement. The experiments distinguish a richer orchestration process from an effective software engineering process: extra planning, review and worker stages do not automatically improve the quality of evidence available to the system.

The most defensible engineering principles are to preserve verified knowledge, give original requirements precedence over generated advice, make behavioral evidence inexpensive, validate the verifier itself, preserve unresolved failures, and use deterministic decisions where the required facts are already established. These principles are grounded in the observed failure mechanisms; their quantitative benefits remain to be tested. The research does not require more exploratory inference runs before publication. Phase 1 now has a consolidated internal report and targeted cross-investigation audit; remaining work includes review of the claims and methodology, related-work review, practitioner article, curated public release and explicit closure. Recent individual report commits must be verified by the repository owner.

**Local models are our laboratory. Harness engineering is our subject.**

## Appendix A — Complete attempt-level outcomes

Derived from the archived evaluation and locked original human ratings, joined by slot. D initial verdicts are diagnostic checkpoints, whereas A/B/C initial verdicts are their independent final evaluations. Missing initial artifacts and incomplete quality ratings are shown as dashes. This table is an audit inventory, not additional observations.

| Slot | Lifecycle | Initial verdict | Final verdict | Human playable | Composite /100 | Agent minutes |
|---|---|---|---|---|---:|---:|
| 001-A | completed | FAIL | FAIL | Yes | 42.50 | 5.53 |
| 002-B | completed | FAIL | FAIL | Yes | 46.25 | 9.45 |
| 003-C | completed | PASS | PASS | Yes | 43.75 | 37.76 |
| 004-D | completed | FAIL | FAIL | Yes | 37.50 | 40.25 |
| 005-B | completed | PASS | PASS | No | 28.75 | 5.58 |
| 006-D | failed | — | NO_SUBMISSION | Unknown | — | 0.55 |
| 007-A | completed | FAIL | FAIL | Yes | 41.25 | 7.85 |
| 008-C | completed | PASS | PASS | Yes | 50.00 | 29.12 |
| 009-C | completed | CONTRACT_FAIL | CONTRACT_FAIL | No | 0.00 | 54.16 |
| 010-A | completed | PASS | PASS | Yes | 52.50 | 10.00 |
| 011-D | completed | FAIL | PASS | Yes | 42.50 | 48.34 |
| 012-B | completed | FAIL | FAIL | No | — | 5.76 |
| 013-D | timeout | FAIL | FAIL | Yes | 37.50 | 52.06 |
| 014-C | completed | FAIL | FAIL | Yes | 50.00 | 31.44 |
| 015-B | completed | FAIL | FAIL | Yes | 45.00 | 6.02 |
| 016-A | completed | FAIL | FAIL | No | 0.00 | 6.20 |
| 017-A | completed | FAIL | FAIL | Yes | 55.00 | 6.86 |
| 018-D | timeout | FAIL | FAIL | Yes | 53.75 | 46.09 |
| 019-C | completed | FAIL | FAIL | Yes | 40.00 | 45.63 |
| 020-B | completed | FAIL | FAIL | No | 6.25 | 4.52 |
| 021-B | completed | FAIL | FAIL | No | 45.00 | 7.90 |
| 022-C | completed | FAIL | FAIL | No | 35.00 | 29.31 |
| 023-A | completed | PASS | PASS | Yes | 42.50 | 6.39 |
| 024-D | completed | FAIL | FAIL | Yes | 43.75 | 46.04 |
| 025-C | completed | FAIL | FAIL | Yes | 55.00 | 38.54 |
| 026-B | completed | FAIL | FAIL | No | 8.75 | 27.67 |
| 027-D | completed | FAIL | PASS | Yes | 50.00 | 25.54 |
| 028-A | completed | PASS | PASS | Yes | 31.25 | 5.29 |
| 029-D | failed | FAIL | FAIL | Yes | 28.75 | 55.34 |
| 030-A | completed | FAIL | FAIL | No | 0.00 | 12.52 |
| 031-B | completed | PASS | PASS | Yes | 45.00 | 9.08 |
| 032-C | completed | FAIL | FAIL | No | 23.75 | 29.27 |
| 033-A | completed | INCONCLUSIVE | INCONCLUSIVE | No | 31.25 | 4.83 |
| 034-C | completed | FAIL | FAIL | No | 31.25 | 31.67 |
| 035-D | failed | — | NO_SUBMISSION | Unknown | — | 0.85 |
| 036-B | completed | FAIL | FAIL | Yes | 43.75 | 16.90 |
| 037-B | completed | FAIL | FAIL | No | 0.00 | 6.71 |
| 038-D | timeout | FAIL | FAIL | Yes | 37.50 | 41.73 |
| 039-C | completed | PASS | PASS | Yes | 41.25 | 34.56 |
| 040-A | completed | PASS | PASS | Yes | 45.00 | 8.25 |
