# Marathon v023 — Implementation churn (deep dive 6)

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Date:** 2026-11-29. **Status:** retrospective forensic analysis; historical experiment unchanged.

## Executive finding

The fresh-worker architectures did not generally discard or rewrite large portions of preceding workers' code. In the exact-replay cohort, 98.58% of incoming source-line occurrences in C and 98.72% in D are retained across later implementation-worker boundaries. Their much greater elapsed time coexists with extensive inspection of evolving source, increasingly expensive later implementation stages, and limited retained changes in some integration sessions. This evidence does not isolate a causal cost of fresh context or establish savings from a handover intervention. Routine edits are more prevalent in C/D than in A/B; aggregate removal ratios for A/B are dominated by two large rewrites.

## Evidence, definitions and reproduction

Input: `marathon-v023-deep-forensics.zip`, SHA-256 `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`. All 9 frozen repository hashes and all 38 final submission hashes were checked against historical records; all 40 independent evaluation records indicate unchanged submissions. The archive contains 195 session histories. The script replays successful direct `write` and `edit` calls targeting `index.html`, joined to tool results by tool-call ID, in chronological session order. It uses exact, uniquely matching `oldText` replacements and does not execute Bash, archived JavaScript, or any generated program. A run enters the exact cohort only if the resulting file equals the archived final bytes and there were zero skipped successful-edit replacements. 36/38 qualify: A 10/10, B 9/10, C 9/10, D 8/8. All 15 D diagnostic checkpoint hashes are independently reproduced at their historical boundaries. Other intermediate states are inferred from the recorded direct operations, not independently authenticated.

Excluded from exact-replay source comparisons: 009-C (two skipped edit replacements; final bytes differ), 036-B (literal Bash heredoc creates the file, outside direct-tool replay), and the two D runs without submissions (006-D, 035-D). The read-activity analysis includes all recorded sessions. For 036-B the historical Bash call `byVsaDjRMf8dOdy0LSK6OD24GVNi3T3c` shows the heredoc; excluding rather than interpreting arbitrary shell commands is a deliberate safety and methodological choice.

Line changes use `difflib.SequenceMatcher(..., autojunk=False)` on `splitlines()` of the source before and after each successful direct tool operation. Replacement counts as removal plus addition. Multiple edits in a single tool call are measured jointly. Exact line matching is not semantic equivalence, and line movement/reformatting can affect counts. Line-removal occurrences can count a line multiple times across revisions. Blank lines and comments are included; transient edits inside one tool call, shell mutations, fuzzy editing, failed generated tool arguments, temporary files, and code emitted but never successfully written are not included. Direct tool payload bytes are recorded separately and are not token counts. A successful tool call can be a no-op. Final equality alone is not proof of every intermediate state.

Read volume sums UTF-8 bytes of successful direct HTML `read` result text, not file sizes, unique content, prompt tokens, physical inference/cache work, or all source inspection (Bash/grep excluded). Exact duplicate means identical returned text SHA-256 previously observed in an earlier session of the same slot. A repeated request for changing source is not an exact duplicate result. Pre-mutation activity refers to calls preceding the first successful direct HTML write/edit in that session; failed calls can occur in that prefix. No direct mutation does not imply no work, and read volume is not a time attribution. Stage classification uses historical worker phase metadata: worker-01, other nonfinal workers, and last implementation worker; D repairs and Gatekeepers are excluded from stage comparisons. The timing fields are archived elapsed phase times; output tokens are archived observed counters, not a reconstruction of actual backend compute.

Run from the private repository (adapt archive path):

```bash
python3 scripts/analysis/analyze_implementation_churn.py \
  ~/marathon-v023-deep-forensics.zip \
  --output /tmp/implementation-churn.json
diff reports/marathon-v023/implementation-churn.json /tmp/implementation-churn.json
```

The script uses Python's standard library. The JSON contains per-slot and per-session metrics, direct mutation IDs and hashes, read-result IDs and fingerprints, phase metrics and diagnostic checkpoint checks, but not source or raw read contents. Source-level examples below are manual inspections of the historical traces. Use the private archive to audit them. Do not publish the archive or individual generated submissions as part of this investigation.

## 1. Direct source mutation volume (exact-replay cohort)

| Metric | A | B | C | D |
|---|---:|---:|---:|---:|
| Reconstructed submissions | 10 | 9 | 9 | 8 |
| Final source lines | 8,860 | 7,449 | 10,508 | 9,236 |
| Added line occurrences | 9,675 | 8,610 | 11,063 | 9,763 |
| Removed line occurrences | 815 | 1,161 | 555 | 527 |
| Removed / final lines (aggregate) | 9.20% | 15.59% | 5.28% | 5.71% |
| Median per-slot removed / final lines | 0.054% | 0.00% | 5.96% | 4.99% |
| Successful full-file writes | 11 | 11 | 13 | 9 |
| Successful edit calls | 9 | 6 | 144 | 155 |
| Full-write payload bytes | 295,973 | 304,338 | 145,045 | 79,257 |
| Edit replacement payload bytes (new text) | 2,643 | 3,258 | 321,228 | 307,231 |
| Prior line occurrences retained in full-write payloads | 260 | 689 | 1,111 | 122 |

Added minus removed equals final line count for each exact-replay arm. This identity is a useful arithmetic check, not independent validation of all edits. The overall removal ratios are weighted by final lines. Median ratios give a different picture: C/D routinely make small modifications, while most A/B runs do very little rewriting after the initial write. The full-write payload figures show why the net diff does not count every emitted source byte: unchanged text may be repeated in a full write or in an edit's old/new payload. These are tool argument bytes, not a token-efficiency metric.

Two outliers dominate A/B:

- **010-A:** writes 1,052 lines, attempts a failed edit, then writes a 662-line replacement. The diff retains 260 prior lines, adds 402 and removes 792. This slot accounts for 97.2% of A's removed lines in the exact cohort. Final verdict PASS. Historical successful writes `WjxHsvGsFsDthCYtfxS8EQfePqlwN31E`, `kFeT9STLsh07MvtYS2FbFvgty6IxFLp0`; failed edit `GzeAQbeHuASi7GtnyYwWue0MZPulAcG8`.
- **026-B:** full writes 904 -> 893 -> 334 lines (284 and 824 removals at the two replacements), then one single-line replacement. The second full rewrite follows a failed edit. Total removals 1,109, or 95.5% of B's exact-cohort removed lines. Final verdict FAIL. Historical writes `pHKXY3d1iDz0RPkyyagNHYBM2kjAr1XR`, `HYr3ToqMI7TRPuqlJlERiHfToNwqxdvy`, `OUadI7Vx5MeCevbHGJwPh6GKqr4c0Ogi`; failed edit `8lXjKyiLkKcEglEjI33j7eoZbyCjb0IR`.

The rewrites demonstrate that wholesale replacement can occur in monolithic and planned single-session workflows; one succeeded and one failed. They do not prove a general association between rewriting and outcome, nor that the failed edits caused the rewrites.

## 2. Preservation at worker boundaries

Only later implementation workers in exact-replay slots, excluding first worker, planners, Gatekeepers and repairs. Counts sum before/after differences at each boundary, not the sum of changes within a session.

| Metric | C | D |
|---|---:|---:|
| Later implementation-worker boundaries | 55 | 52 |
| Incoming line occurrences | 37,201 | 36,155 |
| Retained line occurrences | 36,674 | 35,693 |
| Removed line occurrences | 527 | 462 |
| Added line occurrences | 8,680 | 7,537 |
| Weighted line retention | 98.58% | 98.72% |

Pooled boundary retention: 72,367 / 73,356 = 98.65%. Repeated incoming lines are counted at each boundary; this is not the percentage of foundation lines still present in the final game. High retention is consistent with the explicit runner instruction to preserve earlier work and interfaces, but the experiment does not isolate the effect of this instruction. High retention is not inherently good: an incorrect shared interface or reversed movement formula can also survive into the final application. See deep dive 1 and deep dive 5.

Example 019-C: seven successive worker boundaries grow the reconstructed file from 173 to 340, 429, 940, 1,113, 1,167 and 1,180 lines. 110 line-removal occurrences across successful direct operations represent 9.32% of final size. Worker-04 performs a full write extending the file from 429 to 940 lines, while mostly preserving previous content (seven removed lines at the boundary). Final verdict FAIL, with reversed strafing. This is substantial additive development, not repeated reconstruction from scratch.

## 3. Source inspection and reacquisition (all recorded sessions)

| Metric | A | B | C | D |
|---|---:|---:|---:|---:|
| Successful direct HTML reads | 13 | 23 | 330 | 269 |
| Returned UTF-8 bytes | 46,226 | 110,823 | 2,259,774 | 2,262,977 |
| Exact prior-session duplicate results | 0 | 0 | 13 | 10 |
| Bytes of exact prior-session duplicates | 0 | 0 | 142,692 | 181,075 |
| Same-session exact duplicate results | 0 | 0 | 3 | 1 |

C and D each receive about 49 times the direct HTML read volume of A. Combined C/D reads: 599, 4,522,751 bytes. Combined prior-session exact duplicates: 23, 323,767 bytes (7.16% of returned bytes). The remaining 92.84% is not evidence that the information was new: different ranges, edits, line offsets, output formatting and overlapping source can produce distinct hashes. Exact-match deduplication alone would address only a small measured part of the traffic. These bytes cannot be converted into a reliable savings estimate; backend cache reuse and necessary inspection are not isolated.

| Before first successful direct HTML modification | C | D |
|---|---:|---:|
| All later implementation workers | 60 | 52 |
| Later workers with a successful direct HTML mutation call | 60 | 51 |
| Those workers reading HTML before that mutation | 60 | 51 |
| HTML result bytes in that prefix | 1,635,419 | 1,337,021 |
| All attempted tool calls in that prefix | 245 | 174 |

The prefix tool-call breakdown is C: 135 read, 56 Bash, 20 ls, 27 grep, 7 edit; D: 95 read, 33 Bash, 31 ls, 11 grep, 4 edit. Includes failed calls and reads of files other than HTML in the prefix call counts; byte counts are successful direct HTML reads only. Total 2,972,440 HTML bytes across 111 mutating later implementation sessions before their first successful direct write/edit. These prefixes may include testing and failed edits, not merely context acquisition. This uses a stricter/different event boundary than a count before the first attempted mutation.

Frozen runner source (`run-baseline-c.mjs`, workerPrompt at lines 673–699; D at 681–707) states that each worker receives the original project goal, current step object, titles of previous steps labeled process-completed but not independently verified, and titles of future steps. The shared workspace contains the source but not the previous conversation. There is no cumulative structured account of implemented interfaces, unit conventions, verified test outcomes or outstanding defects in that prompt. This is a plausible contributor to repeated discovery; the recorded traffic is consistent with the prompt design, but does not establish how much work could have been avoided.

## 4. Later workers become expensive

All archived implementation worker phases, not restricted to the exact-replay cohort. The last worker is classified as final, independent of title; earlier non-first workers are intermediate. Medians are across sessions; the task content and number of workers are not controlled across stages.

| Stage | C workers | C median minutes | C median output tokens | C median HTML read bytes | D workers | D median minutes | D median output tokens | D median HTML read bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Foundation | 10 | 1.60 | 4,293.5 | 0 | 8 | 1.57 | 4,183 | 0 |
| Intermediate | 50 | 3.92 | 8,940.5 | 32,545.5 | 44 | 4.04 | 9,325.5 | 32,384.5 |
| Final | 10 | 7.04 | 15,727.5 | 46,978.5 | 8 | 8.47 | 18,560.5 | 42,378.5 |

The 18 final implementation workers consume 141.36 minutes and 308,037 observed output tokens, approximately 21.7% of C/D implementation-worker elapsed time (not total architecture time including planners and repair loops). Final workers also implement new functionality in some plans; their cost is not all integration, inspection or testing. Neither these elapsed times nor the source-read volumes provide a decomposition of compute expenditure.

In the exact-replay cohort the last worker adds/removes 631/140 lines across nine C slots and 396/62 across eight D slots. Median additions are 50 and 26.5 respectively; median removals 11 and 3.5. Four of these 17 final worker boundaries have at most 20 combined additions/removals (a descriptive post-hoc cutoff, not a quality standard): 034-C, 004-D, 024-D, 029-D. Combined elapsed time 37.65 minutes and 85,359 observed output tokens. Valuable verification may require zero source changes. The significance here is that the historical validation evidence is weak in specific cases, not that minimal source churn is inherently inefficient.

### Case study: 024-D — expensive integration, unchanged source

Eight implementation workers grow the file to 890 lines before worker-08. That worker runs for 733,156 ms (12m 13s) and emits 28,401 observed output tokens. Two direct HTML read results contain 31,830 bytes. It makes no successful direct HTML modification and the reconstructed source is unchanged at the validated initial diagnostic. Source remains affected by mismatched delta-time units and reversed strafing. See the exact diagnostic checkpoint and deep dives 4/5.

Historical evidence: Bash call `gQAIB7hnrnFm0bkLYPT8BUKAmDwcedSo` reports no Chrome executable; several attempts to execute the application with Node/browser mocks fail; standalone movement simulation `ICoJHcmVrUBu7x5U4CFVFmdtDttIiKVH` reproduces the wrong lateral assumption and bypasses the production timing mismatch; final validation command `laGxkxjgKQMex1uPFtD91Iu3C1auv7af` prints positive and negative checks, followed by an overconfident completion claim (see TEST-VALIDITY.md). Initial diagnostic 10/14; subsequent repair workers change one timing line and two movement lines, yielding 11/14 then 13/14. Their combined recorded time is 188,339 ms (3m 08s), 6,375 observed output tokens. The final game is human-rated playable. The contrast is case-specific, not a general estimate of savings from giving workers better tools.

This is stronger evidence for improving feedback and shared contracts than for preventing broad rewrites: the defect survived preserved code, and the final worker spent substantial inference trying to validate it with inadequate means.

## 5. Interpretation and phase-2 hypotheses

- Separate **source churn** (observed edits), **context acquisition** (observed read traffic), **integration/testing** (historical activity and evidence), and **verified delivered value**. They are distinct dimensions; do not treat line additions or tool activity as productivity.
- Fresh context plus a shared workspace preserves artifacts, but does not automatically preserve reliable knowledge of interfaces, units, invariants, prior decisions or failed tests. The frozen prompts carry step titles rather than a structured cumulative handover. This is a concrete design difference worth testing, not a demonstrated cause of all extra cost.
- A bounded, evidence-backed handover could transmit actual file/symbol locations, contracts, unresolved failures, and verified test outcomes. It should not replace targeted source inspection or elevate unverified claims over evidence. Compare this in a controlled handover-only ablation rather than bundle it with new tests and authority changes.
- Modular source layout could reduce the inspection scope and coupling; the frozen task did not require a single HTML file, but all delivered apps are single-file. Test modularity separately and apply identical delivery constraints across compared arms.
- Persistent behavioral regression tests may serve as executable shared knowledge. Our 024-D case motivates this; no measured effect of such an intervention is claimed.
- Do not infer the best context length or concurrency policy from these results. All four policies differ in several ways, the sample covers one model/task/runtime, and the comparisons are descriptive. No new inference runs or historical verdict changes are required for phase 1.

## Validation and release boundary

The analysis verifies 9 frozen source hashes, 40 evaluation records, 38 final submission hashes, 36 exact final replays with zero skipped edits, and 15/15 D diagnostic hashes. Python compilation and a second independent execution with identical JSON are part of the delivery check. No game code or archived shell commands were executed. The script and derived JSON are private research deliverables. Any public release should be curated and avoid raw traces, proprietary material, and submitted game code.

Next: deep dive 7 (tool error recovery), then deep dive 9 (worker stopping behavior). Formalize plan-to-code and combined human review in standalone reports before phase-1 consolidation.
