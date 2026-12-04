# Static complexity — v023 (open only after blind review lock)

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Embargo:** architecture and verdict aggregates below may bias the human review. No individual slot identifiers or source snippets are included.

## Method

Archive SHA-256: `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`. Frozen revision: `4aa67587215c5d31f8136211a09a1a2d1030e3e3`. Acorn 8.15.0, Node v22.16.0. All 40 evaluation records, 9 frozen source files and 38 submitted artifact fingerprints validated. Two missing submissions excluded from source metrics. Inline executable scripts parsed as script/module according to HTML attributes; no submitted JavaScript executed.

## Medians by architecture (final submissions only)

| Metric | A | B | C | D |
|---|---:|---:|---:|---:|
| js bytes | 24,853.00 | 27,015.50 | 39,353.00 | 36,253.50 |
| comment bytes | 2,321.00 | 4,586.50 | 11,223.00 | 9,977.50 |
| lexical tokens | 6,771.00 | 6,490.00 | 7,137.00 | 6,847.00 |
| ast nodes | 5,153.00 | 4,809.00 | 5,513.00 | 5,411.50 |
| functions | 28.00 | 28.50 | 32.00 | 27.00 |
| decision points | 107.50 | 112.50 | 112.50 | 120.00 |
| decisions per 1000 ast nodes | 21.60 | 23.54 | 21.52 | 22.45 |
| max nonwrapper function lines | 137.50 | 111.50 | 130.00 | 123.00 |
| max nonwrapper function decisions | 22.50 | 29.50 | 22.50 | 22.50 |
| max control nesting | 4.00 | 4.50 | 4.00 | 5.50 |

## Medians by historical verdict

| Metric | PASS (11) | non-PASS (27) |
|---|---:|---:|
| js bytes | 28,477.00 | 30,947.00 |
| comment bytes | 4,669.00 | 6,461.00 |
| lexical tokens | 6,820.00 | 6,725.00 |
| ast nodes | 5,186.00 | 4,978.00 |
| functions | 30.00 | 28.00 |
| decision points | 114.00 | 114.00 |
| decisions per 1000 ast nodes | 22.25 | 22.44 |
| max nonwrapper function lines | 113.00 | 130.00 |
| max nonwrapper function decisions | 18.00 | 27.00 |
| max control nesting | 4.00 | 5.00 |

## Interpretation

- Source-byte differences are much larger than differences in lexical token counts and AST nodes. In particular C versus A: median JS bytes 39,353 versus 24,853; lexical tokens 7,137 versus 6,771; AST nodes 5,513 versus 5,153; comment bytes 11,223 versus 2,321. These are separate medians, not a decomposition of a median artifact. Comments may be useful documentation, repetitive scaffolding or misleading claims; their value is not measured.
- Median decision-point counts and density are similar across architectures. This does not establish equivalent behavior or maintainability.
- PASS submissions have lower median maximum non-wrapper function decision counts (18 versus 27) and control nesting (4 versus 5). Exploratory association, pooled across arms; neither causation nor a predictive rule is established.
- No architecture has demonstrated superior maintainability on these metrics alone. Feature richness, coupling, duplication and actual contract correctness need separate measurements.

## Metric definitions and limitations

Lexical tokens exclude EOF and comments; these are parser tokens, not model tokens. AST nodes count visited syntax nodes. Decision points count if/loop/catch/conditional nodes, non-default switch cases and &&/||/?? expressions. This is a syntactic branching proxy, not a full control-flow graph or standardized cyclomatic complexity implementation. Function-local decisions exclude nested function bodies. Control nesting counts the listed control structures and switch, resetting at function boundaries. Wrapper exclusion recognizes direct top-level immediately invoked function expressions only. Comment bytes include delimiters. Nonblank lines include comments. Top-level variables count declaration entries, not individual destructured names. Metrics do not evaluate inline HTML event attributes, semantic coupling, dead code, duplication, security or runtime behavior. All comparisons are descriptive and post hoc; D includes repaired final submissions. No missing artifact is assigned zero complexity.

## Reproduce

```sh
python3 scripts/analysis/analyze_static_complexity.py /path/to/marathon-v023-deep-forensics.zip --acorn /path/to/node_modules/acorn --output static-complexity-POST-LOCK.json
```

Install Acorn 8.15.0 in a separate analysis environment if needed. No dependencies should be added to the frozen benchmark configuration. Keep the output unread until ratings are locked.
