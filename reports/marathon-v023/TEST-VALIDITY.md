# Marathon v023 — Deep dive 4: Test validity

> Public companion edition of a dated historical report. The findings and original denominators are retained. The [public data projections](data/) omit raw transcripts, generated implementations, free-text review notes and private paths. Archive-specific reproduction commands below require private inputs not supplied in this release. Later consolidated findings and the audited article take precedence over provisional interpretations or status statements in early reports.


**Status:** completed initial forensic audit, 29 November 2026. Post-hoc, descriptive case study. Human review locked; identifiers may now be disclosed within the private research repository. No new inference, no execution of archived commands or generated applications, and no changes to historical verdicts.

## Executive summary

The four execution policies generated substantially different volumes of validation activity, but the inspected activity often did not establish runtime correctness. All 38 final submissions parse as JavaScript; only 11 pass the frozen independent verifier, and 25 were rated practically playable by the human reviewer. Of 27 submitted non-PASS artifacts, 24 had earlier positive syntax-output markers. Thirty tool outputs in 19 slots contain explicit all-checks-pass phrases; 14 of those slots nevertheless end in automated non-PASS, and seven were rated unplayable. These are historical signal/outcome comparisons, not matched-scope false-positive rates.

The audit identified 39 reviewed attempts to execute application-derived JavaScript in Node, spanning 11 slots. Most encountered parsing/extraction or environment/mock problems. Three used a truncated temporary artifact. One exposed a real application TypeError later reproduced by the independent verifier. Five browser launch attempts occurred in three C slots, but none demonstrated an asserted full gameplay interaction. The agents were often actively attempting validation; an effective test surface was missing or difficult to access. The evidence supports distinguishing (a) capability to implement, (b) ability to obtain reliable feedback, and (c) enforcement of negative evidence. It does not isolate a causal effect of adding development tests.

## 1. Inputs and integrity

- `marathon-v023-deep-forensics.zip`, SHA-256 `aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86`.
- `joined-review.json` and `joined-review.csv`, locked at `2026-11-29T18:59:30.867130+00:00`. Exact hashes are in the analysis JSON.
- Frozen commit `4aa67587215c5d31f8136211a09a1a2d1030e3e3`, verifier `browser-game-semantic` v0.2.3.
- Nine repository source hashes, all 40 independent evaluation records, all 38 final verifier submission hashes, and the copied human-review inventories were checked. The JSON/CSV were cross-checked for identifiers, automatic checks, human checklist, duration, playability, and functional/product scores. Four repetitions were excluded from outcome comparisons.
- 195 Pi JSONL histories; 1,976 recorded tool calls (681 Bash, 637 read, 363 edit, 178 grep, 67 ls, 48 write, 2 find). All Bash calls have a matched tool result; 55 have `isError=true`. The additional event streams are not counted as separate calls, avoiding duplicate accounting.

Reproduce (adapt input paths):

```bash
python3 scripts/analysis/analyze_test_validity.py \
  ~/marathon-v023-deep-forensics.zip \
  ~/local-agent-runs/v023-human-results/joined-review.json \
  --csv ~/local-agent-runs/v023-human-results/joined-review.csv \
  --check-syntax \
  --output /tmp/test-validity.json
```

The optional parser check was executed using Node v22.16.0, versus historical Node v26.8.1. It only parses extracted inline scripts with `node --check -`; it does not execute them. All 38 pass. Two runs of the analyzer yielded byte-identical JSON in the analysis environment. Without `--check-syntax`, parse fields are null. The code uses only Python standard-library modules plus optional Node. The report's manually interpreted case findings are supported by exact call IDs; the analyzer validates selected case anchors but does not automatically infer causal explanations. `call_ledger` lists every Bash call with slot, session basename, tool ID, flags, and hashes of command and output. It does not include full raw traces or game code. The archived session is the source of truth. This is a private research deliverable; sanitize per-slot metadata and source snippets before publishing any reduced export.

## 2. Classification scheme

| Level | Evidence target | Examples | What it cannot establish alone |
|---|---|---|---|
| L1 Syntax | Extracted source parses | `new Function(source)` without invocation, `node --check` | Runtime integration |
| L2 Structure | Expected text or structure exists | regex, `.includes`, named methods, state names | Correct implementation or invocation |
| L3 Data/design | Geometry, math, constants, or replicated logic | map clearance, copied movement functions, shot-count arithmetic | Actual live input/render/AI path |
| L4 Production execution | Real application-derived JS under Node with mocked or altered environment | `vm.runInContext`, `eval`, invoked dynamic function | Real browser behavior if APIs/lifecycle mocked |
| L5 Browser smoke | Target loads in browser | DOM dump, page error check | Behavioral correctness unless specifically exercised |
| L6 Behavioral integration | Real interaction plus independent expected outcome | Press keys, inspect signed movement/rendering, fire, assert state transition | All broader product qualities or untested requirements |

These are evidence types, not an absolute ranking of every test. A well-designed source-level data assertion can be the best test for a static invariant. A browser smoke test is valuable even if it is not a full integration test. The key is matching the claim to the evidence.

## 3. Quantitative command inventory

| Measure | A | B | C | D | Total |
|---|---:|---:|---:|---:|---:|
| Bash calls | 59 | 56 | 316 | 250 | 681 |
| Bash results with `isError=true` | 5 | 2 | 20 | 28 | 55 |
| Node mention, all calls | 35 | 26 | 182 | 150 | 393 |
| Node mention, `isError=false` | 30 | 24 | 169 | 127 | 350 |
| Syntax marker, non-error results | 14 | 11 | 91 | 67 | 183 |
| Source-pattern marker, non-error results | 22 | 20 | 133 | 84 | 259 |
| Explicit assert-style marker, non-error results | 0 | 0 | 0 | 0 | 0 |
| Reviewed Node application-execution attempts | 0 | 2 | 22 | 15 | 39 |
| Slots containing such attempts | 0 | 1 | 5 | 5 | 11 |
| Reviewed source-data calculations | 13 | 0 | 1 | 2 | 16 |
| Reviewed standalone/replica calculations | 1 | 2 | 11 | 8 | 22 |
| Browser launch attempts | 0 | 0 | 5 | 0 | 5 |
| Final submissions | 10 | 10 | 10 | 8 | 38 |
| Parse-only final passes | 10 | 10 | 10 | 8 | 38 |
| Non-PASS submissions with earlier syntax-positive output | 5/6 | 6/8 | 7/7 | 6/6 | 24/27 |

The Node/syntax/source-pattern/assert columns are **overlapping lexical markers**, not counts of tests. Source matching can extract JS rather than assert a property. A lack of the literal `assert(...)` pattern does not imply no assertions: custom `check`/`verify`, conditional logic, and explicit process exits exist. Positive syntax outputs are regex markers, not independent proof of earlier parser success. The manually reviewed source-data and standalone categories are lower bounds from inspected examples, not exhaustive prevalence estimates; failed attempts are included. The runtime list was obtained by screening dynamic execution candidates (`eval`, VM, invoked dynamic functions, direct script invocations); indirect execution could escape this coding. No direct browser tool appears among the recorded tool calls.

### 3.1 Application-code execution attempts

| Reviewed outcome | Calls |
|---|---:|
| Parse, extraction or harness error | 21 |
| Environment or mock error | 14 |
| Wrong/truncated source target | 3 |
| Confirmed application defect | 1 |
| Total | 39 |

These are attempted executions, including commands that failed before executing the application. Some intermediate syntax failures could have been real production syntax errors; we do not classify them all as test-infrastructure bugs. One foundation mock executed sufficiently to obtain a snapshot before a missing canvas method failed. No reviewed attempt established the complete gameplay lifecycle. Twenty-five of the 39 have `isError=false`, showing why the tool success bit cannot serve as a semantic test result. In 009-C the genuine `TypeError` was caught and printed, not propagated as a failing process result.

### 3.2 Browser attempts

| Slot | Archived command | Observed outcome |
|---|---|---|
| 009-C | `open -a` with `--dump-dom` | No observable output |
| 009-C | `open -a` with remote debugging | No observable output |
| 009-C | Python subprocess launching macOS Chrome and dumping DOM | Printed page load success; insufficient error predicate |
| 019-C | `chromium --headless --screenshot` | Executable missing |
| 022-C | `google-chrome --headless --dump-dom` | Executable missing |

Both missing-browser results were recorded with `isError=false`, because shell pipelines can return a successful final-command status even when an earlier executable fails. No recorded agent browser interaction successfully asserts movement, combat, or a full gameplay cycle. This conclusion refers to the observed historical command surface, not every possible action outside the archive. We do not infer that the host lacked a browser: the automated verifier successfully used its browser environment, and 009-C found the macOS Chrome installation. The missing ingredient was a convenient, correctly instrumented development testing interface.

### 3.3 Positive completion phrases and final outcomes

The following literal phrases are detected by the anchored `ALL_PASS` output regex: examples include “All checks passed”, “All movement tests passed”, “ALL REQUIREMENTS MET”. The regex includes narrower scoped checks, e.g. clearance. It excludes general assistant narrative and does not determine the intended scope. Thirty matched commands occurred in 19 distinct submitted slots.

| Measure | A | B | C | D | Total |
|---|---:|---:|---:|---:|---:|
| All-pass phrase tool outputs | 4 | 4 | 13 | 9 | 30 |
| Submissions with ≥1 such output | 4 | 4 | 7 | 4 | 19 |
| Of those, final automatic non-PASS | 3 | 4 | 4 | 3 | 14 |
| Of those, human unplayable | 2 | 3 | 2 | 0 | 7 |

The 14 and seven are not disjoint sets. These observations compare historical tool outputs (potentially local, early or partial) to final outcomes. They are **not a false-positive rate** for agent tests, because tested requirements and source versions differ. The exact case studies below establish stronger evidence of unjustified generalization than the aggregate marker counts alone.

## 4. Case-level evidence

All call IDs below are from the session JSONL records, and are locatable through `case_calls` or `call_ledger` in the accompanying JSON. The displayed source lines are final unless explicitly marked reconstructed D0. No new behavior was executed during the audit.

### 4.1 009-C — a real defect detected, then lost

- Call `hVQK0PgnrvL32bMn79uaNyDREIF8si7g`: mocked `requestAnimationFrame` synchronously calls the callback, producing recursion and maximum call stack exceeded.
- Call `VibZO1TAt9bhJ5RHavBDeU00y12ICdlS`: improved mock limits callback recursion; prints `ERROR: input.justPressed is not a function`, line 116. The result is `isError=false` because the error is caught and logged.
- Call `n46UZN18tewt8gY7AddLILeXgbt3iQwE`: reads the source around the failing `input.justPressed('Enter')` call.
- Call `GTxwFr1iQqglE5DtGE9A2QfdjqDQibZM`: runs Chrome using `--dump-dom`. It tests only `'SyntaxError' in stderr or 'ReferenceError' in stderr`, then searches HTML output. Prints `No JS errors detected` and `Page loaded successfully - HTML found in output`. It does not instrument browser page exceptions. It cannot establish the absence of the actual TypeError; we cannot know from the filtered output whether Chrome emitted the TypeError to stderr.
- Final source lines 62 and 90: `this.justPressed = {};` shadows `justPressed(code)`. The later method invocation therefore tries to call an object.
- Final independent verdict `CONTRACT_FAIL`, 1/14 PASS, `runtime_clean=FAIL`; reports the same `TypeError: input.justPressed is not a function`, at the final line 131. Human: unplayable, 0/100, notes black screen.
- Last integration worker reports “All checks pass” and claims the complete gameplay loop verified. The runtime defect remains in the final artifact.

A second validation issue in the same slot: call `DGmbcraUSaXjZMy7EUQ2UdTei3JCcshg` overwrites `/tmp/_doom_test.js` with prefix fragments while searching for syntax errors. Parsing arbitrary incomplete source prefixes is not a monotone test for locating an error. Subsequent calls `Tf4CKuT7GJVcNfoCxnaoZVD9ikBBzll8`, `dwH40v1lRivT2rJhMl3rojYy9PQ6Fy4w`, and `aGFB3J0O8JRd3g9CGDz2dpNov0QHNBng` execute the temporary file; the middle output reports “Total lines: 1”. Source markers are absent in the third, despite its execution-success message. The positive result is for the wrong target, not the application. This is a concrete artifact-identity problem.

Interpretation: the defect was detectable with ordinary runtime feedback; the process did not enforce resolution of the known failure. We cannot infer intent, and cannot attribute the outcome exclusively to fresh context. A persistent failing regression case and explicit unresolved-failure handover would address this mechanism in a future experiment.

### 4.2 024-D — the replica bypasses the integration defect

During the last implementation packet, calls `gaWZaV1FquxdSPrcn4HHND2mqdYqiiTS`, `SYg1fDUswBFzTKUM5fCsf3xSPbkyR6KE`, `Ml4TBg2h6axyMUvdczXXqBAGHfox0nik`, `RIGxCLnBhW8IoKRDRxLScJwxswfet2WC`, and `TYx73noGPJR5iIDxz4wtUa9YT7iO4hw0` attempt to execute application-derived logic. They fail on missing DOM, shell/harness syntax, or transformations of the application source. The worker switches to standalone replicas.

- Call `TIqiFYvuN9T9Fy02oxPhzhpI9ThDUARC` defines a separate game simulation, assigns state and updates combat counters itself, and treats some feature flags as `true`. Output: 71 passed, 1 failed. This is not a production end-to-end test.
- Call `ICoJHcmVrUBu7x5U4CFVFmdtDttIiKVH` executes another replica with `dt` manually supplied in seconds. Its output: `A move (strafe left, angle=0): pos=(2.50,5.30)`. Starting Y=2.50, positive Y is south/right when facing east. The test output exposes incorrect lateral direction but lacks an independently grounded sign assertion.
- Call `laGxkxjgKQMex1uPFtD91Iu3C1auv7af` combines structural checks and prior simulation claims, including hard-coded `true` for runtime cleanliness. Its final result is 59/63 passed, 4 failed. The worker's final summary dismisses all four as regex false positives, reports **63/63**, and says no changes needed. Some regex rotation failures may indeed be false positives; the strafe failure was not.
- Reconstructed diagnostic-00 source is independently authenticated against archived SHA-256 `4e1e6ca1048779ce6d43b25cf973ae167edc873fb2b1448d843b60e36c02cd3e` (filename bytes followed by file bytes). Line 247: `const dt = timestamp - lastTime;` (milliseconds consumed by per-second movement constants). Lines 260–261 reverse the strafe vectors relative to the specification. D0 independent verdict: 10/14, all four translations fail. Diagnostic-01 after unit conversion: 11/14. Diagnostic-02 after strafe repair: 13/14. Final remains non-PASS, with backward visual change insufficient; human rates playable, 43.75/100, confirms movement keys work.

Interpretation: the test harness eliminated the actual timing integration path and reused the same erroneous direction assumptions. The defect involved both interfaces between components and the independence of expected results. Distinguish the raw 59/63 and 71/72 outputs from the later narrative claim of 63/63. The previous deep follow-up's “worker reported all 63” refers to the narrative, not a successful recorded 63/63 execution.

### 4.3 019-C — a green message without a sufficient oracle

Call `C146RHTcxxoBnEjGQOO2RZ61BYdR5f7I` executes stand-alone movement logic on a copied world map. It uses `mX += -sinA; mY += cosA; // A (strafe left)`; under the required coordinate convention this points right. The supposed wall collision test simply prints whether a position is movable; it prints `true` although the comment expects blockage. The command ends with unconditional `console.log('\nAll movement tests passed ✓');`. The final actual movement logic retains the reversed A/D signs (lines 1137–1143). Independent verifier fails both strafe checks; the blind reviewer also answers no to both, but still rates the game playable, 40/100. This is evidence that detecting a contract violation and measuring practical usability are different endpoints.

### 4.4 034-C — structural validation misses input normalization

Call `T33pOFo0HN5Xfs3d7q5YUtDavuaPjvk4` declares a simulated runtime, constructs a transformed source string but instead manually simulates key logic, prints positive coordinate/movement claims, and reports `ALL INTEGRATION CHECKS PASSED`. Call `r01BPMbUVHexoHpkSu2vFpXZCnLqcORR` checks syntax and regex/source predicates and reports the same. Final source stores raw `e.key` (lines 180–181) and tests only uppercase `keysDown["W"]`, `"S"`, `"A"`, `"D"` (350–362). Normal lowercase key events therefore do not activate those paths. Independent verifier fails all four translations, while the reviewer reports that keys work only in uppercase, marks checklist movement yes after discovering that workaround, and rates the game unplayable, 31.25/100. A concrete behavioral test using ordinary key events would exercise a path these tests did not. The disagreement in checklist answers is explained by different conditions of interaction, not necessarily a verifier defect.

### 4.5 037-B and 005-B — structural checks cannot establish runtime or UX

- `037-B`, call `pkWaB51F0ta9ruujtWFBfrVokpmcdYK2`: compiles JavaScript and checks source strings, then prints unconditional `All checks passed!`. The independent verifier finds a runtime error involving `innerY`; human: unplayable, 0/100. Presence of `renderSprites` did not prove rendering works.
- `005-B`, call `QpAMfV0hrkNnNWZZmakslftzi9yLmRKr`: 25 structural predicates plus one syntax-positive message; final assistant claims 26 verification checks pass. The independent automated verdict is genuinely 14/14 PASS, but the reviewer reports the map moves with the player and considers movement fundamentally broken (unplayable, 28.75/100). Root cause has not been independently established in this audit. This motivates the separate observation-interface deep dive rather than retroactive reclassification.

### 4.6 Tests were sometimes created as files, then removed

Two successfully recorded named non-HTML `write` calls created standalone test files in the submission directory:

- `029-D`, `verify.js`, write ID `eeoza58dz2GsjdYwr4NwdNpXX0htqyEe`, execution ID `9QHo4yR9ZibdER2wvMfuRHU1TGWOjOpF`: source-pattern and constant inspection, not browser gameplay. Removal ID `QxUlQkkQyOlMSZFEvqw9KTSjfzodAXWp`.
- `036-B`, `test-start.js`, write ID `c8JCLsXFwXOgGLE2KHcDvJ41fmmZDxmJ`, execution ID `90jMYZ8TC6D3xlzK1pNIX06wc2CWfgAY`: hard-coded map/enemy data and geometric calculations; reads HTML but does not drive the real combat path. It prints shot-count/cooldown claims from constants. Removal ID `KSxrHUqi2xdZqn4QhWuF3B3WotBWdO5y`. Independent verdict fails enemy defeat; human rates it playable and answers defeat yes. This does not invalidate the geometry calculations, only their use as gameplay proof.

All 38 final archived submission inventories contain only `index.html`. This establishes absence of persistent test files **in the submitted artifacts**, not absence of temporary or out-of-submission test files. The two examples show that some agents did write test scripts, but these were not preserved as reusable regression assets in the submission. A development test suite could reside outside the final submission tree and avoid changing delivery constraints.

## 5. Implications for the engineering hypothesis

1. **Test the real target, not a substitute.** Syntax checks and source-pattern assertions are useful at their proper levels; executing independently rewritten application logic is not evidence that the actual program integrates correctly. Assert artifact identity and test target freshness.
2. **Ground expected outcomes independently.** An oracle that copies the planner's erroneous mathematics can confirm the same mistake. Prefer small domain-derived executable contracts, e.g. facing east, A must decrease Y and D must increase Y. Include unit and key normalization contracts. Avoid checking a string or the presence of a function when the desired property is behavior.
3. **Make behavioral feedback cheap.** The trace evidence documents costly attempts to invent a browser-like Node runtime. A sanctioned development browser/test command with actual page error capture, reliable startup and a small set of public smoke checks is a candidate intervention. Do not expose hidden acceptance cases or adopt a new Gateway subsystem in this phase.
4. **Preserve unresolved failures across work stages.** A passing narrower check must not override a failing behavioral check. A structured handover should distinguish verified, unverified and failing requirements, and record artifact/test fingerprints. Deterministic lifecycle gates can enforce this without a model deciding whether to ignore a known failure.
5. **Keep regression tests reusable.** Preserve tests in a development workspace rather than recreate them in each worker or delete them before later workers can rerun them; keep final delivery and the independent scoring path separate.

These interventions are hypotheses for future controlled experiments. We have not measured a speedup or quality gain from any of them. The 39 runtime attempts and 183 syntax markers count activity, not time or inference tokens specifically attributable to testing. We cannot infer that all additional checks were wasted, or that test tooling alone explains the differences in overall performance. The four architectures bundle several changes. The model/task/hardware are fixed in this case study; generalization requires additional evidence.

## 6. Publication-safe conclusion

The strongest claim is that our logs reveal a **gap between validation activity and behavioral evidence**. In multiple documented cases, tests checked source presence or replicated logic instead of the actual application paths. In one case an actual runtime defect was detected by the agent, but survived into the final submission after a weaker validation step reported success. Both the independent verifier and human review rejected that application. Human evaluation additionally showed that even passing the independent automated acceptance suite did not guarantee usability.

A useful engineering response is not to demand more model-generated validation prose. It is to make the real feedback loop accessible and ensure completion depends on meaningful, persistent evidence. Whether this improves verified value per unit of computation remains to be tested.

## 7. Scope and next steps

Deep dive 4 is complete at the initial forensic/report level. Remaining: observation-interface audit, repair precision, implementation churn, tool error recovery, and worker stopping behavior. Prioritize the observation interface next, particularly 005-B, backward-movement disagreements, input normalization, and HUD/telemetry correspondence. No changes to the historical verifier or verdicts, no new inference, no new benchmark tasks, and no Gateway redesign until the Phase 1 case study is published.
