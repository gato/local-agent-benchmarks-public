# Related work and methodological review

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


Marathon v023 — companion to `CONSOLIDATED-RESEARCH-REPORT.md`.
Review date: 30 November 2026. Internal research record, not the public article.

## Scope and evidence standard

This is a targeted narrative literature review for a practitioner publication, not a systematic review or meta-analysis. Sources were selected for direct relevance to harness cost, context management, agent interfaces, repair, termination and evaluator validity. Primary arXiv abstracts and official engineering articles were inspected; this is not a full-text replication or independent validation of each paper. Preprint results are attributed to their authors. No cross-study performance ranking is attempted. The frozen v023 report is the basis for all internal observations.

## Related work

| ID | Source and type | Reported contribution | Relationship to v023 and boundary |
|---|---|---|---|
| R1 | Zhao, Poskitt, Lo, *Pairing Matters: Performance, Failures, and Efficiency in Lightweight Coding Agents*, 23 Oct 2026, [arXiv:2610.32131](https://arxiv.org/abs/2610.32131), preprint | Six harnesses, three lightweight models, 100 SWE-bench Verified tasks, 1,800 graded runs; reported within-model resolution differences up to 44 percentage points and over 20-fold charged-token differences per resolved task. | Closest deployment-oriented comparison. Our four policies within Pi, one greenfield task, consumer hardware and paired human observations complement rather than supersede this larger study. Their charged tokens are not our session-history counters. |
| R2 | Fan et al., *An Empirical Study of Harness Design for Coding Agents*, 17 Sep 2026, [arXiv:2609.20804](https://arxiv.org/abs/2609.20804), preprint | Varies planning, action space and context management in a fixed execution loop; 176 matched settings across four models and two benchmarks. Reports dependence on context budgets and model capability. | Supports component-level Phase 2 ablations. Our C/D fresh sessions are not equivalent to their context-management strategies; no implementation phase exhausted its deadline, and A used no recorded compaction. |
| R3 | Justin Young, Anthropic, *Effective harnesses for long-running agents*, 26 Nov 2025, [official article](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents), engineering case study | Initialization, progress records, feature lists, Git checkpoints and behavioral testing across sessions. | Direct precedent for structured handovers. Our C/D preserve files but lack the cumulative verified progress record. Not a replication or refutation of this approach. |
| R4 | Cemri et al., *Why Do Multi-Agent LLM Systems Fail?*, 17 Mar 2025, [arXiv:2503.13657](https://arxiv.org/abs/2503.13657), research paper | Fourteen failure modes across specification/design, inter-agent misalignment and verification/termination; five frameworks and over 150 tasks. | Our reversed movement instructions, incompatible time units and unresolved failures are concrete instances consistent with these categories. Our sequential same-model sessions are not all multi-agent systems in the same sense. No claim of a novel taxonomy. |
| R5 | Yang et al., *SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering*, 2024, [arXiv:2405.15793](https://arxiv.org/abs/2405.15793), research paper | Agent-oriented interfaces for editing, navigation and test execution. | Supports accessible browser tests and bounded edits. No evidence that replacing Pi with SWE-agent would improve this task. |
| R6 | Xia et al., *Agentless: Demystifying LLM-based Software Engineering Agents*, 2024, [arXiv:2407.01489](https://arxiv.org/abs/2407.01489), research paper | Constrained localization, repair and patch validation instead of unrestricted autonomous orchestration. | Precedent for deterministic routing and focused repair. Existing-repository repair differs from greenfield generation; historical leaderboard numbers are not contemporary comparisons. |
| R7 | Ryan Lopopolo, OpenAI, *Harness engineering: leveraging Codex in an agent-first world*, 2026, [official article](https://openai.com/index/harness-engineering/), engineering case study | Agent-legible repositories, browser observability and mechanical constraints; also describes fewer blocking merge gates in a high-throughput setting. | Supports enforceable invariants and feedback accessibility, while warning against equating discipline with additional bureaucracy. Not a controlled comparison with our local hardware. |
| R8 | Anthropic, *Demystifying evals for AI agents*, Jan 2026, [official article](https://www.anthropic.com/research/demystifying-evals-for-ai-agents), engineering guidance | Distinguishes outcome and transcript evaluation and combines code-based, model-based and human graders. | Supports our separation of process completion, strict acceptance and usability; neither human nor automated verdict is universal ground truth. |
| R9 | *Benchmarks as Software: Terminal-Bench and the Case for Continuous Benchmarks*, Nov 2026, [arXiv:2611.08417](https://arxiv.org/abs/2611.08417), preprint | Describes ongoing benchmark validation using artifacts, traces, oracle checks and human-reviewed repairs. | Strong precedent for our verifier negative fixtures and versioned improvements. Preserve v0.2.3 outcomes; improvements belong to future benchmark versions. |
| R10 | *Terminal-Bench: Benchmarking Agents on Hard, Realistic Tasks in Command Line Interfaces*, Jan 2026, [arXiv:2601.11868](https://arxiv.org/abs/2601.11868), research preprint | Terminal-Bench 2.0 comprises 89 tasks inspired by real terminal workflows. | Breadth and task diversity differ from our repeated single-task case study. Our results are not a general coding leaderboard. |

## Positioning and contribution

Harness effects, context handovers, agent-oriented tools, constrained repair and termination failures are already established research topics. Do not claim discovery of these principles, or priority for demonstrating harness effects at fixed model capability. Our contribution is a documented case study of how four execution policies behave with one quantized local model, connecting the cost of unsuccessful attempts to source-level failure mechanisms, historical checkpoints, tool traces, deterministic acceptance and human usability. The detailed artifact-level audit is useful precisely because aggregate scores alone cannot reveal these mechanisms. This is complementary evidence, not proof that our proposed interventions work.

## Methodological review

| Dimension | Assessment | Publication treatment |
|---|---|---|
| Controlled settings | Same model identifier, quantization, host, task, verifier and Pi version; interleaved schedule. | Describe as a fixed-setting comparative case study, not randomized trial. Exact backend build and sampling state are missing. |
| Policy confounding | A/B/C/D vary bundled prompts, context handling, decomposition and budgets. D reserves repair time. | Attribute observed differences to whole policies, not isolated causal mechanisms. |
| Sample size | Ten attempts per arm, one task. | Report counts and descriptive throughput; no reliable population ranking or significance claims. Repeats are not independent tasks. |
| Cost accounting | Evaluation-record agent durations, including failed attempts; observed output counters. | Distinguish elapsed execution from inference time, tokens from energy or money. Use canonical timing definition throughout. |
| Outcome validity | Fourteen frozen predicates; observed visual and observation-contract weaknesses. | Report strict PASS and playability separately; threshold replay is exploratory and never replaces verdicts. |
| Human review | One identity-blinded reviewer, four duplicate pairs, previous aggregate knowledge, post-lock strafe clarification. | Say identity-blinded, not double-blind; disclose different browser origin and viewport; no inter-rater reliability claim. |
| Forensic classification | Manual semantic labels plus reproducible source extraction and lexical markers. | Identify evidence level; do not treat all tool activity as waste, all claims as false or line retention as correctness. |
| Repair inference | Two confirmed conversions, no human pre-repair ratings, no matched alternate repair cohort. | Report marginal worker cost and full policy cost separately; no causal claim about Gatekeeper or hypothetical savings. |
| Reproducibility | Frozen revision, prompt identity, archive hashes, 184 cross-report checks reproduced locally. | Distinguish historical audit from rerunning stochastic generation; private raw records limit independent external historical verification. |
| Security and IP | Targeted restrictions are not hostile-code isolation; generated games and traces private. | No claim of sandbox security, licensing clearance or employer approval. Curated release requires separate review. |

## Article claim rules

- Lead with the observed efficiency and yield tradeoff: A 4/10 strict and 7/10 playable; D 2/10 strict and 8/10 playable; 10.53 versus 44.60 minutes per playable game. These are aggregate sample ratios, not future performance guarantees.
- Explain why the continuous baseline is important without claiming planning or decomposition inherently harms coding agents.
- Use the six of seven incorrect-plan propagation cases, 98.65% source retention, 60.76% visual-only repair expenditure and two verified conversions as concrete forensic illustrations, not independent samples or causal estimates.
- Distinguish technical compliance from product usefulness. The 005-B counterexample and eight visual-only cases illustrate complementary measurements, not a revised pass rate.
- Present deterministic decisions, persistent knowledge, accessible tests and bounded postconditions as future hypotheses. Do not imply our proposed improved Gateway has been benchmarked.
- Do not extrapolate to frontier models or imply mechanisms are exclusive to local inference. Local models are our laboratory; harness engineering is our subject.

## Publication recommendation

Use R1 and R2 to establish contemporary context; R3 and R4 to explain handover and failure mechanisms; R5/R6/R7 to motivate engineering intervention; R8/R9 for evaluation limitations. R10 is optional benchmark context. Keep citations adjacent to the claims they support. A practitioner article need not discuss all ten in its main narrative.

The review is intentionally bounded. Two additional leads, Mingbird (arXiv:2610.02001) and The Scaffolding Matters More Than the Interface (arXiv:2608.08654), appeared in secondary search results but their primary pages could not be retrieved during this review; they are not used to support claims. No exhaustive novelty search or full-paper methodological appraisal was performed. Recheck preprint versions and publication metadata before public release.

## Exit criteria

The literature positioning and methodological review are sufficient for drafting the practitioner article. No new experiments or dependencies are required for Phase 1. Remaining work: article draft, final claim/citation review, curated public repository and publication clearance, then publication. This companion does not modify the consolidated report or historical audit.
