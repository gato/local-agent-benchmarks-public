#!/usr/bin/env python3
"""Verify release integrity and recalculate selected metrics from public derived data.
No external dependencies. Never executes a model, archived command, or generated game.
These checks validate consistency of disclosed measurements, not independently their acquisition.
"""
import argparse
import collections
import csv
import hashlib
import json
import math
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/'reports/marathon-v023/data'

def load(name): return json.loads((DATA/name).read_text())
def verify():
    checks=[]
    def eq(label,actual,expected):
        if actual!=expected: raise ValueError(f'{label}: {actual!r} != {expected!r}')
        checks.append(label)
    def close(label,actual,expected):
        if not math.isclose(actual,expected,rel_tol=1e-10,abs_tol=1e-10):raise ValueError(f'{label}: {actual!r} != {expected!r}')
        checks.append(label)
    manifest=json.loads((ROOT/'provenance/experiment-manifest.json').read_text())
    eq('frozen source inventory',len(manifest['repo']['hashes']),9)
    for name,digest in manifest['repo']['hashes'].items():
        eq('frozen source: '+name,hashlib.sha256((ROOT/name).read_bytes()).hexdigest(),digest)
    rows=load('attempts.json'); p=load('primary-results-audit.json'); h=load('human-evaluation.json'); arms={}
    eq('slot identities and interleaving',[(x['slot'],x['architecture']) for x in rows],[(x['key'],x['architecture']) for x in manifest['order']])
    eq('attempt count',len(rows),40)
    eq('unique slots',len({x['slot'] for x in rows}),40)
    eq('delivery count',sum(x['delivered'] for x in rows),38)
    eq('strict passes',sum(x['automatic']=='PASS' for x in rows),11)
    eq('playable',sum(x['human']['playable']=='y' for x in rows),25)
    eq('total duration ms',sum(x['agent_duration_ms'] for x in rows),p['total_agent_ms'])
    for key in ('sessions','output_tokens','tool_calls','explicit_tool_errors'):
        eq('total '+key,sum(x['usage'][key] for x in rows),p[key])
    eq('unknown playability',sum(x['human']['playable']=='u' for x in rows),2)
    eq('maximum complete score',max(x['human']['composite'] for x in rows if x['human']['composite'] is not None),p['max_complete_quality'])
    eq('complete score count',sum(x['human']['composite'] is not None for x in rows),p['complete_quality_scores'])
    pairs=collections.Counter(); by_check=collections.defaultdict(collections.Counter)
    human_by_slot={x['slot']:x for x in h['slots']}
    for r in rows:
        s=r['slot']; u=r['human']; historical=human_by_slot[s]
        eq(s+' human score and checklist',u,{k:historical[k] for k in u})
        eq(s+' duration and verdict', (r['agent_duration_ms'],r['automatic']),(historical['agent_duration_ms'],historical['automatic']))
        eq(s+' automatic check count',len(r['automatic_checks']),14 if r['delivered'] else 0)
        if r['automatic']=='PASS':
            eq(s+' PASS contract',r['contract'],'PASS')
            eq(s+' PASS requirements',all(q['status']=='PASS' for q in r['automatic_checks']),True)
        for q in r['automatic_checks']:
            pair=(q['status'],u['checks'][q['id']]); pairs[pair]+=1; by_check[q['id']][pair]+=1
    agree=pairs['PASS','y']+pairs['FAIL','n']; disagree=pairs['PASS','n']+pairs['FAIL','y']; total=sum(pairs.values())
    eq('checklist pairs',total,p['checklist']['paired']);eq('definitive agreement',agree,p['checklist']['agree']);eq('definitive disagreement',disagree,p['checklist']['disagree']);eq('other pairs',total-agree-disagree,p['checklist']['other'])
    eq('checklist distribution',{f'{a}/{b}':v for (a,b),v in pairs.items()},h['check_totals'])
    for a in 'ABCD':
        r=[x for x in rows if x['architecture']==a]; n=len(r); delivery=sum(x['delivered'] for x in r); verdicts=dict(collections.Counter(x['automatic'] for x in r)); playable=dict(collections.Counter(x['human']['playable'] for x in r)); ms=sum(x['agent_duration_ms'] for x in r); mins=ms/60000
        expected=p['arms'][a]; eq(a+' attempts',n,10);eq(a+' deliveries',delivery,expected['delivered']);eq(a+' verdicts',verdicts,expected['verdicts']);eq(a+' playability',playable,expected['playability']);eq(a+' duration',ms,expected['agent_ms']);close(a+' min/pass',mins/verdicts['PASS'],expected['minutes_per_pass']);close(a+' min/playable',mins/playable['y'],expected['minutes_per_playable']);
        for key in ('output_tokens','tool_calls','explicit_tool_errors'):eq(a+' '+key,sum(x['usage'][key] for x in r),expected[key])
        scores=[x['human']['composite'] for x in r if x['human']['playable']=='y'];close(a+' mean playable quality',sum(scores)/len(scores),expected['mean_playable_quality'])
        arms[a]={'attempts':n,'delivered':delivery,'pass':verdicts['PASS'],'playable':playable['y'],'minutes':mins,'minutes_per_pass':mins/verdicts['PASS'],'minutes_per_playable':mins/playable['y']}
    ratio=arms['D']['minutes_per_playable']/arms['A']['minutes_per_playable'];close('D/A minutes per playable',ratio,p['D_over_A_minutes_per_playable'])
    c=load('implementation-churn.json')['architectures'];incoming=sum(c[a]['later_boundary_input_lines'] for a in 'CD');retained=sum(c[a]['later_boundary_retained_lines'] for a in 'CD');boundaries=sum(c[a]['later_boundary_count'] for a in 'CD');eq('exact replay handoff cohort',boundaries,107);eq('retained lines',retained,72367);eq('incoming lines',incoming,73356)
    r=load('repair-precision.json');rep=r['repairs']; completed=[x for x in rep if x['comparison']=='diagnostic']; visual=[x for x in rep if x['visual_only_target']]; converted=[x for x in completed if x['after_pass']==14];eq('repair count',len(rep),10);eq('completed repair count',len(completed),7);eq('repair worker ms',sum(x['duration_ms'] for x in rep),r['totals']['all']['duration_ms']);eq('visual-target repair count',len(visual),4);eq('visual-target ms',sum(x['duration_ms'] for x in visual),r['totals']['visual_only_target']['duration_ms']);eq('visual-target net change',sum(x['after_pass']-x['before_pass'] for x in visual),0);eq('PASS conversions',len(converted),2);eq('PASS conversion worker ms',sum(x['duration_ms'] for x in converted),221383);eq('completed FAIL to PASS transitions',sum(len(x['fixed']) for x in completed),12);eq('completed PASS to FAIL transitions',sum(len(x['regressed']) for x in completed),2)
    t=load('tool-error-recovery.json');eq('explicit error records',len(t['errors']),84);eq('later same-tool successful call',sum(x['later_same_tool_success'] for x in t['errors']),79);eq('first later same-tool successful call',sum(x['first_later_same_tool_error'] is False for x in t['errors']),60)
    w=load('worker-stopping.json');eq('phase inventory',len(w['phases']),205);eq('fresh implementation workers',sum(x['kind']=='worker' for x in w['phases']),130);eq('fresh implementation workers complete',sum(x['kind']=='worker' and x['status']=='completed' for x in w['phases']),130)
    o=load('observation-interface.json');eq('numerical control predicates',len(o['controls']),186)
    plan=load('plan-propagation.json');cd=[x for x in plan['slots'] if x['arm'] in 'CD' and x['source_label'] is not None and x['plan_label']=='wrong'];eq('C/D wrong plans',len(cd),7);eq('C/D wrong plan and initial reversed source',sum(x['source_label']=='reversed' for x in cd),6)
    with (DATA/'attempts.csv').open(newline='') as f:cr=list(csv.DictReader(f));eq('CSV record count',len(cr),40)
    for r,s in zip(rows,cr):
        eq(r['slot']+' CSV slot',r['slot'],s['slot']);eq(r['slot']+' CSV duration',r['agent_duration_ms'],int(s['agent_duration_ms']));eq(r['slot']+' CSV verdict',r['automatic'],s['automatic']);eq(r['slot']+' CSV playability',r['human']['playable'],s['human_playable']);eq(r['slot']+' CSV output tokens',r['usage']['output_tokens'],int(s['output_tokens']))
    return {'scope':'Public derived-record consistency, not a reconstruction of withheld raw records or independent semantic labels.','checks_passed':len(checks),'checks':checks,'arms':arms,'total_minutes':p['total_agent_ms']/60000,'minutes_per_playable_ratio_D_over_A':ratio,'source_retention_fraction':retained/incoming,'visual_only_repair_fraction':sum(x['duration_ms'] for x in visual)/sum(x['duration_ms'] for x in rep),'definitive_checklist_agreement':agree/(agree+disagree)}

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--output',type=Path);args=ap.parse_args();result=verify();
    if args.output:args.output.write_text(json.dumps(result,indent=2,sort_keys=True)+'\n')
    print(f"{result['checks_passed']} public consistency checks passed")
    print(json.dumps({k:v for k,v in result.items() if k!='checks'},indent=2))
