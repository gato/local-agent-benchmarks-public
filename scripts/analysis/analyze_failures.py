#!/usr/bin/env python3
"""Read-only v023 failure analysis. Usage: python3 analyze_failures.py ARCHIVE [OUTPUT_DIR]."""
import argparse
import collections as c
import hashlib
import json
from pathlib import Path
import re
import zipfile

MOVE = {'move_forward','move_backward','strafe_left','strafe_right','turn_left','turn_right'}

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('archive',type=Path); p.add_argument('output',type=Path,nargs='?',default=Path.cwd()); a=p.parse_args()
    with zipfile.ZipFile(a.archive) as z:
        names=z.namelist(); assert len(names)==len(set(names)), 'Duplicate archive paths'
        def read(n): return json.loads(z.read(n))
        m=read('manifest.json'); summary=read('summary.json'); sha=m['repo']['sha']; assert summary['frozenSha']==sha
        expected={f"{r['slot']:03d}-{r['arch']}":r for r in summary['rows']}; assert len(expected)==40
        cohorts={k:[] for k in ['A','B','C','D0','D']}; ids=None
        def row(slot, v, status, evidence, e=None):
            nonlocal ids
            checks=[]
            if v:
                assert v['result']==status and v['version']==m['verifierVersion']; keys=[r['id'] for r in v['requirements']]; assert len(keys)==14 and len(set(keys))==14
                if ids is None: ids=keys
                assert set(keys)==set(ids)
                for r in v['requirements']:
                    checks.append({'id':r['id'],'status':r['status'],'summary':re.sub(r'file:///[^\s)]+/submission/', 'submission/',r['summary']), 'blocked_by':r.get('blocked_by'), 'metrics':{k:r['metrics'][k] for k in ['forward','right','deltaAngle','visualChangedRatio','before','after'] if k in r.get('metrics',{})}})
                counts=c.Counter(r['status'] for r in checks)
                assert all(counts[k.upper()]==v['counts'][k] for k in ['pass','fail','inconclusive'])
            fail=[r for r in checks if r['status']=='FAIL']; unresolved=[r for r in checks if r['status']!='PASS']; passed=sum(r['status']=='PASS' for r in checks) if v else None
            errors=[re.sub(r'file:///[^\s)]+/submission/', 'submission/', x) for x in v.get('runtime_errors',[])] if v else []
            kinds=[]
            if status=='NO_SUBMISSION': kinds.append('no submission')
            if errors: kinds.append('runtime exception')
            if status=='CONTRACT_FAIL': kinds.append('contract failure')
            if status=='INCONCLUSIVE': kinds.append('inconclusive evaluation')
            if any(r['id'] in MOVE and 'response correct; visual change insufficient' in r['summary'] for r in fail): kinds.append('correct signed movement; insufficient visual change')
            if any(r['id'] in MOVE and 'response incorrect; visual change insufficient' in r['summary'] for r in fail): kinds.append('incorrect movement; insufficient visual change')
            if any(r['id'] in MOVE and 'response incorrect; visual change observed' in r['summary'] for r in fail): kinds.append('incorrect movement; visual change observed')
            if any(r['id'] in {'weapon_fires','enemy_takes_damage','enemy_can_be_defeated'} for r in fail): kinds.append('combat')
            if any(r['id']=='hud_unobstructed' for r in unresolved): kinds.append('HUD unresolved')
            return {'slot':slot,'status':status,'pass_count':passed,'checks':checks,'counts':v.get('counts') if v else None,'contract':v.get('contract') if v else None,'submission_sha256':v.get('submission_sha256') if v else None,'runtime_errors':errors,'failure_families':kinds,'movement_only_failure':status=='FAIL' and bool(unresolved) and all(r['status']=='FAIL' and r['id'] in MOVE for r in unresolved),'evidence':evidence,'duration_ms':e.get('agentDurationMs') if e else None,'agent_status':e.get('agentStatus') if e else None}
        for n in sorted(names):
            if not n.endswith('/final-evaluation/evaluation.json'): continue
            slot=n.split('/')[1]; e=read(n); assert e['gitRevision']==sha and e['submissionUnchanged'] and e['architecture']==slot[-1]; assert expected[slot]['evaluationStatus']==e['status']; vpath=n.replace('evaluation.json','verdict.json'); v=read(vpath) if vpath in names else None
            if v: assert e['verdict']['submissionSha256']==v['submission_sha256'] and e['counts']==v['counts']
            else: assert e['status']=='NO_SUBMISSION'
            cohorts[slot[-1]].append(row(slot,v,e['status'],vpath if v else n,e))
            if slot.endswith('-D'):
                dpath=n.split('/final-evaluation/')[0]+'/diagnostic-00/verdict.json'; d=read(dpath) if dpath in names else None
                cohorts['D0'].append(row(slot,d,d['result'] if d else 'NO_SUBMISSION',dpath if d else n))
        assert all(len(rs)==10 for rs in cohorts.values()); assert {r['slot'] for k,rs in cohorts.items() if k!='D0' for r in rs}==set(expected)
        stats={}
        for k,rs in cohorts.items():
            matrix={i:{s:sum(any(x['id']==i and x['status']==s for x in r['checks']) for r in rs) for s in ['PASS','FAIL','INCONCLUSIVE']} for i in ids}
            for i,counts in matrix.items(): counts['MISSING']=10-sum(counts.values())
            stats[k]={'outcomes':dict(c.Counter(r['status'] for r in rs)),'score_distribution':dict(c.Counter(str(r['pass_count']) for r in rs)),'requirements':matrix,'movement_only_slots':[r['slot'] for r in rs if r['movement_only_failure']], 'agent_minutes':sum(r['duration_ms'] or 0 for r in rs)/60000 if k!='D0' else None}
        result={'archive_sha256':hashlib.sha256(a.archive.read_bytes()).hexdigest(),'frozen_sha':sha,'archive_files':len(names),'cohorts':cohorts,'statistics':stats,'limitations':['No submission source code or screenshots in archive; repair scope is hypothesis, not verified.','D0 is paired with D; not independent observations.','Blocked requirements are included in inconclusive counts; absence of failure is not pass.']}
    a.output.mkdir(parents=True,exist_ok=True); (a.output/'failure-analysis.json').write_text(json.dumps(result,indent=2)+'\n'); print('Validated 40 evaluations and',sum(r['pass_count'] is not None for k,rs in cohorts.items() if k!='D0' for r in rs),'final verdicts. Wrote failure-analysis.json')
    return result
if __name__=='__main__': main()
