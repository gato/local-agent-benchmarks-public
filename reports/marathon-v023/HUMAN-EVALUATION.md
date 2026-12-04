# Marathon v023 — Combined locked human evaluation

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


## Scope and provenance

This retrospective analysis follows `BLIND-REVIEW-RUBRIC.md` v1.0. The frozen experiment used one DOOM-inspired browser-game task, one model/configuration (unsloth/Qwen3.6-35B-A3B-GGUF, UD-Q4_K_XL, context 65536, thinking off), ten interleaved attempts per architecture, and verifier browser-game-semantic v0.2.3. The four architectures are A monolithic, B plan and implement in the same session, C sequential fresh workers, and D fresh workers with diagnostic and repair cycles. Human ratings concern final artifacts, not intermediate D checkpoints.

The review was locked at 2026-11-29T18:59:30.867130+00:00. Inputs:

- `marathon-v023-deep-forensics.zip`: SHA-256 `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`.
- `joined-review.json`: SHA-256 `215abe46e6b77e62d34756b2daf0e492d50e5a33b41adce93c5d72f3a8e81f25`.
- `joined-review.csv`: SHA-256 `730408fa04cfb9eba5e9c0f9e9ce1c73276cfc024859998f103afe5a9c0ca11c`.
- Frozen commit `4aa67587215c5d31f8136211a09a1a2d1030e3e3`.

The analysis checks 44 unique review IDs, 40 original slots, all exported CSV fields against JSON, rubric subtotal calculations, all nine frozen repository source hashes, all 40 evaluation statuses/durations/architectures, all 38 final artifact hashes (both verifier and copied-inventory conventions), and 532 checklist statuses against the archived verdicts. Four repeated artifacts match their original inventory and evaluation metadata. These checks authenticate consistency with supplied evidence, not the original lock ceremony or actual reviewer behavior; the private mapping and lock inputs were not independently re-audited here.

No application or archived shell command was executed. No new inference or human review was performed. Historical scores and verdicts are unchanged. Raw reviewer notes and private paths are not exported by the new analysis script; slot-level ratings remain private research data.

## Method

The primary unit is the original experimental attempt (n=40). Exclude four hidden repeats from all architecture comparisons. Keep missing submissions as missing, not as invented zero subjective ratings. Practical playability is an independent yes/no/unknown judgement; the checklist comprises 14 human-observable proxies for verifier criteria, not identical tests. Quality ratings are 0–4 weighted by the original rubric: movement 15, combat 15, completeness 15, stability 10, camera 5; world, graphics, enemies and polish 10 each. Each subtotal is null if any constituent rating is unassessable. Composite requires both subtotals. All statistics are descriptive. No hypothesis tests or causal estimates are used.

## Delivery, acceptance and practical playability

| Architecture | Attempts | Delivered | Automated PASS | Human yes | Human no | Human unknown | Agent minutes |
|---|---:|---:|---:|---:|---:|---:|---:|
| A | 10 | 10 | 4 | 7 | 3 | 0 | 73.7413 |
| B | 10 | 10 | 2 | 4 | 6 | 0 | 99.5934 |
| C | 10 | 10 | 3 | 6 | 4 | 0 | 361.4577 |
| D | 10 | 8 | 2 | 8 | 0 | 2 | 356.7739 |
| Total | 40 | 38 | 11 | 25 | 13 | 2 | 891.5662 |

25/40 attempts were playable; 25/38 delivered artifacts were playable. D delivers the highest observed number of playable games, all eight delivered artifacts, but has two missing submissions. A has the highest strict PASS count and greatest observed efficiency. No human pre-repair ratings exist, so D's playability cannot be attributed causally to repair.

| Automated verdict | Human yes | Human no | Unknown |
|---|---:|---:|---:|
| PASS | 10 | 1 | 0 |
| FAIL | 15 | 10 | 0 |
| CONTRACT_FAIL | 0 | 1 | 0 |
| INCONCLUSIVE | 0 | 1 | 0 |
| NO_SUBMISSION | 0 | 0 | 2 |

23 original reviews report yes on all 14 human checklist items (10 automated PASS, 12 FAIL, one INCONCLUSIVE); two of these, 033-A and 034-C, are rated unplayable. Checklist completion, practical playability and formal acceptance are distinct outcomes.

## Execution efficiency

| Architecture | Minutes/PASS | Minutes/playable | Playable/hour | Playable quality points/hour |
|---|---:|---:|---:|---:|
| A | 18.44 | 10.53 | 5.70 | 252.23 |
| B | 49.80 | 24.90 | 2.41 | 108.44 |
| C | 120.49 | 60.24 | 1.00 | 46.48 |
| D | 178.39 | 44.60 | 1.35 | 55.71 |

Denominator is summed archived agentDurationMs across all ten attempts, not just successes; not physical inference time, total experimental wall-clock time, energy or monetary cost. A delivers 2.36x B, 5.72x C and 4.23x D playable games per recorded agent hour. The secondary exploratory metric sums composite scores of playable artifacts divided by total agent hours (all playable artifacts have complete scorecards); missing or unplayable artifacts contribute no delivered playable value, not imputed ratings. A/D ratio 4.53. Subjective score aggregation is a modeling choice, not a standardized productivity metric.

## Subjective quality and coverage

| Architecture | Functional mean (n) /60 | Product mean (n) /40 | Composite mean (n) /100 | Composite median | Playable mean (n) | Playable median |
|---|---:|---:|---:|---:|---:|---:|
| A | 22.875 (10) | 11.25 (10) | 34.125 (10) | 41.875 | 44.286 (7) | 42.5 |
| B | 19.028 (9) | 10.75 (10) | 29.861 (9) | 43.75 | 45 (4) | 45 |
| C | 24.75 (10) | 12.25 (10) | 37 (10) | 40.625 | 46.667 (6) | 46.875 |
| D | 28.281 (8) | 13.125 (8) | 41.406 (8) | 40 | 41.406 (8) | 40 |

37 composite scores; B012 lacks a complete functional subtotal but has product score; D006 and D035 lack submissions. B component means must not be added as if they were calculated over identical samples. D's higher available-case mean is affected by delivery selection. Playable-only comparison also conditions on a post-treatment outcome. No robust ordering of underlying quality can be inferred. Best scores: 017-A and 025-C (55, both FAIL), 018-D (53.75, FAIL), 010-A (52.5, PASS), 008-C and 027-D (50, PASS), 014-C (50, FAIL). No game exceeds 55/100 on this rubric.

## Checklist agreement

Of 532 paired entries on delivered artifacts, 450 have both a conclusive automated status and a definite human answer. 410 agree (387 PASS/yes and 23 FAIL/no), 40 disagree (26 FAIL/yes and 14 PASS/no), 82 are other (73 automated INCONCLUSIVE plus nine conclusive automatic with human unknown). The additional 28 possible checks on missing submissions have no paired evaluation. Agreement is 410/450 = 91.11%, not verifier accuracy. Dominance of positive checks and within-game dependence limit interpretation.

| Check | Agreement | Disagreement | Other |
|---|---:|---:|---:|
| Browser loads | 36 | 2 | 0 |
| Runtime clean | 34 | 3 | 1 |
| Interactive start | 34 | 2 | 2 |
| Visible 3D | 33 | 1 | 4 |
| Forward | 27 | 4 | 7 |
| Backward | 18 | 13 | 7 |
| Strafe left | 26 | 5 | 7 |
| Strafe right | 25 | 6 | 7 |
| Turn left | 31 | 0 | 7 |
| Turn right | 30 | 1 | 7 |
| Weapon fires | 30 | 1 | 7 |
| Enemy takes damage | 29 | 0 | 9 |
| Enemy defeated | 28 | 1 | 9 |
| HUD unobstructed | 29 | 1 | 8 |
| Total | 410 | 40 | 82 |

29/40 disagreements involve movement or turning (4+13+5+6+0+1). Backward accounts for 13, including 12 automatic FAIL/human yes. Movement-only nonpasses: 001-A, 002-B, 004-D, 007-A, 013-D, 014-C, 017-A, 018-D, 019-C, 022-C, 024-D, 025-C, 029-D, 032-C, 034-C, 038-D. Eight of these fail exclusively the visual corroboration threshold despite correct recorded direction predicates: 001-A, 007-A, 013-D, 017-A, 018-D, 024-D, 025-C, 038-D. All eight were playable and received 14/14 human yes. This is post-hoc grouping, not a revised pass rate. See `OBSERVATION-INTERFACE.md` for threshold sensitivity and limitations. Reducing the threshold would not guarantee correct rendering.

## Selected disagreements and post-lock reviewer clarification

- 005-B: automated PASS, human unplayable (28.75/100); all four translations and perceived runtime cleanliness rejected. Human notes describe the world moving incorrectly. Prior source inspection in `OBSERVATION-INTERFACE.md` identified a helper calculating cotangent where tangent is expected. Correct telemetry and changing pixels do not establish correct visual geometry. This analysis does not execute the game or prove the full causal explanation.
- 033-A: INCONCLUSIVE, human 14/14 yes but unplayable (31.25/100); prior source audit identified observation getter failure before enemy initialization. Human notes also describe enemy rendering and difficulty problems.
- 034-C: human notes describe uppercase-only keyboard handling; automated lowercase inputs produced zero displacement. Human checklist yes does not establish compliance with intended inputs; practical playability no.
- 020-B: automatic strafe FAIL/human yes for both directions; signed lateral displacement is correct but visual change insufficient. Human notes report walls not rendered, and practical playability no. This is not a clean threshold-only application failure.
- 002-B and 029-D: A produces positive rightward displacement (+0.8 and +0.5334 respectively), D negative (-0.8 and -0.5334); zero recorded rotation. Human yes on all four strafe checks. Earlier source inspection confirmed reversed vectors. 014-C, 019-C and 022-C have reversed movement rejected by the reviewer. After unblinding, reviewer stated that their typical FPS navigation uses forward motion and turns rather than strafing and that attention could explain missed direction errors. This clarification was not part of the locked record; no scores were changed and no additional gameplay review was performed. Two confirmed missed reversed-strafe cases do not establish that every other observation was correct.

## Within-reviewer consistency

| Slot | Original composite | Repeat composite | Absolute difference | Checklist exact agreement | Quality item exact agreement | Queue position gap |
|---|---:|---:|---:|---:|---:|---:|
| 030-A | 0 | 0 | 0 | 12/14 | 9/9 | 22 |
| 027-D | 50 | 46.25 | 3.75 | 14/14 | 8/9 | 1 |
| 003-C | 43.75 | 42.5 | 1.25 | 14/14 | 7/9 | 3 |
| 025-C | 55 | 46.25 | 8.75 | 14/14 | 5/9 | 43 |

4/4 playability agreement, 54/56 checklist exact agreement (96.43%; includes unknown as a category), 29/36 quality-item exact agreement (80.56%), mean absolute composite difference 3.4375/100. Some repeats occur before the designated original; gaps are absolute queue-position differences, not elapsed times. Two pairs are very close together. These four pairs provide limited evidence of within-reviewer consistency, not independent ratings or a general reliability estimate. Difference of a few quality points between architectures should not be overinterpreted.

## Product observations

Human-observed enemy count (not source count): A: 5 games with 2–5, 3 with 6+, 2 unknown. B: 7 with 2–5, 3 unknown. C: 7 with one, 1 with 2–5, 2 unknown. D: 7 with one, 1 with 2–5, 2 missing. All 14 single-enemy observations are C/D; the reviewer was already aware of some aggregate enemy-count patterns before blind review, so this is not fully independent corroboration of source analysis. See `REQUIREMENTS-COVERAGE.md`. Overall maps: 23 rooms, five multiroom, two complex, eight unknown, two missing. Textures: 26 no, six mixed, one yes, five unknown, two missing. Descriptive observations do not imply requirements violations or quality superiority by themselves.

## Limitations and interpretation

One reviewer, one task, one model/configuration, ten attempts per architecture; the reviewer knew some earlier aggregate findings, not the individual identity mapping according to the review procedure. No independent audit of adherence to the blind procedure or OS-level isolation is possible from the joined export. Human review uses a synthetic HTTP origin rather than the verifier file origin. Visible runtime cleanliness is not a console audit. Human inputs, camera geometry and observation durations differ from controlled automated probes. Recorded play_seconds include interruptions and cannot establish active review duration or productivity. Hidden repeats are few, not independent experimental observations. No intermediate D human scores; no inference about causal effect of repairs. Missing scores remain missing. All efficiency estimates are descriptive, with no uncertainty interval or generalization to frontier models. The source-level explanations above draw on prior forensic reports, and the new script reproduces aggregation and archived measurement extraction, not full semantic adjudication of every discrepancy.

## Conclusion

The human evaluation supports three complementary findings: D has the highest observed absolute playable yield, A has the highest strict pass yield and markedly better execution-time efficiency under either acceptance definition, and no architecture establishes a large perceived quality advantage among playable artifacts. The verifier and human review have distinct strengths and failure modes. Neither should replace the other. The central engineering question is how to convert fixed model capability and computational expenditure into verified useful outcomes, not how to maximize agent activity. No new intervention is established by these observations.

## Reproduction

Run from the private repository root:

```bash
python3 scripts/analysis/analyze_human_evaluation.py \
  ~/marathon-v023-deep-forensics.zip \
  ~/local-agent-runs/v023-human-results/joined-review.json \
  --csv ~/local-agent-runs/v023-human-results/joined-review.csv \
  --output /tmp/human-evaluation.json

diff reports/marathon-v023/human-evaluation.json /tmp/human-evaluation.json
```

Python standard library only (Python 3.9+). Generated JSON retains per-slot ratings, per-check cross-tabulations, disagreement metrics, repeat differences, provenance and distributions. Raw joined records remain outside Git. Keep this bundle private pending curated release review.
