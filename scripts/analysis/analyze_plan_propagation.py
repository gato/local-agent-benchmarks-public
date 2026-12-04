#!/usr/bin/env python3
"""Frozen v023 plan-to-code audit. Manual semantic labels, reproducible evidence extraction.
Never executes archived source or shell commands. B/C/D initial refers to pre-repair D0.
"""
import argparse
import collections
import hashlib
import json
import re
import zipfile
from pathlib import Path

ARCHIVE_SHA = 'aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86'
FROZEN = '4aa67587215c5d31f8136211a09a1a2d1030e3e3'
# Review labels: explicit wrong/correct key-to-vector assignment, or ambiguous.
WRONG_PLANS = set('002-B 005-B 036-B 037-B 003-C 014-C 019-C 004-D 013-D 024-D 029-D'.split())
CORRECT_PLANS = set('015-B 020-B 021-B'.split())
WRONG_CODE = set('002-B 037-B 009-C 014-C 019-C 022-C 032-C 034-C 004-D 011-D 013-D 024-D 027-D 029-D'.split())
# Inclusive line ranges in authenticated initial artifacts; reviewed manually.
# Multiple ranges include vector aliases as well as key branches.
RANGES = {
 '001-A':[(627,634)], '002-B':[(703,706)], '003-C':[(291,298)],
 '004-D':[(701,703),(723,747)], '005-B':[(658,665)],
 '007-A':[(204,207)], '008-C':[(551,560)], '009-C':[(601,625)],
 '010-A':[(607,610)], '011-D':[(1383,1393)], '012-B':[(674,684)],
 '013-D':[(577,602)], '014-C':[(215,235)], '015-B':[(823,826)],
 '016-A':[(741,748)], '017-A':[(801,808)], '018-D':[(1059,1068)],
 '019-C':[(1136,1144)], '020-B':[(196,201)], '021-B':[(308,311)],
 '022-C':[(362,372)], '023-A':[(632,634)], '024-D':[(259,261)],
 '025-C':[(998,1000),(1015,1024)], '026-B':[(142,144)],
 '027-D':[(848,860)], '028-A':[(588,595)], '029-D':[(453,475)],
 '030-A':[(252,254)], '031-B':[(646,656)], '032-C':[(812,814),(837,844)],
 '033-A':[(206,208)], '034-C':[(358,365)], '036-B':[(567,569)],
 '037-B':[(291,299)], '038-D':[(589,599)], '039-C':[(182,192)],
 '040-A':[(179,181)]}
# Exact source lines identifying the six explicit wrong-plan/wrong-code cases,
# and the counterexample. These anchors are searched in replayed source after
# each successful direct mutation; the full payload is not executed.
ANCHORS = {
 '003-C':['dx += sin * MOVE_SPEED * dt;', 'dy -= cos * MOVE_SPEED * dt;'],
 '004-D':['var leftX = -sinA;', 'var leftY = cosA;'],
 '014-C':['moveX -= sinA * MOVE_SPEED;', 'moveY += cosA * MOVE_SPEED;'],
 '019-C':['moveX += -sinA;', 'moveY += cosA;'],
 '013-D':['var rightX   = Math.sin(player.angle);', 'var rightY   = -Math.cos(player.angle);'],
 '024-D':['if (keys["KeyA"]) { moveX -= Math.sin(state.player.angle); moveY += Math.cos(state.player.angle); }'],
 '029-D':['var strafeLX = -Math.sin(p.angle);', 'var strafeLY = Math.cos(p.angle);'],
}
# For 014-C the S/W branches could contain similar expressions in other
# programs, but these exact anchor pairs are reviewed in their source context.

def sha(b): return hashlib.sha256(b).hexdigest()
def readj(z,n): return json.loads(z.read(n))
def snippets(src,ranges):
    lines=src.splitlines(); out=[]
    for lo,hi in ranges:
        assert 1<=lo<=hi<=len(lines)
        out.append({'start_line':lo,'end_line':hi,'text':'\n'.join(lines[lo-1:hi])})
    return out

def replay(z,root,e,slot):
    state=''; timeline=[]; found=[]; skips=0
    phases={n:p for p in e.get('workers',[])+e.get('repairs',[])+e.get('gatekeepers',[])+list(e.get('phases',{}).values()) for n in p.get('newSessions',[])}
    for n in sorted(n for n in z.namelist() if n.startswith(root+'/sessions/') and n.endswith('.jsonl')):
        events=[json.loads(l) for l in z.read(n).splitlines()]; calls=[]; results={}
        p=phases.get(n.rsplit('/',1)[-1],{}); phase=p.get('phase','unmapped')
        for ev in events:
            m=ev.get('message',{})
            if m.get('role')=='assistant':calls.extend(c for c in m.get('content',[]) if c.get('type')=='toolCall')
            elif m.get('role')=='toolResult':results[m['toolCallId']]=m
        for c in calls:
            a=c['arguments']; r=results.get(c['id']); tool=c['name']
            if not r or r.get('isError') or not a.get('path','').endswith('index.html') or tool not in ('write','edit'):continue
            if tool=='write':state=a['content']
            else:
                for edit in a.get('edits',[]):
                    if state.count(edit['oldText'])==1:state=state.replace(edit['oldText'],edit['newText'],1)
                    else:skips+=1
            anchors=ANCHORS.get(slot,[])
            if anchors and all(a in state for a in anchors) and not found:
                found.append({'session':n,'phase':phase,'tool_call_id':c['id'],'tool':tool,'source_sha256':sha(b'index.html'+state.encode()),'anchors':anchors})
        timeline.append((max(ev.get('timestamp','') for ev in events),state,phase,n))
    return state,timeline,found,skips

def strafe(v):
    checks=[r for r in v['requirements'] if r['id'] in ('strafe_left','strafe_right')]
    assert len(checks)==2
    by={r['id']:r for r in checks}; l=by['strafe_left'].get('metrics',{}).get('right');r=by['strafe_right'].get('metrics',{}).get('right')
    # Direction-only descriptive label, not a replay of every verifier condition.
    label='unmeasured' if l is None or r is None else 'reversed_pair' if l>0 and r<0 else 'zero_pair' if abs(l)<1e-9 and abs(r)<1e-9 else 'expected_signs' if l<0 and r>0 else 'other'
    return {'direction':label,'checks':checks}

def analyze(archive):
    archive=Path(archive); assert sha(archive.read_bytes())==ARCHIVE_SHA
    with zipfile.ZipFile(archive) as z:
        names=set(z.namelist()); m=readj(z,'marathon-v023/manifest.json'); assert m['repo']['sha']==FROZEN
        assert all(sha(z.read('repository/'+n))==h for n,h in m['repo']['hashes'].items())
        prompt=z.read('repository/verifier-v02/tasks/doom/greenfield/marathon-prompt-v02.txt').decode()
        rows=[]
        for n in sorted(n for n in names if n.endswith('/execution.json') and '/slots/' in n):
            root=n.rsplit('/',1)[0]; slot=n.split('/')[2]; arm=slot[-1]; e=readj(z,n)
            p=root+'/submission/index.html'; eval_=readj(z,root+'/final-evaluation/evaluation.json'); assert eval_['submissionUnchanged']
            row={'slot':slot,'arm':arm,'final_evaluation_status':eval_['status'],'plan_label':'not_applicable' if arm=='A' else 'unavailable','source_label':None}
            if p not in names:
                assert slot in ('006-D','035-D');rows.append(row);continue
            final=z.read(p).decode(); fv=readj(z,root+'/final-evaluation/verdict.json');assert sha(b'index.html'+final.encode())==fv['submission_sha256']
            state,timeline,found,skips=replay(z,root,e,slot)
            src=final; v=fv; checkpoint='final_submission'
            if arm=='D':
                d=e['diagnostics'][0];v=readj(z,root+'/'+d['label']+'/verdict.json'); src=[s for t,s,_,_ in timeline if t<=d['startedAt']][-1];assert sha(b'index.html'+src.encode())==d['submissionSha256']==v['submission_sha256'];checkpoint='diagnostic-00'
            row.update({'initial_checkpoint':checkpoint,'initial_sha256':v['submission_sha256'],'final_sha256':fv['submission_sha256'],'initial_verdict':v['result'],'final_verdict':fv['result'],'initial_runtime':strafe(v),'final_runtime':strafe(fv),'source_label':'reversed' if slot in WRONG_CODE else 'correct_signs','source_evidence':snippets(src,RANGES[slot]),'direct_replay_final_exact':state==final and skips==0,'direct_replay_skipped_edits':skips,'first_anchor_occurrence':found[0] if found else None})
            if slot in ANCHORS:
                row['anchor_session_boundaries']=[{'phase':phase,'session':name,'sha256':sha(b'index.html'+s.encode()),'anchors_present':all(a in s for a in ANCHORS[slot])} for _,s,phase,name in timeline]
            if arm=='D':
                # Five repaired reversed-vector cases; final source independently checked.
                row['final_source_label']='reversed' if slot=='029-D' else 'correct_signs'
                row['final_source_evidence']=snippets(final,RANGES[slot])
            else:row['final_source_label']=row['source_label']
            if arm!='A':
                row['plan_label']='wrong' if slot in WRONG_PLANS else 'correct' if slot in CORRECT_PLANS else 'ambiguous'
                if arm=='B':
                    pn=root+'/pi-events-planning.jsonl'; es=[json.loads(l) for l in z.read(pn).splitlines()]; msgs=[x['message'] for x in es if x.get('type')=='message_end' and x.get('message',{}).get('role')=='assistant'];assert msgs
                    text='\n'.join(c.get('text','') for c in msgs[-1]['content'] if c.get('type')=='text');row['plan_evidence']={'path':pn,'plan_sha256':sha(text.encode()),'relevant_lines':[{'line':i,'text':l} for i,l in enumerate(text.splitlines(),1) if re.search(r'strafe|lateral|perpendicular|\*\*A\*\*|\*\*D\*\*',l,re.I)],'implementation_prompt':e['phases']['implementation']['prompt']}
                else:
                    pn=root+'/plan.json'; plan=readj(z,pn); step=next(s for s in plan['steps'] if 'movement' in s['title'].lower()); assert all(s['files']==['index.html'] for s in plan['steps']); worker=e['workers'][int(step['id'])-1]; assert step['objective'] in worker['prompt']; row['plan_evidence']={'path':pn,'plan_sha256':sha(z.read(pn)),'movement_step':step,'worker_phase':worker['phase'],'worker_prompt':worker['prompt']}
            rows.append(row)
        assert len(rows)==40 and sum(r['source_label'] is not None for r in rows)==38
        assert set(RANGES)=={r['slot'] for r in rows if r['source_label']}
        assert all(r['first_anchor_occurrence'] for r in rows if r['slot'] in ANCHORS)
        delivered=[r for r in rows if r['source_label']]
        def stats(rs):
            return {'n':len(rs),'plan_labels':dict(collections.Counter(r['plan_label'] for r in rs)),'initial_source_labels':dict(collections.Counter(r['source_label'] for r in rs)),'final_source_labels':dict(collections.Counter(r['final_source_label'] for r in rs)),'initial_runtime_labels':dict(collections.Counter(r['initial_runtime']['direction'] for r in rs)),'wrong_plan_wrong_code':sum(r['plan_label']=='wrong' and r['source_label']=='reversed' for r in rs),'wrong_code_without_wrong_plan':sum(r['plan_label']!='wrong' and r['source_label']=='reversed' for r in rs)}
        aggregate={a:stats([r for r in delivered if r['arm']==a]) for a in 'ABCD'};aggregate['CD']=stats([r for r in delivered if r['arm'] in 'CD']);aggregate['all']=stats(delivered)
        return {'archive_sha256':ARCHIVE_SHA,'frozen_commit':FROZEN,'frozen_source_hashes':len(m['repo']['hashes']),'scope':'A/B/C final submissions and D diagnostic-00 pre-repair; D final source label separately','method':'Manually reviewed semantic labels with archived plan excerpts, source line ranges, direct mutation anchor history and runtime metrics. Ambiguous means no unambiguous explicit key-to-vector sign assignment. Correct source signs do not prove working controls. Replay of direct writes/edits only; no archived commands executed. Anchor occurrence is not proof of first semantic introduction.','coordinate_spec':prompt[prompt.index('## 5. Coordinate system'):].split('## 6.')[0],'aggregate':aggregate,'slots':rows}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('archive');p.add_argument('--output',required=True);a=p.parse_args();Path(a.output).write_text(json.dumps(analyze(a.archive),indent=2)+'\n')
