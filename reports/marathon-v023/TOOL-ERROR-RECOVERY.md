# Marathon v023 — Tool error recovery (deep dive 7)

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Date:** 2026-11-29. **Status:** retrospective forensic audit; historical verdicts unchanged.

## Executive finding

Explicit tool errors are relatively infrequent (84/1,976 calls, 4.25%) and usually followed by successful use of the same tool. C has the lowest aggregate explicit-error rate, so a higher frequency of failed tool operations is not supported as the primary explanation of its much higher execution cost. A successful tool invocation does not establish semantic recovery. Exact-text editing failures occasionally precede expensive full rewrites, and two output-limit events consume 32,768 observed output tokens before the intended operations are even executed. Tool error rates also miss failures reported through nominally successful commands. The evidence supports more precise feedback and bounded mutations, not a claim that a particular replacement editing tool would improve results.

## Evidence and reproduction

Input: `marathon-v023-deep-forensics.zip`, SHA-256 `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`. All nine frozen repository source fingerprints are checked. The script reads 195 archived session histories and 40 independent evaluation status records. It joins assistant tool-call IDs to tool results within each session, checks unique call IDs and complete result coverage, and records explicit `isError` failures. Additional event streams are not counted separately. No archived command or generated application is executed. All 1,976 calls have results.

```bash
python3 scripts/analysis/analyze_tool_recovery.py \
  ~/marathon-v023-deep-forensics.zip \
  --output /tmp/tool-error-recovery.json
diff reports/marathon-v023/tool-error-recovery.json /tmp/tool-error-recovery.json
```

Standard-library Python only. The JSON includes per-arm, per-session and per-slot results, full error texts, call IDs, argument hashes, next assistant tool-call IDs, subsequent same-tool success and exact-path mutation IDs, and observed token/duration fields. It contains private historical path information; keep it in the private research repository. The archive is the authoritative input. Selected case interpretations below are manual inspections of the original traces and earlier audited reports.

Definitions:

- Explicit error: archived tool-result `isError=true`, not inferred from arbitrary output prose. A Bash error can be correct reporting of a failed test rather than a broken Bash tool.
- First later same-tool success: the first subsequent invocation of the same named tool, after the failed result and within the same session, returns without `isError`. Any later same-tool success is a weaker proxy. Neither establishes that the original objective was achieved. No cross-session recovery is inferred.
- Exact-path mutation: subsequent successful direct `edit` or `write` with the same literal path argument. Relative/absolute spellings are not normalized, and Bash mutations are not interpreted. Counts are error events, not distinct repairs; multiple errors can share one later success.
- Immediate post-error activity: the next assistant message following each failed result, deduplicated within each session. Output tokens and assistant duration fields are observed trace counters. This is not a causal overhead estimate: it includes unrelated work, excludes subsequent recovery turns, and cannot be equated to physical compute. Error-producing and following messages can overlap, so their union is computed separately.

## 1. Tool error prevalence

| Metric | A | B | C | D | Total |
|---|---:|---:|---:|---:|---:|
| Calls/results | 102 | 101 | 951 | 822 | 1,976 |
| Explicit errors | 6 | 5 | 32 | 41 | 84 |
| Error rate | 5.88% | 4.95% | 3.36% | 4.99% | 4.25% |
| Sessions | 10 | 10 | 80 | 95 | 195 |
| Sessions with errors | 4 | 4 | 19 | 19 | 46 |

| Tool | Calls | Errors | Rate |
|---|---:|---:|---:|
| Bash | 681 | 55 | 8.08% |
| Edit | 363 | 24 | 6.61% |
| Write | 48 | 1 | 2.08% |
| Read | 637 | 2 | 0.31% |
| List directory | 67 | 2 | 2.99% |
| Grep | 178 | 0 | 0% |
| Find | 2 | 0 | 0% |

23 slots contain explicit errors. 024-D (18) and 009-C (11) together account for 29/84 (34.52%). The rate is a pooled call-level description, not a statistically independent per-call comparison. Architectures differ in tool mix, task partitioning and opportunities for failure. Of slots with explicit errors, 9/23 achieved PASS; 2/17 without explicit errors achieved PASS. The latter group includes two no-submission slots. This is descriptive only, and not evidence that errors help; active testing can reveal defects and more tool activity creates opportunities to observe errors.

## 2. Error-message categories

| Category | A | B | C | D | Total |
|---|---:|---:|---:|---:|---:|
| Bash reported error | 5 | 2 | 20 | 28 | 55 |
| Edit exact-match failure | 1 | 2 | 9 | 8 | 20 |
| Missing path | 0 | 0 | 1 | 4 | 5 |
| Edit no change | 0 | 0 | 2 | 0 | 2 |
| Output-limit rejection | 0 | 1 | 0 | 1 | 2 |

These mutually exclusive categories describe explicit failure messages, not root causes. Bash errors are deliberately retained as a broad category: they include shell and validation-code syntax, failed assertions, extraction problems, environment mismatches, and potentially real intermediate defects. Some selected portability examples: 009-C, 019-C and 029-D attempt `cat -A` on macOS and receive illegal-option errors; 025-C receives an invalid-option error from `uniq -w`. Several shell commands fail due to unmatched backticks or quotes. Long absolute paths are sometimes mistyped (011-D, 027-D, 032-C). These suggest potential benefits from a stable working directory and environment-specific tool guidance, without establishing savings.

## 3. Recovery proxies

| Indicator | A | B | C | D | Total |
|---|---:|---:|---:|---:|---:|
| First later same-tool call succeeds | 4 | 5 | 24 | 27 | 60 |
| Any later same-tool call succeeds | 5 | 5 | 30 | 39 | 79 |
| No later same-tool call | 1 | 0 | 1 | 2 | 4 |
| Later same-tool calls, no success | 0 | 0 | 1 | 0 | 1 |

79/84 (94.05%) error events are followed by successful same-tool usage. Of 24 edit errors, 18 are followed by successful edit of the same path string, two by successful full write, and four by no successful direct same-path mutation. Multiple failed attempts can point to the same later successful call. The proxy does not establish successful resolution of the original error or behavioral correctness.

## 4. Observed activity around failures

| Metric | A | B | C | D | Total |
|---|---:|---:|---:|---:|---:|
| Total assistant output tokens | 194,223 | 232,396 | 825,637 | 794,715 | 2,046,971 |
| Error-producing assistant output tokens | 7,826 | 27,479 | 36,942 | 65,596 | 137,843 |
| Next-assistant output tokens | 5,984 | 11,585 | 10,273 | 30,159 | 58,001 |
| Union of producing/following tokens | 12,593 | 39,064 | 44,519 | 77,734 | 173,910 |
| Next-assistant duration (ms) | 141,948 | 306,877 | 268,831 | 789,691 | 1,507,347 |
| Recorded failed-result duration (ms) | 603 | 236 | 1,136 | 2,077 | 4,052 |

The 84 error-producing and 84 distinct immediate following messages overlap. The union is 8.50% of all observed output tokens; the immediate following messages alone are 2.83%. The reported next-assistant duration sums to 25m 7s. None of these totals is an estimate of avoidable time or tokens. The direct failed-result durations total about four seconds, with two missing duration fields (output-limit rejections). They exclude generating the failed arguments and interpreting results. Inference and recovery can therefore dominate tool execution cost even when the tool itself returns quickly.

## 5. Case studies

### Output-cap rejection: 029-D and 036-B

Both producing assistant messages record `stopReason=length`, 16,384 output tokens, and a tool-result message explicitly stating that the operation was not executed because arguments might be truncated.

| Slot | Rejected operation | Output tokens | Assistant duration | Next assistant output tokens |
|---|---|---:|---:|---:|
| 029-D | edit | 16,384 | 411,923 ms | 704 |
| 036-B | write | 16,384 | 362,660 ms | 8,777 |

Combined: 32,768 output tokens, 774,583 ms (12m 54.6s) in the two producing assistant messages. Unlike a failed test that provides valid evidence, these calls did not execute their intended mutation. Some emitted reasoning or source may have informed subsequent work; no counterfactual savings are measured.

029-D rejected call `3iiFvxnpr6CZQZ7vTIttxjW4IGwcUux3`; next assistant attempts another edit. 036-B rejected call `QWm1dMUidZQFmzPITKPeY0uZKOU7ybEY`; next assistant uses a Bash heredoc (`byVsaDjRMf8dOdy0LSK6OD24GVNi3T3c`), which reports successful write of 779 lines. This explains why direct write/edit replay alone could not reconstruct 036-B in deep dive 6. Changing tool channel did not eliminate the need to emit the source. 036-B's final independent verdict is FAIL; 029-D also FAIL. These two observations motivate bounded source mutations and explicit output-limit handling, not the conclusion that raising the cap alone is beneficial.

### Exact-match editing and full rewrites: 010-A and 026-B

010-A failed edit `GzeAQbeHuASi7GtnyYwWue0MZPulAcG8` (2,280 observed output tokens); 026-B failed edit `8lXjKyiLkKcEglEjI33j7eoZbyCjb0IR` (7,335). Both errors say an old-text match could not be found. In both cases the next assistant action is a read of the existing HTML (140 output tokens each), rather than an immediate blind retry. The subsequent same-path successful mutation is a full write (`kFeT9STLsh07MvtYS2FbFvgty6IxFLp0` and `OUadI7Vx5MeCevbHGJwPh6GKqr4c0Ogi`). Deep dive 6 reconstructs 010-A's 1,052-to-662-line replacement (792 removed lines) and 026-B's 893-to-334-line replacement (824 removed lines). Final outcomes PASS and FAIL respectively. These events establish the sequence of failed precise edit, inspection, and full rewrite, not that the editing error caused the rewrite or that the rewrite was unnecessary. The exact-match rule protects against applying an unintended edit; removing it could weaken safety. A versioned range/AST edit with preconditions, or refreshed short anchors and atomic validation, is an alternative to investigate later.

### 024-D: costly validation troubleshooting

18 explicit errors occur in six sessions. The final implementation worker has seven explicit errors and 19,460 observed output tokens in immediate following messages (not a causal recovery-cost estimate). Errors include missing `document`, malformed Canvas mocks, extraction/parser problems and a combined acceptance command that explicitly reports 59/63 checks passing (`laGxkxjgKQMex1uPFtD91Iu3C1auv7af`). The worker subsequently reports completion, but its artifact receives 10/14 in the initial independent diagnostic. See deep dives 4–6 for the timing-unit defect, reversed strafing, and subsequent targeted repairs. The concern is not simply the number of failed commands; the agent spends effort on improvised tests without obtaining sufficiently reliable behavioral evidence.

### 009-C: semantic failure hidden behind a successful tool result

11 explicit errors occur in the slot. The genuine application exception `input.justPressed is not a function` is recorded by `VibZO1TAt9bhJ5RHavBDeU00y12ICdlS`, but `isError=false`: the test catches and prints the exception. A subsequent weak browser check does not establish the absence of TypeErrors. The final verifier reports CONTRACT_FAIL and the human review rejects playability. As deep dive 4 documents, 25 of 39 manually reviewed application execution attempts had `isError=false` despite not establishing a successful full gameplay execution. Two missing browser-executable reports also occur inside nominally successful pipelines. Explicit error statistics are therefore a lower-scope measure of tool-reported failure, not a comprehensive semantic test-failure census.

## 6. Engineering implications (hypotheses for later evaluation)

1. Separate tool transport/execution status, command exit status, assertion outcome and product verdict. A failed assertion is useful evidence; a successful command may hide a failure. Preserve unresolved negative evidence.
2. Favor bounded, version-aware mutations, short exact anchors and actionable edit diagnostics. Preserve safety preconditions rather than simply making edits permissive. Detect output truncation before execution, and use manageable implementation units where practical.
3. Provide a predictable execution environment and reusable browser-test entry point. This may reduce shell quoting, portability, mock construction and test extraction problems. It is not a demonstrated throughput improvement yet.
4. Record failed operation IDs, attempted recovery, evidence and final acceptance separately. A same-tool success must not automatically clear an unresolved semantic failure.
5. Do not equate errors with waste. Active testing can reveal defects, and exact-match rejection can prevent damage. Optimize for verified engineering outcomes per compute, not a zero error count.

## Limitations

The audit uses historical tool results and assistant usage fields only; no independently measured recovery latency, backend compute, or alternative tool experiment is available. The next-message metric includes unrelated work and misses later recovery turns. Tool errors are grouped by message, not complete root-cause attribution; the Bash group is deliberately broad. Exact-path comparisons are literal. Slot-level comparisons are confounded by differing work and tool exposure; the sample is small and consists of one model/task. Case interpretations are anchored to historical call IDs, with earlier source replay results cross-referenced rather than recomputed here. No historical verdicts are changed, no new model inference occurs, and no archived code or commands are executed.
