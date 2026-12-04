# Local Agent Benchmarks — Marathon v023

Companion research materials for **[Getting More Miles per Gallon from Local LLMs, Part I](https://gato.github.io/research/more-miles-per-gallon/)**.

**Author:** Marcelo Glezer · **Release:** v1.0.0

This independent practitioner investigation examines how different execution policies affect the productivity of a fixed local coding model. The benchmark asks an agent to build a self-contained browser-based first-person game prototype. It measures tested behavior and practical playability, not commercial game quality.

## Results

40 interleaved attempts, 10 per policy. The same quantized model, Apple M4 Pro (48 GB), Pi harness and frozen behavioral verifier were used throughout.

| Policy | Delivered | Human-rated playable | Strict automated PASS | Total agent minutes | Minutes/playable | Minutes/PASS |
|---|---:|---:|---:|---:|---:|---:|
| A — Continuous | 10 | 7 | 4 | 73.74 | 10.53 | 18.44 |
| B — Plan and implement | 10 | 4 | 2 | 99.59 | 24.90 | 49.80 |
| C — Fresh workers | 10 | 6 | 3 | 361.46 | 60.24 | 120.49 |
| D — Workers and repair | 8 | 8 | 2 | 356.77 | 44.60 | 178.39 |

Totals: 38 delivered prototypes, 25 human-rated playable, 11 strict automated PASS, 891.57 agent minutes. Efficiency denominators include time spent on unsuccessful attempts. The small, single-task comparison evaluates complete execution policies rather than isolated causal interventions. Human engineering effort, infrastructure cost and energy consumption were not systematically measured.

## Start here

- [Public attempt records (CSV)](reports/marathon-v023/data/attempts.csv) and [full projected attempt records (JSON)](reports/marathon-v023/data/attempts.json).
- [Consolidated technical report](reports/marathon-v023/CONSOLIDATED-RESEARCH-REPORT.md).
- [Publication audit and claim traceability](reports/marathon-v023/PUBLICATION-AUDIT.md).
- [Data dictionary and projection policy](reports/marathon-v023/data/README.md).
- [Reproducibility and evidence boundaries](REPRODUCIBILITY.md).
- [Frozen benchmark prompt](verifier-v02/tasks/doom/greenfield/marathon-prompt-v02.txt) and [verifier source](verifier-v02/verifier/browser-game/verify-v02.mjs).

Read the [companion article](https://gato.github.io/research/more-miles-per-gallon/) for the investigative narrative and practical engineering implications.

## Verify the published measurements

From the repository root, with Python 3 (standard library only):

```sh
python3 scripts/verify_public_release.py
```

This recalculates primary outcomes and selected forensic quantities from the **public derived records**, checks agreement between CSV and JSON records, and verifies the nine frozen source hashes. It does not execute generated applications, call a model or require the private archives.

## Detailed research reports

| Investigation | Report | Public data projection |
|---|---|---|
| Plan-to-code propagation | [Report](reports/marathon-v023/PLAN-TO-CODE-PROPAGATION.md) | [JSON](reports/marathon-v023/data/plan-propagation.json) |
| Requirements coverage | [Report](reports/marathon-v023/REQUIREMENTS-COVERAGE.md) | [JSON](reports/marathon-v023/data/requirements-coverage.json) |
| Static complexity | [Report](reports/marathon-v023/STATIC-COMPLEXITY-POST-LOCK.md) | [JSON](reports/marathon-v023/data/static-complexity-POST-LOCK.json) |
| Test validity | [Report](reports/marathon-v023/TEST-VALIDITY.md) | [JSON](reports/marathon-v023/data/test-validity.json) |
| Repair precision | [Report](reports/marathon-v023/REPAIR-PRECISION.md) | [JSON](reports/marathon-v023/data/repair-precision.json) |
| Implementation churn | [Report](reports/marathon-v023/IMPLEMENTATION-CHURN.md) | [JSON](reports/marathon-v023/data/implementation-churn.json) |
| Tool error recovery | [Report](reports/marathon-v023/TOOL-ERROR-RECOVERY.md) | [JSON](reports/marathon-v023/data/tool-error-recovery.json) |
| Observation interface | [Report](reports/marathon-v023/OBSERVATION-INTERFACE.md) | [JSON](reports/marathon-v023/data/observation-interface.json) |
| Worker stopping | [Report](reports/marathon-v023/WORKER-STOPPING.md) | [JSON](reports/marathon-v023/data/worker-stopping.json) |
| Human evaluation | [Report](reports/marathon-v023/HUMAN-EVALUATION.md), [rubric](reports/marathon-v023/BLIND-REVIEW-RUBRIC.md) | [JSON](reports/marathon-v023/data/human-evaluation.json) |
| Earlier failure and repair analyses | [Failure profile](reports/marathon-v023/FAILURE-PROFILE.md), [D forensic report](reports/marathon-v023/D-FORENSIC-REPORT.md), [follow-up](reports/marathon-v023/DEEP-FORENSICS-FOLLOWUP.md) | [Failure](reports/marathon-v023/data/failure-analysis.json), [D](reports/marathon-v023/data/d-analysis.json), [follow-up](reports/marathon-v023/data/deep-followup.json) |
| Related work | [Review](reports/marathon-v023/RELATED-WORK-AND-METHODOLOGY.md) | — |

The historical reports retain their original scope, dates and interpretations; their archive-specific commands require private inputs. Some earlier observations were refined by later investigations. Consult the consolidated report and the audited article for the final interpretation. Machine-readable projections omit raw transcript text, source diffs, full generated implementations, private paths and free-text review notes. They are **not** byte-identical replacements for the private analysis outputs.

## Research boundaries

Original archives, session histories, generated games, model weights, raw reviewer notes and private development history are not distributed. Public readers can inspect the frozen source, reaggregate disclosed measurements, inspect the analysis methods and challenge the interpretation. They cannot independently reconstruct every historical classification or replay original game behavior from this repository alone.

The release contains all nine archived, hash-pinned source files and eight additional files recovered from the same frozen revision, including the original marathon launcher, dependency manifests, task definition and four offline regression tests. The original launcher requires private Git ancestry and the runners expect a readable reference game for sandbox preflight. The reference and crash fixtures remain private. See [REPRODUCIBILITY.md](REPRODUCIBILITY.md) for the distinction between historical source inspection and a separately identified fresh-run adaptation. Do not execute untrusted agent outputs on a host containing sensitive files; the historical runner's repository-denial sandbox is not full isolation.

## Disclosures

This research was conducted independently in a personal capacity. The views and conclusions are the author's own and do not represent any employer or affiliated organization. AI tools assisted software development, experimental analysis and editorial preparation under author direction and review. The original task references DOOM solely as technical inspiration; this research is not affiliated with, sponsored by or endorsed by id Software, Bethesda Softworks or their affiliates. No generated game implementations are distributed in this release. Referenced trademarks belong to their respective owners.

## License and citation

Original software is licensed under MIT; original research content and released datasets are licensed under CC BY 4.0. See [LICENSE.md](LICENSE.md) for the scope, full license texts and attribution requirements.

For citations, see [CITATION.cff](CITATION.cff). The canonical companion repository is [https://github.com/gato/local-agent-benchmarks-public](https://github.com/gato/local-agent-benchmarks-public); the publication date is recorded when the release is published. The historical source revision and data fingerprints are recorded in [provenance/](provenance/).
