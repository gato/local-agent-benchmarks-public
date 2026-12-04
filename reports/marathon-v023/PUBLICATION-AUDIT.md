# Publication audit — Getting More Miles per Gallon from Local LLMs

> Historical author-side audit. Not peer review. Public verification uses the projected records in [data/](data/); private source records are not included.


**Version:** V3.2 audited review candidate  
**Audit date:** 4 December 2026  
**Scope:** historical evidence, article claims, visualizations and cited research. This is a private publication-preparation record, not an independent peer review, rights clearance or new benchmark experiment.

## Verdict

No numerical discrepancy was found in the primary outcomes, timing ratios, token counts, forensic measurements or six quantitative charts. All nine forensic analyzers and the human-evaluation analyzer reproduced their existing JSON results exactly. The consolidated audit reproduced 184/184 checks. The archived nine frozen source hashes, 40 original evaluation records, 38 delivered artifact hashes and the locked human-review data were validated by the rerun analyzers. The manuscript receives narrowly scoped precision corrections, a corrected bibliographic title, and the original screenshot grid. No historical outcomes or ratings were changed.

The article is ready for final publication preparation, not immediate public release: author/date metadata, stable companion repository links, licensing and release privacy review remain to be completed. The canonical Pairing Matters arXiv page could not be opened directly; its correct title, authors and abstract were retrieved through the indexed arXiv record and corroborating archive metadata. Recheck direct link availability before deployment. No need for new experiments.

## Evidence identity and reproducibility

| Input | SHA-256 / identity |
|---|---|
| `marathon-v023-deep-forensics.zip` | `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86` |
| `joined-review.json` | `215abe46e6b77e62d34756b2daf0e492d50e5a33b41adce93c5d72f3a8e81f25` |
| `joined-review.csv` | `730408fa04cfb9eba5e9c0f9e9ce1c73276cfc024859998f103afe5a9c0ca11c` |
| Frozen revision | `4aa67587215c5d31f8136211a09a1a2d1030e3e3` |
| Manifest prompt fingerprint | `eaba7d503174b09323eae9e36847c3269aeaa635a56698f5a3473d4bd92a083d` |
| Frozen verifier | `browser-game-semantic` v0.2.3 |

**Validation levels:** R = recalculated or reproduced from archived records in this audit; M = pinned manual source/trace classifications, whose extraction and aggregation were reproduced but whose semantic labeling was not independently repeated; S = source/report directly inspected for design or interpretation; E = external research metadata/abstract or cited section inspected; A = author-supplied circumstance or screenshot; H = hypothesis, recommendation or intended future work, not an established result. R does not mean a new inference run or independent human review.

### Reproduction of historical analyses

The existing Python analyzers were extracted from the private deliverables and run against the exact archives. The resulting JSON objects were compared to the previously recorded JSON objects, not merely compared by headline counts. Source code from the generated prototypes was parsed or replayed as data; no generated game or archived shell command was executed. Acorn 8.15.0 and Node v22.16.0 were used for static parsing; the experiment itself used Node v26.8.1. The first static-complexity invocation failed because Acorn was not on the module search path; it succeeded when passed the installed matching Acorn 8.15.0 path.

| Analyzer | Recorded output | Result |
|---|---|---|
| `analyze_human_evaluation.py` | `human-evaluation.json` | Exact JSON equality |
| `analyze_plan_propagation.py` | `plan-propagation.json` | Exact JSON equality |
| `analyze_requirements_coverage.py` | `requirements-coverage.json` | Exact JSON equality |
| `analyze_static_complexity.py` | `static-complexity-POST-LOCK.json` | Exact JSON equality |
| `analyze_test_validity.py --check-syntax` | `test-validity.json` | Exact JSON equality |
| `analyze_repair_precision.py` | `repair-precision.json` | Exact JSON equality |
| `analyze_implementation_churn.py` | `implementation-churn.json` | Exact JSON equality |
| `analyze_tool_recovery.py` | `tool-error-recovery.json` | Exact JSON equality |
| `analyze_observation_interface.py --check-predicates` | `observation-interface.json` | Exact JSON equality |
| `analyze_worker_stopping.py` | `worker-stopping.json` | Exact JSON equality |
| `audit_consolidated_research.py` | `consolidated-audit.json` | 184 checks passed |

The consolidated audit reads 13 existing analysis JSON inputs, including earlier D, failure and follow-up analyses. Those three earlier analyzers were not rerun here; the consistency checks include their results. The 184 checks are cross-record consistency checks, not 184 independent experiments.

## Claim traceability — main article

Section titles refer to the audited manuscript. Sources are named by the existing research repository filenames; the deep forensic archive is the underlying historical record. Appendix claims are expanded in the next section. Repeated claims share the same evidence.

| ID | Section / substantive claim | Evidence and verification | Assessment |
|---|---|---|---|
| M01 | Opening: 40 attempts, same model, host, task, four policies | `manifest.json`; frozen prompt and source hashes; 40 evaluations; consolidated report § method | R/S. Host and backend are documented experimental circumstances; not independently measured by this audit. |
| M02 | Opening: D highest playable count; A less than one-quarter D's time per playable prototype | Original 40 reviews and canonical durations; 7 vs 8; 10.5344667/44.59673125 = 0.2362 | R. Sample aggregate ratio, not typical individual successful-run duration. |
| M03 | Workers extend earlier source; others inherit defects; short repair resolves defects left by longer phase | `IMPLEMENTATION-CHURN.md` §§2,4; `PLAN-TO-CODE-PROPAGATION.md`; `REPAIR-PRECISION.md` 024-D | R/M. Case evidence, not proof of general causal effect. |
| M04 | Nine retrospective forensic investigations | Nine named reports and corresponding rerun JSONs | R. Same experiment, not nine independent experiments. |
| M05 | FPS task, local index entry, no external dependencies, 14-check verifier | Frozen `marathon-prompt-v02.txt` §§1–7; `verify-v02.mjs`; `REQUIREMENTS-COVERAGE.md` coverage matrix | S/R. Task requires no external dependencies; not a claim all generated software is free of third-party material. |
| M06 | Playability means basic functional prototype, not finished game; simple untextured environments and primitive enemies | `BLIND-REVIEW-RUBRIC.md`, locked JSON observations: 26 no textures, 33 primitive enemy shape (40 originals, incl. 2 missing); `HUMAN-EVALUATION.md`; author description | R/A. Future development potential not tested. No claim of commercial readiness. |
| M07 | Illustrative screenshot grid | Nine original screenshots supplied by author; original programmatic grid, visually inspected; browser chrome/private path not visible in final grid | A/S. Author identifies all as playable; full slot mapping not supplied. Non-random illustrative sample, not additional outcome measurement. No generative modification. |
| M08 | Qwen model, quantization, context, thinking, Pi runtime, local host | `manifest.json` model/runtime; consolidated report scope; author hardware information | R/S/A. Exact Unsloth backend build not retained. |
| M09 | A continuous; B plan/implement in same session; C fresh sequential workers; D C-like with diagnostics/reviewer/up to two repairs | Frozen runner scripts; `WORKER-STOPPING.md`; manifest | S/R. Chart is schematic, not an exhaustive state machine. |
| M10 | Ten interleaved attempts each, global 90 min budget, D reserve, identity-blinded review and separate assessments | Manifest order, global budget; frozen D runner; human rubric and locked JSON; `HUMAN-EVALUATION.md` | R/S. Not randomized or double-blind; comparison bundles several changes. |
| M11 | 38 delivered, 25 playable, 11 strict passes | All evaluation JSONs; original non-repeat human rows; primary audit | R. Counts and denominators preserved. |
| M12 | D eight playable of eight delivered; two missing; A more strict PASS | D 8/10 attempts (2 missing), A 7/10; strict A4 vs D2 | R. Do not attribute final playability to repair without pre-repair human ratings. |
| M13 | 16/18 C/D initialize one enemy, 20/20 A/B initialize multiple; one enemy permitted | `REQUIREMENTS-COVERAGE.md` §3; source roster classifications; prompt §3; rerun telemetry evidence | M/R/S. Manual roster audit, telemetry corroborates pattern. Decomposition causing narrower scope remains H. |
| M14 | Aggregate execution time includes unsuccessful attempts; A >4× D by playable throughput; extra execution not proportional to conditional quality | Primary results 73.7412667 min/7 vs 356.77385/8; playable mean A44.286 D41.406 | R. Conditional subjective quality, not population quality ranking. |
| M15 | Nine investigations link archived plans, edits, tools, checkpoints, review; consolidated consistency audit | `CONSOLIDATED-RESEARCH-REPORT.md`; nine exact reruns; 184 checks | R. Not independent replication. |
| M16 | Coordinate system X east, Y south, clockwise, zero east; left decreases Y | Frozen prompt §5; `PLAN-TO-CODE-PROPAGATION.md` | S. Mathematical invariant follows from convention. |
| M17 | Seven C/D wrong plans; six matching initial reversed vectors first appear in designated worker and survive implementation | `plan-propagation.json`, `PLAN-TO-CODE-PROPAGATION.md` §§2–4 | R/M. C final and D initial checkpoint; not final repaired D output. |
| M18 | 003-C foundation logic correct, preserved despite contradictory assignment, final 14/14 | Plan propagation case 003-C, archived plan/source reconstruction, final verdict | R/M. No hidden reasoning inferred. |
| M19 | Six of eleven other C/D plans followed by reversed initial vectors | Plan propagation aggregate and cohort definitions | R/M. Does not establish that plan review eliminates defects. |
| M20 | 98.65% source-line retention across 107 later-worker boundaries | `implementation-churn.json`; 72,367/73,356 line occurrences; exact replay C9/D8 | R. Revised main text to explicitly identify exact-replay cohort. Not functional preservation. |
| M21 | Fresh workers received much more direct source text; exact duplicates a small fraction | Churn read bytes 46,226/110,823/2,259,774/2,262,977; 323,767/4,522,751 = 7.16% | R. Distinct content not necessarily useful; bytes not token cost. |
| M22 | 024-D milliseconds/seconds mismatch survived handoffs | `TEST-VALIDITY.md` §4.2; `REPAIR-PRECISION.md` 024-D; authenticated D0 source and replay | R/M. Specific interface mismatch, not a general causal explanation of fresh context. |
| M23 | C/D shared files and assignments but no structured cumulative verified record | Frozen C/D worker prompts; `IMPLEMENTATION-CHURN.md` §5 | S. Proposed handover intervention H. |
| M24 | 024-D final worker spent >12 minutes, no retained change, failed attempts at validation; simulations bypassed real time path and reproduced signs | `IMPLEMENTATION-CHURN.md` case 024-D; `TEST-VALIDITY.md` §4.2; 733,156 ms; direct mutations and authenticated diagnostic hash | R/M. Clarified browser discovery versus actual browser execution. |
| M25 | 024-D command 59/63 vs summary 63/63; diagnostic 10/14 | `TEST-VALIDITY.md` call `laGxkxjgKQMex1uPFtD91Iu3C1auv7af`; `WORKER-STOPPING.md` | R/M. No intent or deception claim. Some regex failures could be false positives. |
| M26 | 009-C TypeError from shadowed method; weak browser check excludes TypeError; defect survives; human unplayable | `TEST-VALIDITY.md` §4.1; `OBSERVATION-INTERFACE.md` case 009-C; final verdict and locked review | R/M. Browser check only searched stderr for SyntaxError/ReferenceError; cannot infer whether Chrome emitted the TypeError. |
| M27 | 38 parse, 150 implementation phases normal, nine initial PASS then eleven final | Static rerun; test syntax rerun; stopping JSON phase summary; D repair rerun | R. Process completion not stage acceptance. |
| M28 | C/D runners check completion, session/workspace rather than natural-language doneWhen | Frozen C/D scripts and `WORKER-STOPPING.md` | S. Explicitly limited wording to C/D runners. |
| M29 | Verifier exercises actual browser, state, pixel comparison; can detect runtime/reversed movement | Frozen verifier; archived verdicts; observation replay | S/R. Final evaluator separate; D uses same frozen verifier internally, not an unseen held-out test. Clarified wording. |
| M30 | 005-B 14/14 but human unplayable; cotangent helper consistent with rendering problem | `OBSERVATION-INTERFACE.md` 005-B; locked JSON and source | R/M. No new browser run proving full causal explanation. |
| M31 | Eight visual-threshold-only final failures human-playable and 14 checklist yes; removing predicate admits other broken controls | Observation numeric replay; `HUMAN-EVALUATION.md` checklist; 020-B counterexample | R/M. No historical PASS change or flawless-rendering claim. |
| M32 | Reviewer missed reverse strafe in two cases; post-lock explanation | `HUMAN-EVALUATION.md` 002-B,029-D; archived signed displacement; author clarification | R/M/A. Original scores unchanged. |
| M33 | >90% conclusive agreement; neither oracle establishes complete product quality | 410/450=91.11%; 387 positive/23 negative agreements; 40 disagreements | R. Not accuracy or independent observations. |
| M34 | 024-D repairs dt and lateral vectors, >3 min combined; 10→11→13; final playable | Repair precision rerun; 188,339 ms; authenticated checkpoints and final human review | R/M. No pre-repair human rating. |
| M35 | 011-D,027-D 12→14 after small patches, 221.383 sec combined | Repair precision checkpoints/diffs and final verdicts | R. Marginal repair-worker time, not full cost or newfound playability. |
| M36 | Seven completed repairs; 12 FAIL→PASS,2 PASS→FAIL; 3 timeouts; 4 visual-only targets | `repair-precision.json` totals and records; stopping audit | R/M. Check transitions not distinct bug counts. |
| M37 | Four visual-only repairs most worker time, zero net improvement, final playable | 1609.902/2649.776=60.76%; paired diagnostics and timeout endpoints; human review | R. No counterfactual unnecessary-work or pre-repair playability claim. |
| M38 | Gatekeeper no source/tools, summary only; five of six wrong coordinate objectives; four vector corrections and one timing fix | Frozen D prompt; `REPAIR-PRECISION.md` Gatekeeper validity section | S/M/R. Output observation, not inner reasoning; repair prompt wording not causally tested. |
| M39 | Some Gatekeeper responses reflect already-known PASS or exhausted repair limit | 15 Gatekeeper decisions: 10 repair,2 accept,2 stop,1 invalid; frozen policy | R/S. Possible direct runner implementation H, no measured savings. |
| M40 | Model–harness pairing, Anthropic handover, Freehand autonomy and lower-tier results | External reference audit below | E. Context, not validation of local experiment. |
| M41 | Human effort, model-generated tests, reusable infrastructure | Study scope and conceptual discussion | S/H. Human and infrastructure costs not systematically measured; no claim of end-to-end gain. |
| M42 | Practical advice: establish baseline, distinguish symptom/cause, evidence of behavior; reusable prompt | M02, M25–M39; `repairPrompt` in frozen D runner | H motivated by R/M. Exact proposed wording not tested separately. |
| M43 | Future investigations and closing contrast | M22,M24,M34–M35 and planned research directions | R/H. Proposed interventions not demonstrated; no fixed timeline or promised outcome. |

## Technical appendix and graphics

| ID | Claim / figure | Verification and scope |
|---|---|---|
| A01 | Manifest identity, dates, model, context 65,536, thinking off, Pi 1.6.0, Node v26.8.1, 90-minute budget, D 30-minute reserve and two 8-minute repairs | Manifest, summary and frozen runner records; R/S. Host/backend details author documented; exact build/seed/cache state missing. |
| A02 | Human lock and frozen prompt/revision fingerprints | JSON lock, manifest; exact hash check; R. Lock timestamp recorded, not independent observation of review procedure. |
| A03 | Per-policy attempt/delivery/verdict distribution | 40 archived evaluation records and 40 original human rows; exact match to all table cells. R. |
| A04 | Per-policy timing, min/PASS, min/playable, output tokens and playable quality | Direct calculation from `agentDurationMs`, all 195 archived session histories, original locked subtotals. R. Canonical times exclude final independent evaluator; conditional means. |
| A05 | Total 891.57 minutes, 14.86 hours, 2,046,971 output tokens | 53,493,972 ms / 60,000 = 891.5662; /3,600,000 =14.8594367; observed output counters sum as above. R. |
| A06 | Strict acceptance and human rubric | Frozen final evaluator, verifier, rubric, human rerun; all 11 PASS also have completed orchestration, but the independent evaluator does not require runner completion to assign its verdict. Clarified contract checks in definition. R/S. |
| A07 | Highest composite 55/100, missing score treatment | Locked scorecards; 37 complete composites; max 55, no imputation. R. |
| B01 | 205 streams, 1,976 calls, 184 checks | Stopping/tool reruns; consolidated audit. R. |
| B02 | Plan propagation counts and counterexample | M17–M19. Initial vs final checkpoint clarified. R/M. |
| B03 | Requirements coverage and 18 valid C/D plans mention collision, defeat, restart, enemy | Requirements report and rerun, manual plan/source inspection retained. R/M. Verifier covers bounded subset only. |
| B04 | C median JS bytes +58%, lexical tokens +5.4%, AST nodes +7.0%; all parse | Static rerun: medians A/C 24,853/39,353; 6,771/7,137; 5,153/5,513. R. No maintainability inference. |
| B05 | 39 reviewed Node execution attempts, 009-C/024-D cases | Test-validity rerun; manual labels and raw anchors. R/M. Did not establish full gameplay lifecycle. |
| B06 | Repair transitions, pass conversions, timeouts | Repair/stopping reruns. R/M. |
| B07 | Exact replay 36/38, 107 boundaries, 98.65% | Churn rerun. R. Two unmatched artifacts excluded. |
| B08 | 84 explicit tool errors, 79 later same-tool successes | Tool recovery rerun, within-session proxy. R. Not semantic task recovery. |
| B09 | 186 numerical control probes: 151 both,16 direction-only,11 visual-only,8 neither | Observation rerun incl. predicate checks. R. No historical verifier screenshot archive; current illustrative screenshots not evidence for numerical replay. |
| B10 | 202 normal terminations,3 timed-out repairs; all 150 implementation phases within allocation | Stopping rerun. R. No causal budget/stopping experiment. |
| B11 | Direct read bytes and 7.16% exact duplicate share | M21; exact churn output. R. |
| B12 | Total worker 2649.776s/84,666 tokens; conversions 221.383s/6,870; visual-only 1609.902s/47,591; other 818.491s | Repair rerun; disjoint categories sum exactly. R. Chart percentages sum to 100.1 after independent rounding. |
| B13 | Gatekeeper 254.916s, diagnostics 194.321s; full review/repair 3099.013s,14.48% D | Repair rerun; D 21,406.431s total. R. |
| B14 | 3 timed-out repairs, one retained speed change, no completed checkpoint transitions for timeouts | Repair/stopping reruns. R/M. |
| B15 | 410/450 agreement, 387/23, 26/14 discrepancies, 82 other/532 | Locked 38 delivered artifacts ×14; recomputed directly. R. |
| B16 | Four repeat pairs agree on playability; one reviewer with some earlier aggregate knowledge, two close repeats; HTTP/1280×720 vs file/960×600 | Rubric, locked review and human report; repeats excluded from outcomes; author-provided review circumstances. R/S/A. No inter-rater reliability claim. |
| B17 | Post-lock strafe clarification and no pre-repair human assessment | Human report, original review data. S/A. |
| B18 | Eight visual-only failures 14/14 human yes and playable, historical outcomes frozen | M31, human/observation reruns. R. |
| C01 | Nine related works | External audit below. E. |
| C02 | Companion material and planned public scope | Files observed in private bundle; planned public release not yet executed. S/H. |
| D01 | Personal research, AI assistance, non-affiliation, no game distributions | Author-supplied statements and agreed publication plan. A/H. Not independent contractual or trademark clearance. |
| G01 | Research scope graphic | 40/4/14.9h/2.05M/1,976/9 from M01,M04,A05,B01. Correct rounding. |
| G02 | Architecture schematic | M09. Simplified schematic; D repair conditional and bounded. |
| G03 | Outcome graphic | Human 7/4/6/8 and automated 4/2/3/2; ten attempts/arm. R. |
| G04 | Efficiency graphic | Canonical ratios A10.53/18.44, B24.90/49.80, C60.24/120.49, D44.60/178.39; chart one-decimal rounding. R. |
| G05 | Context graphic | 98.65%, 107; read volume ratios 1.0/2.4/48.9/49.0. R. Not counterfactual savings. |
| G06 | Repair cost graphic | 221.383/818.491/1609.902 sec; labels 3m41s/13m38s/26m50s and 8.4/30.9/60.8%. R. Rounding note added to appendix. |
| G07 | Actual prototype grid | Original supplied screenshots and original programmatic collage, visually inspected. A. No claim it is a random sample or proves gameplay. |

All six numerical PNGs are byte-for-byte unchanged from V3.2; screenshot replaces the placeholder. The HTML embeds all seven images, and the Markdown links to the corresponding assets. The PDF is a private review copy with DRAFT on each page. The source and result files are preserved separately.

## External reference audit (4 December 2026)

| Reference | Inspected source and outcome |
|---|---|
| Freehand, Zeng et al. (2026) | [arXiv:2612.02442](https://arxiv.org/abs/2612.02442), [v1 HTML §§4–5 and Appendix E](https://arxiv.org/html/2612.02442v1). Original abstract and full relevant section retrieved. Authors report gains in frontier settings and lower scores for Freehand relative to first-party harnesses on three lower-tier Terminal-Bench 4 models. Article wording narrowed to scores and studied models; no extrapolation to Qwen. |
| Pairing Matters, Zhao, Poskitt, Lo (2026) | [arXiv:2610.32131](https://arxiv.org/abs/2610.32131). Indexed arXiv abstract and corroborating metadata at [archive mirror](https://arcxiv.org/abs/2610.32131) confirm title **Pairing Matters: Performance, Failures, and Efficiency in Lightweight Coding Agents** and pairing-dependent results. Direct canonical HTML/abstract fetch failed. Title corrected; original canonical identifier retained. Recheck live link before publication. |
| An Empirical Study of Harness Design for Coding Agents, Fan et al. (2026) | [arXiv:2609.20804](https://arxiv.org/abs/2609.20804), primary abstract retrieved. Planning/action/context component comparisons support the article's brief descriptor. |
| Effective harnesses for long-running agents, Anthropic (2025) | [Official article](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents), retrieved. Progress artifacts and incremental implementation support the brief description. |
| Why Do Multi-Agent LLM Systems Fail?, Cemri et al. (2025) | [arXiv:2503.13657](https://arxiv.org/abs/2503.13657), current abstract retrieved. Failure categories include system design, inter-agent misalignment and task verification. |
| SWE-agent, Yang et al. (2024) | [arXiv:2405.15793](https://arxiv.org/abs/2405.15793), primary abstract retrieved. Agent-oriented interfaces descriptor supported. |
| Agentless, Xia et al. (2024) | [arXiv:2407.01489](https://arxiv.org/abs/2407.01489), primary abstract retrieved. Localization, repair, validation descriptor supported. |
| Harness engineering, Lopopolo (2026) | [OpenAI official article](https://openai.com/index/harness-engineering/), retrieved. Agent legibility, observability and enforceable constraints descriptor supported. |
| Demystifying evals for AI agents, Anthropic (2026) | [Official article](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), retrieved. Outcome/transcript evaluation descriptor supported. |

The external review verifies the actual claims cited by this article; it is not a full-text replication of all nine works or an exhaustive novelty search. No new literature or claim was added to the article.

## Decisions and residual limitations

- Maintain V3.2 as the editorial version; distinguish this package with an `audited` suffix. The original narrative and closing remain intact.
- Preserve the original benchmark identifier and prompt. Do not distribute raw game implementations or session traces. No new data collection.
- Figure 7 is author-supplied illustrative imagery; a complete screenshot-to-run ID mapping is unavailable and was not invented. The reviewer identifies them as playable. Do not use the screenshots to alter historical outcomes or claim a statistically representative sample.
- Manual semantic classifications and author observations were not independently relabeled; exact reproducibility of the analysis is not external validation. No broader causal/AGI claim is warranted.
- The 13-input consistency audit and direct primary audit can be repeated locally using existing private files. Keep private raw JSONs and paths outside any public publication package. The included sanitized primary results and reproduction summary do not include raw reviewer notes or paths.
- Publication metadata, repository allowlist, copyright/licensing and privacy review, live links, final unwatermarked PDF and website deployment are subsequent tasks. The present package is a review candidate, not a public release.
