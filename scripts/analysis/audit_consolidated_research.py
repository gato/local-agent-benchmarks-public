#!/usr/bin/env python3
"""Cross-report consistency audit; reads archived records, not generated code."""
import argparse, hashlib, json, zipfile
from pathlib import Path

def audit(root, archive):
    root=Path(root); checks=[]; files={}
    def load(name):
        raw=(root/name).read_bytes(); files[name]=hashlib.sha256(raw).hexdigest(); return json.loads(raw)
    def eq(label,a,b):
        if a!=b: raise ValueError(f'{label}: {a!r} != {b!r}')
        checks.append(label)
    h=load('human-evaluation.json'); f=load('failure-analysis.json'); p=load('plan-propagation.json'); r=load('repair-precision.json'); c=load('implementation-churn.json'); t=load('test-validity.json'); o=load('observation-interface.json'); w=load('worker-stopping.json'); e=load('tool-error-recovery.json'); q=load('requirements-coverage.json'); s=load('static-complexity-POST-LOCK.json'); d=load('deep-followup.json'); old=load('d-analysis.json' if (root/'d-analysis.json').exists() else 'marathon-v023-d-analysis.json')
    digest=hashlib.sha256(Path(archive).read_bytes()).hexdigest()
    eq('known deep archive fingerprint',digest,'aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86')
    eq('human archive SHA',h['provenance']['archive_sha256'],digest)
    for name,obj in [('plan',p),('repair',r),('churn',c),('test',t),('observation',o),('stopping',w),('tool',e),('requirements',q),('static',s),('followup',d)]: eq(name+' archive SHA',obj['archive_sha256'],digest)
    # The failure analysis used a different, smaller archive; its aggregate outcomes are checked below.
    with zipfile.ZipFile(archive) as z:
        m=json.loads(z.read('marathon-v023/manifest.json')); summary=json.loads(z.read('marathon-v023/summary.json'))
        for path,sha in m['repo']['hashes'].items(): eq('source '+path,hashlib.sha256(z.read('repository/'+path)).hexdigest(),sha)
        evals={n.split('/')[2]:json.loads(z.read(n)) for n in z.namelist() if n.endswith('/final-evaluation/evaluation.json')}
        eq('evaluation count',len(evals),40)
        eq('human slot inventory',set(evals),{x['slot'] for x in h['slots']})
        for x in h['slots']:
            v=evals[x['slot']]; eq(x['slot']+' verdict',x['automatic'],v['status']);eq(x['slot']+' duration',x['agent_duration_ms'],v['agentDurationMs'])
        eq('summary verdicts',{f"{v['slot']:03d}-{v['arch']}":v['evaluationStatus'] for v in summary['rows']},{k:v['status'] for k,v in evals.items()})
        summary_ms=sum(x['durationMs'] for x in summary['rows']); eval_ms=sum(x['agentDurationMs'] for x in evals.values())
    arms={}
    for a in 'ABCD':
        H=h['architectures'][a]; F=f['statistics'][a]; C=c['architectures'][a]; D=d['architectures'][a]; T=t['aggregate'][a]; E=e['architectures'][a]; Q=q['by_architecture'][a]; P=p['aggregate'][a]
        eq(a+' verdict distribution',H['verdicts'],F['outcomes']);eq(a+' verified PASS',H['verdicts']['PASS'],Q['verified_pass']);eq(a+' test PASS',H['verdicts']['PASS'],T['auto_pass']);eq(a+' minutes',H['agent_minutes'],F['agent_minutes'])
        for label,n in [('churn',C['submitted']),('plan',P['n']),('static',s['by_architecture'][a]['n']),('requirements',Q['delivered']),('test',T['submissions'])]:eq(a+' delivered '+label,H['delivered'],n)
        eq(a+' tool calls',E['calls'],sum(D['calls'].values()));eq(a+' explicit errors',E['errors'],sum(D['tool_errors'].values()));eq(a+' read bytes',C['all_session_read_totals']['read_bytes'],D['read_result_bytes']);eq(a+' read count',C['all_session_read_totals']['read_calls'],D['read_results']);eq(a+' replay exact',C['exact_runs'],D['replay_exact']);eq(a+' parser count',T['final_parse_pass'],D['parser_pass']);eq(a+' playable',T['human_playable'],H['playability']['y'])
        arms[a]={'attempts':H['attempts'],'delivered':H['delivered'],'pass':H['verdicts']['PASS'],'playable':H['playability']['y'],'minutes':H['agent_minutes'],'minutes_per_pass':H['minutes_per_pass'],'minutes_per_playable':H['minutes_per_playable'],'output_tokens':E['assistant_output_tokens'],'tool_calls':E['calls'],'tool_errors':E['errors'],'read_bytes':D['read_result_bytes']}
    eq('paired checklist counts',{k:v['counts'] for k,v in h['per_check'].items()},o['checks']);eq('paired total',sum(h['check_totals'].values()),532);eq('visual-only slots',sorted(h['visual_only_slots']),sorted(o['threshold_sensitivity'][-1]['additional_overall_pass_slots']));eq('repair count',r['totals']['all']['count'],w['phase_summary']['repair']['count']);eq('repair duration',r['totals']['all']['duration_ms'],w['phase_summary']['repair']['duration_ms']);eq('worker count',sum(c['architectures'][a]['workers'] for a in 'CD'),w['phase_summary']['worker']['count']);eq('session count',sum(d['architectures'][a]['sessions'] for a in 'ABCD'),w['session_count']);eq('tool totals',sum(t['tool_counts'].values()),sum(x['tool_calls'] for x in arms.values()));eq('initial reverse minus final reverse',p['aggregate']['all']['initial_source_labels']['reversed']-p['aggregate']['all']['final_source_labels']['reversed'],5)
    O=old['d_attribution']
    for key,value in [('repair_invocations',r['totals']['all']['count']),('completed_repairs',r['totals']['completed']['count']),('timed_out_repairs',r['totals']['timeout']['count']),('fixed_requirement_transitions',r['totals']['fixed']),('regressed_requirement_transitions',r['totals']['regressed']),('converted_to_verified_pass',r['totals']['pass_conversion']['count']),('diagnostic_rounds',c['diagnostic_checkpoint_matches'])]: eq('historical D '+key,O[key],value)
    return {'scope':'Consistency checks of existing derived analyses and archived evaluation records; not a full rerun of all analyzers or manual semantic classifications.','archive_sha256':digest,'frozen_revision':m['repo']['sha'],'inputs_sha256':files,'checks_passed':len(checks),'checks':checks,'arms':arms,'timing':{'archived_evaluation_agent_ms':eval_ms,'launcher_summary_duration_ms':summary_ms,'difference_ms':summary_ms-eval_ms,'canonical':'evaluation.json agentDurationMs'},'notes':['Failure profile uses a separate smaller archive; no claim that its SHA equals the deep archive.','Session histories and phase streams overlap; do not sum their token counts.']}
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('archive');ap.add_argument('--reports',required=True);ap.add_argument('--output',required=True);a=ap.parse_args();result=audit(a.reports,a.archive);Path(a.output).write_text(json.dumps(result,indent=2,sort_keys=True)+'\n');print(result['checks_passed'],'checks passed')
