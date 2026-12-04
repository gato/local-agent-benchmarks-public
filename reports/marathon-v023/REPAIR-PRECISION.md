# Deep dive 5 — Repair precision

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


Retrospective audit of marathon v023, 29 November 2026. Frozen experiment unchanged. Inputs: `marathon-v023-deep-forensics.zip` and locked `joined-review.json`; exact SHA-256 values recorded in `repair-precision.json`. No archived code or commands executed.

## Method

The companion standard-library Python script replays successful direct writes and exact text replacements from Pi session histories, checks the nine frozen repository source fingerprints, validates all 15 D diagnostic artifact hashes and all eight final D artifacts against the independent verdicts and joins the original (non-repeat) human assessments by submission hash. All 44 human rows are counted, but only 40 original rows are used for joins. It compares seven consecutive diagnostic checkpoints and separately compares three timed-out repair attempts with their independent final evaluations. The latter are not completed diagnostic transitions. Diffs are reconstructed from hash-validated checkpoints; intermediate changes need not be fully captured. Manual interpretation of code and natural-language Gatekeeper objectives is not automatically classified by the script. Token counts are runner-observed counters, not physical inference or energy measurements. Phase durations are elapsed recorded times, not pure model compute time.

```bash
python3 scripts/analysis/analyze_repair_precision.py \
  ~/marathon-v023-deep-forensics.zip \
  ~/local-agent-runs/v023-human-results/joined-review.json \
  --output /tmp/repair-precision.json
```

## Outcomes and costs

Ten repair invocations across seven slots, seven completed, three timeout. Eight initial diagnostics, all FAIL; two missing submissions. Two converted to independent PASS (011-D and 027-D). Seven measured diagnostic transitions yield 12 FAIL→PASS and two PASS→FAIL changes, net +10 passing checks; these are not counts of distinct software defects.

| Slot / round | Seconds | Before → after checks | Lines added / removed | Change |
|---|---:|---|---|---|
| 004-D / 1 | 464.596 | 12→13 | 4/4 | Correct lateral vectors; forward visual threshold regression |
| 004-D / 2 | 169.846 | 13→13 | 8/8 | Spawn/enemy position and FOV; left cross-axis failure |
| 011-D / 1 | 126.385 | 12→14 | 6/6 | Correct lateral vectors |
| 013-D / 1 | 165.556 | 11→13 | 2/2 | Correct lateral vectors |
| 013-D / 2 | 480.016 | 13→13* | 0/0 | Timeout; artifact unchanged |
| 018-D / 1 | 480.020 | 13→13* | 1/1 | Timeout; speed 3→5 |
| 024-D / 1 | 101.520 | 10→11 | 1/1 | Milliseconds to seconds |
| 024-D / 2 | 86.819 | 11→13 | 2/2 | Correct lateral vectors |
| 027-D / 1 | 94.998 | 12→14 | 6/6 | Correct lateral vectors |
| 038-D / 1 | 480.020 | 13→13* | 0/0 | Timeout; artifact unchanged |

*Comparison against independent final evaluation, not a subsequent diagnostic. Line counts are unified-diff additions/deletions including comments, not semantic edits. Five completed patches correct lateral vectors, one corrects timing, one changes placement/FOV. The two successful conversions each change six lines (six additions and six deletions).

| Category | Worker seconds | Observed input tokens | Observed output tokens | Tool starts |
|---|---:|---:|---:|---:|
| All repairs | 2649.776 | 178119 | 84666 | 59 |
| Completed | 1209.720 | 119774 | 43188 | 41 |
| Timeout | 1440.056 | 58345 | 41478 | 18 |
| PASS conversions (subset) | 221.383 | 37669 | 6870 | 11 |
| Visual-only targets (subset) | 1609.902 | 75691 | 47591 | 26 |

Gatekeeper phases 254.916 s; diagnostic phases 194.321 s; total repair/diagnostic/review phases 3099.013 s, 14.48% of D execution duration 21406.431 s. Excludes independent final evaluator. Timeout cost is 54.35% of repair-worker elapsed time. PASS conversion cost is marginal, not generation or total success cost.

## Feedback precision

Four repair invocations (004-D/2, 013-D/2, 018-D/1, 038-D/1) exclusively target correct coordinate response with insufficient visual change. They consume 60.76% of repair time and 56.21% of repair output tokens. Three timeout; the completed attempt exchanges one failure for another. No net gain in passing checks across these four comparisons; all four final games are rated playable. This does not establish that the initial versions were playable or that the visual failures are false negatives. The remaining six repair invocations all complete and account for the two verified PASS conversions.

004-D: first repair corrects both lateral vectors. Forward visual change falls from 0.035807 to 0.034505, one measurement just above and one below the 0.035 threshold, with correct forward displacement. Second repair moves player from (2.5,2.5) to (1.5,1.5), enemy from (7.5,2.5) to (4.5,1.5), and doubles FOV from 60° to 120°. Forward passes, left strafe fails with forward +0.3/right -0.3. The patch changes geometry rather than lateral formula; the recorded association does not establish why cross-axis displacement occurred. Human final left strafe is negative, game playable. No repeated trials to estimate threshold stability.

013-D: first repair fixes strafes. Backward visual change remains 0.0325520833; second repair times out with unchanged source and final same visual ratio. 038-D: timeout unchanged source; backward ratio remains 0.0234375. 018-D: timeout leaves changed source: shared PLAYER_SPEED 3→5 (66.7% increase). Backward displacement remains approximately -0.75 and visual ratio exactly 0.005859375 in recorded diagnostic/final comparisons. No demonstrated improvement; no claim that speed change had no other effect. All three final backward human ratings positive.

024-D: Gatekeeper initially hypothesizes trigonometric mapping; all four translation probes report zero movement. Worker identifies actual dt unit mismatch and changes `(timestamp - lastTime)` to `(timestamp - lastTime) / 1000`. First repair fixes forward, exposes reversed lateral vectors; second repairs those. Backward remains correct signed displacement with visual ratio 0.0091145833. Both repair rounds together 188.339 s; final 13/14, playable.

## Gatekeeper validity and worker independence

Frozen `run-baseline-d.mjs`, functions `gatekeeperPrompt`, `parseGatekeeperDecision`, `repairPrompt`: reviewer has no source access or tools, receives original task, filenames and diagnostic summary, not full numerical metrics. It is instructed to make one bounded repair request and return JSON; parser validates shape, not semantics. Worker is explicitly told the hypothesis is not fact and to inspect source. This matters: the Gatekeeper is neither a code reviewer nor a trustworthy mathematical oracle.

Manual audit of the six repair objectives involving coordinate failures (including mixed evidence): five explicitly give the reversed lateral formula (004-D/1, 011-D/1, 013-D/1, 024-D/1, 024-D/2). Only 027-D/1 gives the correct formula. Under X east, Y south, angle zero east and clockwise positive, left is `(sin(theta), -cos(theta))`; right is `(-sin(theta), cos(theta))`. Despite the five erroneous instructions, four of those workers correct lateral vectors (004-D/1, 011-D/1, 013-D/1, 024-D/2), and the other (024-D/1) corrects the actual timing defect. These are source-confirmed outcomes, not claims about hidden reasoning. In particular 011-D succeeds despite a wrong reviewer objective, while 027-D succeeds with a correct one. The repair worker can recover from bad upstream advice, but such recovery is not guaranteed. Compare with plan-to-code propagation; do not infer relative causal effect from these small samples.

Fifteen Gatekeeper invocations, including 10 repair decisions, two accepts, two stops, one invalid JSON (029-D, no worker). Accepts follow 14/14; stops follow exhausted two-repair limit. These control decisions can be implemented deterministically under current policy, although deciding whether a failure is actionable and finding the actual defect may require further evidence or model judgment. The malformed decision is a protocol failure, not a repair failure. No counterfactual costs or success rates are claimed.

## Engineering implications (future experiments, not validated interventions)

- Separate deterministic outcome routing from probabilistic fault localization; reserve the model for ambiguity rather than rephrasing known verdicts.
- Include numerical signed displacement, visual threshold and observed value, units, and context in repair evidence; avoid promoting a threshold failure into a specific source defect without supporting evidence.
- Preserve original requirement priority; validate candidate mathematical rules with simple deterministic cardinal-direction cases. Timing units need an explicit shared contract. Do not prescribe blind generic patches: implementation structures differ.
- Keep patches bounded and re-run independent regression checks; consider retaining verified checkpoints and rejecting regressions under an explicit policy, rather than automatically maximizing the count of passing checks. A rollback policy has not been tested; 004-D illustrates why check counts alone are insufficient.
- Distinguish low-confidence measurement failures from known semantic defects, and improve development feedback and verifier negative fixtures before tuning thresholds. Retrospective cost partition is not a forecast of savings from skipping those repairs.

## Limitations

One task, model and orchestration configuration, ten D trials; descriptive retrospective analysis. No random repair/no-repair assignment, no rerun, no new model inference, no intermediate human assessments, no original screenshots in the archive. Cannot establish repair-induced human quality improvement, causal timing savings or repeatability of visual threshold failures. The original verdicts remain unchanged. The JSON includes source diff excerpts for private audit; do not automatically publish it. Script compilation and identical repeated JSON generation verified. Source-level manual interpretations are documented in this report and the underlying diffs/decisions are retained in JSON. No further scope added to Phase 1.
