# Public research data

This directory contains a deliberately limited projection of the frozen historical records. No generated game source, model messages, commands, full tool responses, raw review notes, absolute private paths, session UUIDs or private mapping files are distributed.

## Attempt records

`attempts.json` contains exactly one record per scheduled attempt, including the two missing submissions. `attempts.csv` contains the principal scalar columns for spreadsheets and scripts. Both are derived from the archived final evaluation records, human-evaluation analysis and observed usage in session histories.

| Field | Meaning |
|---|---|
| `slot`, `architecture` | Historical interleaved slot ID and policy A/B/C/D |
| `delivered` | Archived evaluation found a submission entry point |
| `automatic` | Historical independent final verdict: PASS, FAIL, INCONCLUSIVE, CONTRACT_FAIL or NO_SUBMISSION |
| `agent_status` | Runner lifecycle status, not functional correctness |
| `agent_duration_ms` | Canonical recorded agent elapsed duration in milliseconds, including unsuccessful attempts |
| `contract` | Recorded verifier contract status, or null if unavailable |
| `submission_sha256` | Verifier's historical submission fingerprint, not a published file or a link to it |
| `automatic_checks` | Check ID, original status, blocker if present, numeric telemetry/metrics; no raw messages or screenshots |
| `human.playable` | `y` (playable prototype), `n` (not playable), `u` (unknown/unavailable) |
| `human.checks` | Human checklist response (`y`/`n`/`u`) by requirement |
| `human.functional`, `human.product`, `human.composite` | Rubric points out of 60, 40 and 100 respectively; null when not completely rated; no imputation |
| `human.quality`, `human.observations` | Original ordinal ratings and categorical observations; no free-text reviewer notes |
| `usage` | Counts from session histories: sessions, observed input/output tokens, tool calls and explicit tool errors. Not physical compute, energy or API billing. Do not add overlapping phase-stream counters. |

CSV contains flattened quality totals and usage fields, plus the count of automatic PASS checks (blank when unavailable). JSON nulls remain null; CSV missing values are empty fields. The human-evaluation rubric explains the scores and observation categories. Four hidden repeated reviews are summarized separately in `human-evaluation.json`, never counted as four additional attempts.

## Derived forensic records

Each JSON file is a public view of the correspondingly named historical analysis (the historical D output is sometimes named `marathon-v023-d-analysis.json`). Aggregate quantities are retained. Individual records include selected categorical labels, timestamps only where required for study provenance, numeric measurements, slot IDs and hashes. Private raw records are omitted; these are **not** the original complete analyzer output schemas.

- `plan-propagation.json`: manual plan/source labels and observed movement predicates, without source snippets or mutation-anchor details.
- `implementation-churn.json`: per-slot/per-session counters and boundary metrics; session ordinal replaces original session identifier, tool IDs and mutation/read payloads omitted.
- `repair-precision.json`: repair/check transitions, elapsed times, observed counters, checkpoint hashes and visual-only classification; generated diffs, Gatekeeper free text and session identifiers omitted.
- `test-validity.json`: aggregate and per-slot counts, manually reviewed categories and command/output fingerprints; command text, tool IDs and raw outputs omitted.
- `tool-error-recovery.json`: error categories and later-call outcome flags; no tool result text, paths or tool IDs.
- `observation-interface.json`: numeric controls, comparison labels and sensitivity replay; raw notes and source excerpts omitted.
- `worker-stopping.json`: lifecycle and completion counters; raw assistant messages, event filenames and response IDs omitted.
- `failure-analysis.json`: per-cohort check results and numeric metrics; error stack text and archive-relative run paths omitted.
- `human-evaluation.json`, `static-complexity-POST-LOCK.json`, `requirements-coverage.json`, `deep-followup.json`, `d-analysis.json`: selected derived quantities and aggregate summaries.
- `primary-results-audit.json`, `reproduction-summary.json`, `consolidated-audit.json`: recorded author-side audit summaries. Their original input hashes refer to private full analysis inputs, not to the public projections.

The public verifier performs **439** consistency checks across the released source and data. Its result is separate from the historical 184-check private audit. Matching numeric data do not establish that the manually classified labels or human judgments are independently correct.
