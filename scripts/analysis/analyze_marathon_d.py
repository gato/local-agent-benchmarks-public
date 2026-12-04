#!/usr/bin/env python3
"""Read-only forensic analysis of a marathon-v023-d-forensics.zip archive.

Usage:
  python3 analyze_marathon_d.py /path/to/marathon-v023-d-forensics.zip \
      --markdown /path/to/MARATHON-V023-D-FORENSIC-REPORT.md \
      --json /path/to/marathon-v023-d-analysis.json

Only the Python standard library is required. This script does not run submissions.
"""
import argparse
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
import json
import zipfile

P = argparse.ArgumentParser(description=__doc__)
P.add_argument('archive', type=Path)
P.add_argument('--markdown', type=Path, default=Path('MARATHON-V023-D-FORENSIC-REPORT.md'))
P.add_argument('--json', type=Path, default=Path('marathon-v023-d-analysis.json'))
args = P.parse_args()

with zipfile.ZipFile(args.archive) as zz:
    names=set(zz.namelist())
    def load(path):
        return json.loads(zz.read(path)) if path in names else None
    manifest=load('manifest.json')
    summary=load('summary.json')
    state=load('state.json')
    assert manifest and summary and state, 'Missing top-level manifest/summary/state'
    assert summary['summary']['evaluated']==40 and summary['summary']['pending']==0, 'Not a completed 40-slot marathon'
    assert summary['frozenSha']==manifest['repo']['sha'], 'Manifest and summary frozen SHA differ'
    assert sum(r['arch']=='D' for r in summary['rows'])==10, 'Expected ten D rows'
    assert len(summary['rows'])==40, 'Expected 40 summary rows'
    by_arch = {}
    for arch in 'ABCD':
        vals=[r for r in summary['rows'] if r['arch']==arch]
        assert len(vals)==10, f'Expected ten runs for {arch}'
        duration=sum(r['durationMs'] for r in vals)/60000
        passed=sum(r['evaluationStatus']=='PASS' for r in vals)
        by_arch[arch]={'trials':10, 'verified_pass':passed,
            'total_agent_minutes':round(duration,3),
            'mean_agent_minutes':round(duration/10,3),
            'agent_minutes_per_pass':round(duration/passed,3) if passed else None}
    details=[]
    all_initial_failures=Counter()
    transitions=[]
    for row in sorted([r for r in summary['rows'] if r['arch']=='D'], key=lambda x:x['slot']):
        slot=f'{row["slot"]:03d}-D'
        prefix=next((n[:-len('/execution.json')] for n in names
             if n.startswith(f'slots/{slot}/runs/') and n.endswith('/execution.json')), None)
        assert prefix, f'Missing execution for {slot}'
        execution=load(prefix+'/execution.json')
        evaluation=load(prefix+'/final-evaluation/evaluation.json')
        assert evaluation, f'Missing independent final evaluation for {slot}'
        assert evaluation['status']==row['evaluationStatus'], f'Summary mismatch for {slot}'
        assert execution['status']==row['agentStatus'], f'Agent status mismatch for {slot}'
        assert 0 <= row['durationMs']-execution['durationMs'] < 1000, f'Duration mismatch for {slot}'
        assert evaluation.get('submissionUnchanged') is True, f'Submission mutated by final evaluator: {slot}'
        diagnostics=[]
        for j in range(3):
            path=f'{prefix}/diagnostic-{j:02d}/verdict.json'
            v=load(path)
            if v is None:continue
            requirements={r['id']:r['status'] for r in v['requirements']}
            assert len(requirements)==14 and len(v['requirements'])==14, f'Wrong check count {slot} diag {j}'
            assert Counter(requirements.values())['PASS']==v['counts']['pass'], f'Counts mismatch {slot}'
            diagnostics.append({'index':j,'result':v['result'], 'checks_pass':v['counts']['pass'],
                'checks_fail':v['counts']['fail'], 'requirements':requirements,
                'failed_ids':sorted(k for k,s in requirements.items() if s=='FAIL'),
                'sha256':v['submission_sha256'], 'zip_path':path})
        if diagnostics:
            all_initial_failures.update(diagnostics[0]['failed_ids'])
        gs=[]
        for g in execution.get('gatekeepers',[]):
            decision=(g.get('decision') or {}).get('decision')
            gs.append({'status':g.get('status'),'decision':decision,
                'evidence':(g.get('decision') or {}).get('evidence'),
                'repairObjective':(g.get('decision') or {}).get('repairObjective'),
                'duration_ms':g.get('durationMs')})
        rs=[]
        for rep in execution.get('repairs',[]):
            rs.append({'status':rep.get('status'),'duration_ms':rep.get('durationMs'),
                'allocated_budget_ms':rep.get('allocatedBudgetMs'),
                'tool_execution_starts':(rep.get('metrics') or {}).get('toolExecutionStarts')})
        for before,after in zip(diagnostics,diagnostics[1:]):
            fixed=sorted(k for k in before['requirements'] if before['requirements'][k]!='PASS' and after['requirements'][k]=='PASS')
            regressed=sorted(k for k in before['requirements'] if before['requirements'][k]=='PASS' and after['requirements'][k]!='PASS')
            transitions.append({'slot':slot, 'from':before['index'],'to':after['index'],
                'pass_before':before['checks_pass'],'pass_after':after['checks_pass'],
                'fixed':fixed,'regressed':regressed})
        final_verdict=evaluation.get('verdict') or {}
        final_sha=final_verdict.get('submissionSha256')
        final_matches_last=(bool(diagnostics) and final_sha == diagnostics[-1]['sha256'])
        details.append({'slot':slot, 'agent_status':execution['status'], 'final_status':evaluation['status'],
            'agent_duration_ms':execution['durationMs'], 'plan_count':execution.get('planCount'),
            'workers':len(execution.get('workers',[])), 'diagnostics':diagnostics,
            'gatekeepers':gs, 'repairs':rs, 'gatekeeper_outcome':execution.get('gatekeeperOutcome'),
            'final_counts':evaluation.get('counts'), 'final_sha256':final_sha,
            'final_matches_last_diagnostic':final_matches_last,
            'total_input_tokens_observed':(execution.get('metrics') or {}).get('inputTokensObserved'),
            'total_output_tokens_observed':(execution.get('metrics') or {}).get('outputTokensObserved'),
            'execution_zip_path':prefix+'/execution.json',
            'final_evaluation_zip_path':prefix+'/final-evaluation/evaluation.json',
            'runner_log_zip_path':f'slots/{slot}/runner.log'})

assert len(details)==10
assert Counter(d['final_status'] for d in details)=={'FAIL':6,'NO_SUBMISSION':2,'PASS':2}
assert Counter(d['agent_status'] for d in details)=={'completed':4,'failed':3,'timeout':3}
assert Counter(d['diagnostics'][0]['result'] if d['diagnostics'] else 'NONE' for d in details)=={'FAIL':8,'NONE':2}
converted=[d for d in details if d['diagnostics'] and d['diagnostics'][0]['result']!='PASS' and any(v['result']=='PASS' for v in d['diagnostics'][1:]) and d['final_status']=='PASS']
assert [d['slot'] for d in converted]==['011-D','027-D']
assert len(transitions)==7
fixed_count=sum(len(t['fixed']) for t in transitions)
regressed_count=sum(len(t['regressed']) for t in transitions)
assert fixed_count==12 and regressed_count==2
assert sum(len(d['repairs']) for d in details)==10
assert Counter(r['status'] for d in details for r in d['repairs'])=={'completed':7, 'timeout':3}
assert sum(len(d['diagnostics']) for d in details)==15
assert sum(d['final_matches_last_diagnostic'] for d in details)==7

payload={
    'source_archive':args.archive.name,
    'source_file_count':len(names),
    'experiment':manifest['experiment'],
    'source_summary_updated_at':summary['updatedAt'],
    'frozen_repo_sha':manifest['repo']['sha'],
    'prompt_sha256':manifest['repo']['promptSha256'],
    'model':manifest['model'],
    'verifier_version':manifest['verifierVersion'],
    'global_budget_minutes':manifest['globalAgentBudgetMinutes'],
    'marathon_summary':summary['summary'],
    'by_architecture':by_arch,
    'd_attribution':{'all_trials':10,'initial_diagnostics':8,'initial_pass':0,
       'converted_to_verified_pass':len(converted),'converted_slots':[d['slot'] for d in converted],
       'repair_invocations':10,'completed_repairs':7,'timed_out_repairs':3,
       'diagnostic_rounds':15,'completed_repair_transitions':len(transitions),
       'fixed_requirement_transitions':fixed_count,'regressed_requirement_transitions':regressed_count,
       'first_diagnostic_failures_by_requirement':dict(sorted(all_initial_failures.items())),
       'final_matching_last_diagnostic_sha':7,'final_with_diagnostic':8},
    'runs':details,'transitions':transitions
}

# Avoid copying large raw prompts or private absolute host directories into the output.
args.json.parent.mkdir(parents=True,exist_ok=True)
args.json.write_text(json.dumps(payload,indent=2,ensure_ascii=False)+'\n')

lookup={d['slot']:d for d in details}
classification={
 '004-D':'Two completed repairs; improved counts but introduced control regressions',
 '006-D':'Planner rejected: step 06 dependsOn refers to a non-earlier step',
 '011-D':'Verified PASS *because of* repair 1 (strafing)',
 '013-D':'Repair 1 improved 11→13; repair 2 timed out',
 '018-D':'First repair timed out; final artifact hash differs from D0',
 '024-D':'Two repairs improved 10→13; backward still fails',
 '027-D':'Verified PASS *because of* repair 1 (strafing)',
 '029-D':'Gatekeeper output not valid JSON; no repair launched',
 '035-D':'Planner rejected: step 05 dependsOn refers to a non-earlier step',
 '038-D':'First repair timed out; final artifact matches D0',
}
def short_failed(d):
    return ', '.join(d['failed_ids']) or 'none'

text=[]
def w(*lines):text.extend(lines)
w('# Marathon v023 — Architecture D forensic report',
  '', '**Report date:** 2026-11-24  ',
  '**Scope:** ten Architecture D trials from the completed 40-slot marathon  ',
  f'**Source:** `{args.archive.name}` ({len(names)} archived files)  ',
  f'**Frozen repository SHA:** `{manifest["repo"]["sha"]}`  ',
  f'**Task-prompt SHA-256:** `{manifest["repo"]["promptSha256"]}`  ',
  f'**Model:** `{manifest["model"]["id"]}` (`{manifest["model"]["quant"]}`, {manifest["model"]["context"]:,} context, thinking off)  ',
  f'**Verifier:** `browser-game-semantic` v{manifest["verifierVersion"]} (14 checks); independent final evaluator  ',
  f'**Agent budget:** {manifest["globalAgentBudgetMinutes"]} minutes shared, with an 8-minute per-repair cap recorded in execution evidence',
  '', '## Executive verdict', '',
  '**Architecture D did create value through repair. BOTH of its independent verified PASS results are confirmed FAIL → PASS conversions.**',
  '',
  '- **0/8** implementations passed D\'s first diagnostic among eight trials that reached the verifier; the other **2/10** ended during planning without a submission.',
  '- **011-D** and **027-D** each started at **12/14**, repaired both failing strafing requirements in a single completed repair, reached **14/14**, and independently finished **PASS**.',
  '- **2/10** D trials passed overall; **2/8** initially failing, diagnostic-reached trials were converted to verified PASS. These are descriptive observed rates, not causal estimates from a randomized repair/no-repair experiment.',
  '- **10** repair workers were launched across **7** D trials: **7 completed** and **3 timed out at their 8-minute phase cap**.',
  '- Across **7 complete diagnostic-to-diagnostic repair transitions**, there were **12 failing→passing requirement transitions** and **2 passing→failing transitions**. Both regressions occurred in **004-D**.',
  '- Every first-diagnostic failure was in a **movement requirement**. This is unusually concentrated and suggests a focused implementation/contract alignment issue, not broad failure of raycasting, combat or HUD.',
  '- The evidence does **not** show that D beats C or A in overall success/cost. It shows that the *repair mechanism contributes*, while the end-to-end D policy remains fragile and expensive.',
  '', '## Marathon context: final independent results', '',
  '| Architecture | Verified PASS / 10 | Mean agent time | Agent minutes / verified PASS |',
  '|:---|---:|---:|---:|')
for arch in 'ABCD':
    a=by_arch[arch]
    w(f'| {arch} | {a["verified_pass"]}/10 | {a["mean_agent_minutes"]:.1f} min | {a["agent_minutes_per_pass"]:.1f} min |')
w('', 'The marathon completed **40/40** independent evaluations with **11 verified PASS**, **29 non-PASS**, and **0 evaluation errors** in `summary.json`. Timings are agent execution time only; not a measure of quality beyond the 14-check contract.',
  '', '## Full Architecture D per-run attribution', '',
  '| Slot | D0 initial diagnostic | Later diagnostic(s) | Repairs | Final independent result | Agent | Explanation |',
  '|:---|:---|:---|:---|:---|:---|:---|')
for d in details:
    diag=d['diagnostics']
    initial=f'{diag[0]["result"]} {diag[0]["checks_pass"]}/14' if diag else 'Not reached'
    later=' → '.join(f'{v["result"]} {v["checks_pass"]}/14' for v in diag[1:]) or '—'
    rp=' / '.join(x['status'] for x in d['repairs']) or '0'
    w(f'| `{d["slot"]}` | {initial} | {later} | {rp} | **{d["final_status"]}** | {d["agent_status"]} | {classification[d["slot"]]} |')
w('', 'Important: `NO_SUBMISSION` is a real scored end-to-end failure but is **not** evidence of the verifier rejecting an implemented game. Likewise, a repair-worker `timeout` reflects the local phase cap, not exhaustion of the full 90-minute global budget.',
  '', '## Success attribution — the two decisive trials', '',
  '### 011-D — repaired success', '',
  '- After **8 completed coding workers**, `diagnostic-00` was **FAIL, 12/14**; failures: `strafe_left` and `strafe_right`.',
  '- Gatekeeper requested repair. **Repair 1 completed in 126.385 s**, with **6 observed tool-execution starts**.',
  '- `diagnostic-01` became **PASS, 14/14**, with no new failing requirements. Gatekeeper then accepted the result.',
  '- The independent final evaluator returned **PASS, 14/14**; its submission content SHA matched `diagnostic-01`. The diagnostic submission SHA changed between D0 and D1.',
  '- **Attribution:** first-round successful repair is necessary to explain the observed D0 FAIL → D1 PASS transition. This is a verified intervention outcome, not proof of a statistical causal lift over a separately randomized C run.',
  '', '### 027-D — repaired success', '',
  '- After **7 completed coding workers**, `diagnostic-00` was **FAIL, 12/14**; failures: `strafe_left` and `strafe_right`.',
  '- Gatekeeper requested repair. **Repair 1 completed in 94.998 s**, with **5 observed tool-execution starts**.',
  '- `diagnostic-01` became **PASS, 14/14**, and Gatekeeper accepted. No regressed checks were observed.',
  '- The independent final evaluator returned **PASS, 14/14** and matched the final diagnostic content SHA. The D0 and D1 SHA values differ.',
  '- **Attribution:** second verified FAIL → PASS correction, again centered on strafe direction.',
  '', '## Repair transitions: fixes vs regressions', '',
  '| Slot | Change | Passing checks | Fixed requirement(s) | Regressed requirement(s) |',
  '|:---|:---|:---|:---|:---|')
for t in transitions:
    w(f'| `{t["slot"]}` | D{t["from"]} → D{t["to"]} | {t["pass_before"]} → {t["pass_after"]} | {", ".join("`"+x+"`" for x in t["fixed"]) or "—"} | {", ".join("`"+x+"`" for x in t["regressed"]) or "—"} |')
w('', '**Transition totals:** 12 individual FAIL→PASS transitions, 2 PASS→FAIL transitions, net +10 passing-check states over the seven completed measured transitions. These count the same requirement more than once if it regresses and is later repaired.',
  '', '### 004-D — the concrete regression example', '',
  '- **D0:** 12/14; both strafing directions wrong.',
  '- **Repair 1:** both strafing requirements pass, but `move_forward` newly fails with correct signed movement and *insufficient rendered visual change*; 13/14 overall.',
  '- **Repair 2:** `move_forward` passes again, but `strafe_left` now fails; 13/14 overall.',
  '- Gatekeeper stops after the maximum two repairs. Independent final result **FAIL**, matching the D2 content SHA.',
  '- The visual-change metric for forward movement was approximately **0.035807 (D0) vs 0.034505 (D1)**. This is worth a verifier-stability audit but does not, by itself, prove a false positive/negative without the threshold implementation and repeated trials.',
  '', '### 024-D — useful improvement that still fell short', '',
  '- **10/14 → 11/14 → 13/14** across two completed repairs, **no observed passing→failing regression**.',
  '- The last remaining failure was `move_backward`. Gatekeeper stopped after repair opportunities were exhausted.',
  '- The final independent evaluator agreed that **13/14** passed, so these repairs had measurable partial value despite no verified success.',
  '', '## D0 failure concentration: a focused movement problem', '',
  '| Requirement failing at D0 | Count among 8 first diagnostics |',
  '|:---|---:|')
for k,v in sorted(all_initial_failures.items(),key=lambda kv:(-kv[1],kv[0])):
    w(f'| `{k}` | {v}/8 |')
w('', 'All other 10 of the 14 requirement IDs passed in all eight first diagnostics. Thus the pre-repair deficiencies are concentrated in the direction/movement contract rather than equally distributed across game subsystems.',
  '', '## Failure taxonomy and reproducibility risks', '',
  '| Category | Slots | Evidence and interpretation |',
  '|:---|:---|:---|',
  '| Planner schema/order rejected | `006-D`, `035-D` | No workers or diagnostics; steps 06 and 05 respectively depend on a non-earlier step. No plan-correction retry occurred. |',
  '| Gatekeeper output parse failure | `029-D` | D0 12/14; the Gatekeeper returned invalid JSON, so no repair was launched. The final evaluator saw the unchanged failing artifact. |',
  '| Repair worker timeout (480,000 ms cap) | `013-D`, `018-D`, `038-D` | The agent was marked `timeout` when a repair phase exceeded its own **8-minute** limit, despite substantially less than 90 minutes of total elapsed trial time. |',
  '| Repairs completed but no full PASS | `004-D`, `024-D` | Some requirements improved; both ended at 13/14 and final FAIL. |',
  '| Repairs converted FAIL to PASS | `011-D`, `027-D` | One completed repair and one successful new diagnostic each; independently confirmed PASS. |',
  '', '### Timeout artifact integrity needs its own treatment', '',
  '- `013-D`: repair 1 completed (11→13), repair 2 timed out. The independent final content SHA **matched D1**, indicating the final evaluated content was the same as the last complete diagnostic.',
  '- `018-D`: repair 1 timed out. The independent final content SHA **differed from D0**. This indicates the failed/timed-out phase left a changed artifact, but the archive does not contain a post-repair requirement-level verdict; the independent evaluator still recorded **FAIL, 13/14**.',
  '- `038-D`: repair 1 timed out. The final content SHA **matched D0**, and the evaluator recorded **FAIL, 13/14**.',
  '- Across all eight diagnostic-reached trials, **7/8** independent final content hashes matched the last available diagnostic hash. `018-D` is the exception. This is not a fault in the independent evaluator; it is a reason to improve checkpointing and timeout rollback in a future variant.',
  '', '### Gatekeeper reasoning contains some incorrect math', '',
  'The task fixes **+X right/east**, **+Y down/south**, angle zero toward +X, and positive angle clockwise. The correct player-relative movement vectors are:',
  '', '```text',
  'forward = ( cos(theta),  sin(theta))',
  'backward= (-cos(theta), -sin(theta))',
  'left    = ( sin(theta), -cos(theta))',
  'right   = (-sin(theta),  cos(theta))',
  '```', '',
  'Some Gatekeeper-generated repair objectives give the **opposite signs** for left/right strafing (notably `004-D`, `011-D` and `024-D`); `027-D` uses the convention-consistent expressions. The fact that `011-D` nevertheless became PASS suggests the repair worker did not blindly reproduce the faulty formula, but the archive alone cannot show its exact code reasoning. This inconsistency is a concrete candidate for future prompt/specification hardening, not a reason to rewrite the frozen v023 evidence.',
  '', '## What can and cannot be concluded', '',
  '**Directly supported by the archive:**', '',
  '- Both D PASS outputs followed a measured, changing, successful repair.',
  '- The final evaluator is a separate invocation but uses the **same semantic verifier v0.2.3**, so it corroborates process independence and artifact immutability, **not** independent measurement criteria. This is why blind human quality review matters.',
  '- The diagnostics and independent final evaluator agree on the final results of both successful repairs, and on the unchanged content SHA at those final checkpoints.',
  '- The D controller is vulnerable to planner dependency validation, malformed Gatekeeper output and bounded repair timeouts; these are separate from ordinary failed games.',
  '- D0 movement failures were highly concentrated; completed repair transitions had both positive changes and observable regressions.',
  '', '**Not established by this evidence:**', '',
  '- That D causally outperforms C in an apples-to-apples paired run: D0 is a different stochastic generation with different budgeting; only ten trials per architecture were run.',
  '- The visual or subjective game quality of the 40 submissions: only verifier scores and logs are present.',
  '- That the full source of each pre-repair artifact can be replayed: the archive contains hashes and verdicts, not immutable copies of earlier submission trees.',
  '- The definitive reason for every visual-change FAIL: that requires reproducing the verifier thresholds and/or direct gameplay inspection.',
  '- That a Gatekeeper with a corrected mathematical statement would improve results: this needs a separate controlled test.',
  '', '## Prioritized roadmap after v023', '',
  '1. **Freeze the forensic interpretation.** Preserve the original v023 archive and this derived report; do not rewrite experiment outcomes or reclassify `NO_SUBMISSION` as coding success.',
  '2. **Blind human quality review of all 40 final games.** Separate functionality, responsiveness, gameplay completeness, aesthetics, environment complexity and enjoyment. Conceal run/architecture/verdict; retain a sealed mapping and include a few repeated reviews for consistency.',
  '3. **Design a tiny post-v023 D experiment, not a new framework.** Test bounded planner re-prompt after invalid DAG/JSON, explicit coordinate-convention examples, and timed-out repair rollback. Alter one factor at a time.',
  '4. **Make repair evidence first-class in future runs.** Save immutable D0/D1/D2 submission snapshots with hashes, evaluate each after a completed phase and preserve a known-good fallback; for timed-out repairs never silently treat partial edits as completed.',
  '5. **Assess verifier repeatability near borderline visual thresholds.** Repeat unchanged-artifact evaluations under controlled conditions before changing acceptance thresholds.',
  "6. **Combine outcomes with human and static analysis.** Distinguish contract correctness, human-perceived quality, code maintainability, compute cost and repair contribution; don't merge them into one undocumented score.",
  '', '## Audit trail (paths within uploaded ZIP)', '',
  '`manifest.json`, `summary.json`, `state.json` define experiment identity and scored outcomes. Each D entry below is derived from the execution record, diagnostic verdicts and independent final evaluation at:', '',
  '```text',
  'slots/<NNN>-D/runs/<baseline-d-run>/execution.json',
  'slots/<NNN>-D/runs/<baseline-d-run>/diagnostic-00/verdict.json',
  'slots/<NNN>-D/runs/<baseline-d-run>/diagnostic-01/verdict.json (when present)',
  'slots/<NNN>-D/runs/<baseline-d-run>/diagnostic-02/verdict.json (when present)',
  'slots/<NNN>-D/runs/<baseline-d-run>/final-evaluation/evaluation.json',
  'slots/<NNN>-D/runner.log',
  '```', '',
  'For exact archive-relative paths, SHA values, requirement status maps, Gatekeeper decisions and durations, see `marathon-v023-d-analysis.json`. The companion `analyze_marathon_d.py` regenerates both artifacts from the original ZIP without executing generated games or modifying the benchmark.',
  '', '---', '',
  '**Bottom line:** **D did not pass *despite* its repair loop: both times it passed, it passed *because* the loop fixed a diagnosed defect.** The bottleneck appears to be the reliability and efficiency of the surrounding orchestration—especially repeated movement-contract errors, validation failures and repair-timeout handling—not an absence of any repair value.', '')
args.markdown.parent.mkdir(parents=True,exist_ok=True)
args.markdown.write_text('\n'.join(text))
print('Validated:',len(details),'D trials;',len(transitions),'repair transitions;',len(converted),'conversions')
print('Wrote',args.markdown, 'bytes',args.markdown.stat().st_size)
print('Wrote',args.json, 'bytes',args.json.stat().st_size)
