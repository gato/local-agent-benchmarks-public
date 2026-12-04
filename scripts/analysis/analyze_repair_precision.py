#!/usr/bin/env python3
"""Read-only retrospective D repair audit; no archived code or commands executed."""
import argparse, difflib, hashlib, json, re, statistics, zipfile
from pathlib import Path

def digest(s): return hashlib.sha256(b'index.html'+s.encode()).hexdigest()
def analyze(path, human_path):
    z=zipfile.ZipFile(path); manifest=json.loads(z.read('marathon-v023/manifest.json'))
    assert all(hashlib.sha256(z.read('repository/'+n)).hexdigest()==h for n,h in manifest['repo']['hashes'].items())
    rows=[]; runs=[]
    human=json.loads(Path(human_path).read_text()); assert human['frozen_sha']=='4aa67587215c5d31f8136211a09a1a2d1030e3e3'; hr={r['slot']:r for r in human['rows'] if not r['repeat']}; assert len(hr)==40 and len(human['rows'])==44
    for n in sorted(z.namelist()):
        if not re.search(r'/\d+-D/.*execution.json$',n): continue
        root=n.rsplit('/',1)[0]; slot=n.split('/')[2]; e=json.loads(z.read(n)); state=None; boundaries=[]; session_map={}
        for sn in sorted(s for s in z.namelist() if s.startswith(root+'/sessions/') and s.endswith('.jsonl')):
            events=[json.loads(l) for l in z.read(sn).splitlines()]; calls=[]; results={}
            for ev in events:
                m=ev.get('message',{})
                if m.get('role')=='assistant': calls.extend(c for c in m.get('content',[]) if c.get('type')=='toolCall')
                elif m.get('role')=='toolResult': results[m['toolCallId']]=m
            edits=[]
            for c in calls:
                a=c['arguments']; rr=results.get(c['id']); name=c['name']
                if not rr or rr.get('isError') or not a.get('path','').endswith('index.html'):continue
                if name=='write': state=a['content']; edits.append(c['id'])
                elif name=='edit':
                    for p in a.get('edits',[]):
                        if state is not None and state.count(p['oldText'])==1: state=state.replace(p['oldText'],p['newText'],1); edits.append(c['id'])
            session_map[sn.rsplit('/',1)[-1]]={'edit_ids':edits,'calls':len(calls)}
            if state is not None: boundaries.append((max(ev.get('timestamp','') for ev in events),state))
        ds=[]
        for d in e['diagnostics']:
            v=json.loads(z.read(root+'/'+d['label']+'/verdict.json')); eligible=[s for t,s in boundaries if t<=d['startedAt']]; src=eligible[-1]; assert digest(src)==v['submission_sha256']==d['submissionSha256']; ds.append((v,src))
        final=None; fs=None
        if root+'/submission/index.html' in z.namelist():
            fs=z.read(root+'/submission/index.html').decode(); final=json.loads(z.read(root+'/final-evaluation/verdict.json')); assert digest(fs)==final['submission_sha256']==digest(state)
        if final: assert hr[slot]['verifier_submission_sha256']==final['submission_sha256']
        runs.append({'human_playable':hr[slot]['human']['playable'],'human_checks':hr[slot]['human']['checks'],'slot':slot,'agent_ms':e['durationMs'],'diagnostic_ms':sum(d['durationMs'] for d in e['diagnostics']),'gatekeeper_ms':sum(g['durationMs'] for g in e['gatekeepers']),'gatekeepers':[{'phase':g['phase'],'decision':g.get('decision'),'duration_ms':g['durationMs'],'metrics':g['metrics']} for g in e['gatekeepers']],'diagnostics':len(ds),'final':final['result'] if final else 'NO_SUBMISSION'})
        for i,r in enumerate(e['repairs']):
            v,src=ds[i]; measured=i+1<len(ds); nv,ns=ds[i+1] if measured else (final,fs); assert ns is not None
            old={x['id']:x for x in v['requirements']}; new={x['id']:x for x in nv['requirements']}; fixed=[k for k in old if old[k]['status']=='FAIL' and new[k]['status']=='PASS']; regressed=[k for k in old if old[k]['status']=='PASS' and new[k]['status']=='FAIL']; diff=list(difflib.unified_diff(src.splitlines(),ns.splitlines(),fromfile='before',tofile='after',lineterm='')); added=sum(l.startswith('+') and not l.startswith('+++') for l in diff); removed=sum(l.startswith('-') and not l.startswith('---') for l in diff)
            rows.append({'slot':slot,'repair':i+1,'status':r['status'],'duration_ms':r['durationMs'],'metrics':r['metrics'],'decision':e['gatekeepers'][i].get('decision'),'comparison':'diagnostic' if measured else 'independent_final_after_timeout','before_sha':digest(src),'after_sha':digest(ns),'before_pass':v['counts']['pass'],'after_pass':nv['counts']['pass'],'fixed':fixed,'regressed':regressed,'before_failures':[x for x in old.values() if x['status']=='FAIL'],'after_failures':[x for x in new.values() if x['status']=='FAIL'],'added_lines':added,'removed_lines':removed,'diff':diff,'sessions':[session_map[s] for s in r['newSessions']]})
    assert len(rows)==10 and sum(r['diagnostics'] for r in runs)==15
    completed=[r for r in rows if r['comparison']=='diagnostic']; timeout=[r for r in rows if r['status']=='timeout']; visual=[r for r in rows if all('visual change insufficient' in f['summary'] and 'response correct' in f['summary'] for f in r['before_failures'])]; success=[r for r in completed if r['after_pass']==14];
    def totals(rs):return {'count':len(rs),'duration_ms':sum(r['duration_ms'] for r in rs),'output_tokens':sum(r['metrics']['outputTokensObserved'] for r in rs),'input_tokens':sum(r['metrics']['inputTokensObserved'] for r in rs),'tool_calls':sum(r['metrics']['toolExecutionStarts'] for r in rs)}
    return {'human_sha256':hashlib.sha256(Path(human_path).read_bytes()).hexdigest(),'archive_sha256':hashlib.sha256(Path(path).read_bytes()).hexdigest(),'runs':runs,'repairs':rows,'totals':{'all':totals(rows),'completed':totals(completed),'timeout':totals(timeout),'visual_only_target':totals(visual),'pass_conversion':totals(success),'gatekeeper_ms':sum(r['gatekeeper_ms'] for r in runs),'diagnostic_ms':sum(r['diagnostic_ms'] for r in runs),'agent_ms':sum(r['agent_ms'] for r in runs),'fixed':sum(len(r['fixed']) for r in completed),'regressed':sum(len(r['regressed']) for r in completed)}}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('human');p.add_argument('--output',required=True);a=p.parse_args();Path(a.output).write_text(json.dumps(analyze(a.archive,a.human),indent=2)+'\n')
