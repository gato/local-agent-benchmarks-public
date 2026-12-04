#!/usr/bin/env python3
"""Archived tool error audit. Never execute archived commands. Recovery is a proxy, not proof of semantic repair."""
import argparse, collections, hashlib, json, re, zipfile
from pathlib import Path

def sha(b): return hashlib.sha256(b).hexdigest()
def classify(tool,s):
    if 'output token limit' in s: return 'output_limit'
    if tool=='edit':
        if 'No changes made' in s:return 'edit_no_change'
        if 'Could not find' in s:return 'edit_exact_match'
    if 'ENOENT' in s or 'Path not found' in s:return 'path_missing'
    if tool=='bash':return 'bash_reported_error'
    return 'other'
def analyze(path):
    z=zipfile.ZipFile(path); manifest=json.loads(z.read('marathon-v023/manifest.json'))
    assert all(sha(z.read('repository/'+n))==h for n,h in manifest['repo']['hashes'].items())
    sessions=[]; failures=[]; totals=collections.defaultdict(collections.Counter)
    assert sha(Path(path).read_bytes())=='aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86'
    verdicts={re.search(r'/slots/(\d+-[ABCD])/',n)[1]:json.loads(z.read(n))['status'] for n in z.namelist() if n.endswith('/final-evaluation/evaluation.json')}
    assert len(verdicts)==40
    for n in sorted(z.namelist()):
        if '/sessions/' not in n or not n.endswith('.jsonl'):continue
        slot=re.search(r'/slots/(\d+-[ABCD])/',n)[1]; arm=slot[-1]
        events=[json.loads(l) for l in z.read(n).splitlines()]; msgs=[e['message'] for e in events if 'message' in e]
        calls=[]; results={}; assistants=[]; rec=collections.Counter()
        for i,m in enumerate(msgs):
            if m.get('role')=='assistant':
                assistants.append(i)
                for c in m.get('content',[]):
                    if c.get('type')=='toolCall':calls.append((i,c))
            elif m.get('role')=='toolResult':results[m['toolCallId']]=(i,m)
        assert len(calls)==len({c['id'] for _,c in calls})
        assert {c['id'] for _,c in calls}==set(results)
        follow=set(); producing=set(); error_ids=[]
        for j,(i,c) in enumerate(calls):
            t=c['name']; rec['calls']+=1;rec['calls_'+t]+=1
            if c['id'] not in results:rec['missing_results']+=1;continue
            ri,r=results[c['id']]; rec['results']+=1
            if not r.get('isError'):continue
            rec['errors']+=1;rec['errors_'+t]+=1;error_ids.append(c['id']); producing.add(i)
            text='\n'.join(x.get('text','') for x in r.get('content',[])); cat=classify(t,text);rec['category_'+cat]+=1
            nxt=next((k for k in assistants if k>ri),None)
            if nxt is not None:follow.add(nxt)
            later=[(k,d,results.get(d['id'])) for k,d in calls[j+1:] if k>ri]
            same=next(((k,d,rr) for k,d,rr in later if d['name']==t),None)
            same_success=next(((k,d,rr) for k,d,rr in later if d['name']==t and rr and not rr[1].get('isError')),None)
            target=c.get('arguments',{}).get('path'); mutation=next(((k,d,rr) for k,d,rr in later if target and d['name'] in ('write','edit') and d.get('arguments',{}).get('path')==target and rr and not rr[1].get('isError')),None)
            rec['has_later_same_tool_success']+=bool(same_success);rec['first_same_tool_success']+=bool(same and same[2] and not same[2][1].get('isError'));rec['no_later_same_tool']+=same is None
            rec['error_result_duration_ms']+=r.get('durationMs') or 0
            rec['missing_error_duration']+=r.get('durationMs') is None
            failures.append({'slot':slot,'session':n.split('/')[-1],'tool_id':c['id'],'tool':t,'category':cat,'result_text':text,'duration_ms':r.get('durationMs'),'target':target,'producing_assistant_output_tokens':msgs[i].get('usage',{}).get('output'),'producing_assistant_duration_ms':msgs[i].get('durationMs'),'producing_stop_reason':msgs[i].get('stopReason'),'arguments_sha256':sha(json.dumps(c.get('arguments',{}),sort_keys=True).encode()),'next_assistant_tool_calls':[{'id':d['id'],'tool':d['name']} for d in msgs[nxt].get('content',[]) if d.get('type')=='toolCall'] if nxt is not None else [],'first_later_same_tool_id':same[1]['id'] if same else None,'first_later_same_tool_error':same[2][1].get('isError') if same and same[2] else None,'later_same_tool_success_id':same_success[1]['id'] if same_success else None,'later_same_target_mutation_id':mutation[1]['id'] if mutation else None,'later_same_target_mutation_tool':mutation[1]['name'] if mutation else None,'next_assistant_output_tokens':msgs[nxt].get('usage',{}).get('output') if nxt is not None else None})
        rec['assistant_output_tokens']=sum(msgs[i].get('usage',{}).get('output',0) or 0 for i in assistants)
        rec['post_error_assistant_messages']=len(follow);rec['post_error_output_tokens']=sum(msgs[i].get('usage',{}).get('output',0) or 0 for i in follow)
        rec['post_error_assistant_duration_ms']=sum(msgs[i].get('durationMs',0) or 0 for i in follow)
        rec['error_producing_assistant_messages']=len(producing);rec['error_producing_output_tokens']=sum(msgs[i].get('usage',{}).get('output',0) or 0 for i in producing)
        rec['producing_or_following_output_tokens']=sum(msgs[i].get('usage',{}).get('output',0) or 0 for i in producing|follow)
        rec['sessions']=1;rec['sessions_with_errors']=bool(error_ids);totals[arm].update(rec)
        sessions.append({'slot':slot,'session':n.split('/')[-1],**rec})
    assert len(sessions)==195
    assert len(failures)==84
    assert sum(a['calls'] for a in totals.values())==1976
    assert sum(a['results'] for a in totals.values())==1976
    return {'archive_sha256':sha(Path(path).read_bytes()),'frozen_source_hashes':len(manifest['repo']['hashes']),'method':'Explicit isError toolResult only. Later same-tool success is a session-local proxy, not proof the same problem was resolved. Next assistant messages counted once per session, include unrelated work and exclude subsequent recovery turns. Tool and assistant durations are archived fields, not causal overhead. No archived commands executed.','architectures':dict(totals),'slot_outcomes':[{'slot':s,'verdict':v,'explicit_errors':sum(e['slot']==s for e in failures)} for s,v in sorted(verdicts.items())],'sessions':sessions,'errors':failures}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('--output',required=True);a=p.parse_args();Path(a.output).write_text(json.dumps(analyze(a.archive),indent=2)+'\n')
