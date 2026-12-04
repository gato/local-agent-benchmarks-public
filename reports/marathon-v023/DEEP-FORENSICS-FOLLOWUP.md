# Marathon v023 — Deep forensic follow-up

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Status:** Exploratory post-hoc analysis, 26 November 2026. Blind human review pending. No new inference, no historical verdict changes. Aggregate findings only: do not inspect slot-level traces or game identities before locking the human review.

## Evidence and reproduction

Input: `marathon-v023-deep-forensics.zip`, SHA-256 `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`.
The analysis checked all nine repository source hashes against the manifest and all 38 final submission hashes against the independent verdicts. 40 trials; 195 session histories; 38 submissions. Run from the benchmark repository (adapt archive location):

```bash
python3 scripts/analysis/analyze_deep_followup.py \
  ~/marathon-v023-deep-forensics.zip \
  --output /tmp/deep-followup.json
```

The script uses the Python standard library and optionally Node (`--check`, no program execution). It reads JSONL tool calls and results by ID, and replays successful direct writes and exact text replacements in memory; it does not execute archived shell commands, extract game files, or mutate historical artifacts. The aggregate output does not include slot IDs, source code or blind mappings. `deep-followup.json` is the corresponding generated output. Manual qualitative case inspection below is not automatically classified by the script.

## Implementation size and tool overhead

| Metric | A | B | C | D |
|---|---:|---:|---:|---:|
| Final submissions | 10 | 10 | 10 | 8 |
| Median bytes | 25,347 | 27,529 | 39,912.5 | 38,300.5 |
| Median lines | 907.5 | 835.5 | 1,173.5 | 1,128 |
| Tool calls | 102 | 101 | 951 | 822 |
| Agent minutes (prior analysis) | 73.74 | 99.59 | 361.46 | 356.77 |
| Independent PASS | 4 | 2 | 3 | 2 |

C's median submission is 57% larger than A's, but total agent time is 4.9x and tool calls 9.3x. Code size is not quality or feature count; compare with the human assessment and later source analysis.

## Testing behavior

All 38 final submissions pass the Node syntax parser; 11 pass the independent semantic verifier. Of 27 non-PASS submissions, 24 have at least one earlier syntax-positive tool output matching a conservative regex. This does not imply those tests were wrong; it demonstrates the distinction between syntax and behavior. Missing submissions are excluded from these denominators.

| Command markers (non-error tool results only) | A | B | C | D |
|---|---:|---:|---:|---:|
| Node-related | 30 | 24 | 169 | 127 |
| Syntax-related | 14 | 11 | 91 | 67 |
| `.includes`, `.test`, `.match` | 22 | 20 | 133 | 84 |
| Explicit `assert(...)`-style | 0 | 0 | 0 | 0 |
| Non-PASS submissions with prior syntax-positive output | 5/6 | 6/8 | 7/7 | 6/6 |

Markers overlap. Pattern expressions may extract scripts rather than test them; no claim that all matched commands are tests or that the absence of `assert` proves no assertions. Tool success is not semantic test success. Some recorded commands simulate movement, enemy visibility, and map geometry without calling the live application implementation. No final submission contains a separate test file.

## Context acquisition

| Metric | A | B | C | D |
|---|---:|---:|---:|---:|
| Successful direct HTML reads | 13 | 23 | 330 | 269 |
| Returned UTF-8 text bytes | 46,226 | 110,823 | 2,259,774 | 2,262,977 |
| Exact read result duplicated from earlier session in same trial | 0 | 0 | 13 | 10 |
| Bytes in such duplicate results | 0 | 0 | 142,692 | 181,075 |

C receives about 49x A's direct HTML read volume. Exact cross-session duplicate results account for 6.3% of C's and 8.0% of D's read bytes; most reads differ because source and requested ranges evolve. This is a lower-bound proxy for repeated context acquisition, not redundant-token or compute measurement. Bash/grep source inspection is excluded. D includes repair sessions. Handover benefit is a hypothesis, not a measured saving.

## Reconstructed source and repair economics

Final exact reconstructions: A 10/10, B 9/10, C 9/10, D 8/8. The two unmatched final artifacts remain unreconstructed by this method. D initial diagnostic source hashes match 8/8; all D diagnostic checkpoints match 15/15. A candidate is accepted at a diagnostic only when the latest replayed session boundary before diagnostic start matches the independent historical hash (hash of `index.html` filename bytes followed by file bytes). This is evidence for those checkpoints, not independent proof of every intermediate state. Bash mutations and fuzzy edits are not replayed.

Across seven consecutive validated D diagnostic transitions, median line additions/deletions are 4/4. Normalized line difference `(added+removed)/(old_lines+new_lines)` ranges 0.112%–0.725%, median 0.362%. Both conversions to PASS have 12 total added-plus-removed lines each (6 replacements, including comments). Inspection of the seven diffs identifies five lateral-vector fixes, one delta-time unit conversion, and one spawn/enemy placement plus FOV change. A small source diff does not guarantee a small behavioral effect or successful repair.

## Anonymized manual case: a correct-looking test that misses an integration defect

A D plan explicitly supplied reversed lateral formulas relative to the task's east/south coordinate system. In the reconstructed worker sequence, the foundation produced `dt = timestamp - lastTime` (browser frame timestamps in milliseconds); later movement/AI implementations use `dt` with per-second constants. At final integration, the worker ran standalone simulated movement and defeat logic, manually assigning `dt` values in seconds. Its output even shows A moving from Y=2.50 to Y=5.30 while facing east, which is movement to the right under the task contract. The worker reported all 63 checks passed and made no edits. The independent initial checkpoint instead had 10/14 PASS and all four translations failed. The first repair converted milliseconds to seconds on one line and the next corrected both lateral movement expressions. Historical diagnostics progressed 10/14 → 11/14 → 13/14, not a final PASS. The verified source diffs corroborate the unit mismatch and reversed formulas. The intermediate worker attribution is reconstructed from traces; only diagnostic boundaries have independent hash validation. No slot identity is disclosed here.

This case illustrates three distinct problems: undefined shared contracts, an incorrect plan, and testing a replica rather than the live implementation. It does not establish their prevalence across all runs. A review of all movement code and planner-to-worker propagation remains outstanding.

## Implications and research boundary

The current evidence supports a technical article on software engineering practices for local coding agents: requirements outrank generated plans; explicit units and coordinate conventions; implementation-level assertions; executable regression tests; real browser feedback; modular boundaries; structured handovers; and cheap, evidence-directed repairs. These are proposed remedies, not demonstrated performance gains. The existing experiment compares four orchestration policies on one task/model/runtime. It neither compares frontier models nor tests the effectiveness of a strengthened SDLC. More process is not necessarily better: C/D already incur substantial overhead. The question is which practices deliver verified value for their cost.

Next: finish blind human evaluation, complete hypothesis-driven source analysis, join correctness/quality/cost, publish the first case study. Archive the above intervention candidates for a later controlled experiment; do not change the frozen v023 task or expand active scope. Additional source-level causality, test classification and per-worker overhead analysis remain possible using existing evidence. Report manual case IDs after ratings are locked if needed for reproducibility.
