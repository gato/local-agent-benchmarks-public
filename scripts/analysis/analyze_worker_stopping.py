#!/usr/bin/env python3
"""Audit archived phase termination and completion evidence; never execute archived commands or game code."""
import argparse, collections, hashlib, json, re, statistics, zipfile
from pathlib import Path

def sha(b): return hashlib.sha256(b).hexdigest()
def analyze(archive, human):
    z=zipfile.ZipFile(archive); names=set(z.namelist()); manifest=json.loads(z.read('marathon-v023/manifest.json'))
    assert sha(Path(archive).read_bytes())=='aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86'
    assert all(sha(z.read('repository/'+n))==h for n,h in manifest['repo']['hashes'].items())
    h=json.loads(Path(human).read_text()); assert h['frozen_sha']==manifest['repo']['sha']
    rows={r['slot']:r for r in h['rows'] if not r['repeat']}; assert len(rows)==40
    phases=[]; slots=[]; session_count=sum('/sessions/' in n and n.endswith('.jsonl') for n in names)
    for n in sorted(names):
        if not n.endswith('/execution.json'):continue
        d=json.loads(z.read(n)); base=n.rsplit('/',1)[0]; slot=n.split('/')[2]; arm=slot[-1]; e=json.loads(z.read(base+'/final-evaluation/evaluation.json')); r=rows[slot]
        assert e['status']==r['automatic_result'] and e['agentDurationMs']==r['agent_duration_ms']
        if e['indexPresent']:assert sha(z.read(base+'/submission/index.html'))==r['copied_inventory']['index.html']['sha256']
        ps=[dict(d,phase='implementation')] if arm=='A' else list(d['phases'].values())+d.get('workers',[])+d.get('gatekeepers',[])+d.get('repairs',[])
        workers=d.get('workers',[]); last_worker=workers[-1]['phase'] if workers else None
        ss=[]
        for p in ps:
            label=p['phase']; kind='worker' if label.startswith('worker-') else 'repair' if label.startswith('repair-') else 'gatekeeper' if label.startswith('gatekeeper-') else label
            eventfile=base+'/'+Path(p['stdoutFile']).name
            # Only completed public assistant text and tool results, not hidden reasoning content.
            msgs=[]; counts=collections.Counter(); settled=[]
            for line in z.read(eventfile).splitlines():
                x=json.loads(line); t=x.get('type'); counts[t]+=1
                if t=='message_end':msgs.append(x['message'])
                if t=='agent_settled':settled.append(x.get('aborted'))
            assistants=[(i,m) for i,m in enumerate(msgs) if m.get('role')=='assistant']; idx,last=assistants[-1] if assistants else (-1,{})
            final_text='\n'.join(c.get('text','') for c in last.get('content',[]) if c.get('type')=='text')
            tools=[(i,c) for i,m in assistants for c in m.get('content',[]) if c.get('type')=='toolCall']; results={m['toolCallId']:(i,m) for i,m in enumerate(msgs) if m.get('role')=='toolResult'}
            mutations=[(i,c,results[c['id']][0]) for i,c in tools if c['name'] in ('write','edit') and c['id'] in results and not results[c['id']][1].get('isError')]
            last_mutation=mutations[-1][2] if mutations else None
            after=[(i,c) for i,c in tools if last_mutation is not None and i>last_mutation]
            # Lexical, intentionally narrow: all-checks / all-requirements claim, not proof of test execution.
            claim=bool(re.search(r'\ball\b[^\n.!?]{0,100}\b(?:checks?|validations?|verifications?|requirements?|acceptance criteria|criteria)\b[^\n.!?]{0,100}\b(?:pass(?:ed|es)?|verified|met|satisfied)\b',final_text,re.I))
            budget=p.get('allocatedBudgetMs',p.get('timeoutMs'))
            if arm=='B' and kind=='implementation':budget=d['sharedBudgetMs']-d['phases']['planning']['durationMs']
            if arm=='D' and kind=='worker':assert budget is not None
            terminal=kind=='implementation' or label==last_worker
            rec={'slot':slot,'architecture':arm,'phase':label,'kind':kind,'final_implementation':terminal,'status':p['status'],'exit_code':p.get('exitCode'),'duration_ms':p['durationMs'],'budget_ms':budget,'budget_remaining_ms':budget-p['durationMs'] if budget is not None else None,'agent_end_events':counts['agent_end'],'settled_aborted':settled,'assistant_messages':len(assistants),'last_stop_reason':last.get('stopReason'),'last_assistant_text':final_text,'broad_all_pass_claim':claim,'tool_calls':len(tools),'explicit_tool_errors':sum(bool(m.get('isError')) for _,m in results.values()),'last_tool_error':bool(list(results.values())[-1][1].get('isError')) if results else None,'successful_direct_mutations':len(mutations),'calls_after_last_direct_mutation':len(after) if mutations else None,'bash_after_last_direct_mutation':sum(c['name']=='bash' for _,c in after) if mutations else None,'output_tokens_after_last_direct_mutation':sum(m.get('usage',{}).get('output',0) or 0 for i,m in assistants if last_mutation is not None and i>last_mutation) if mutations else None,'event_file':eventfile,'last_response_id':last.get('responseId')}
            if kind=='gatekeeper':rec['decision']=p.get('decision',{}).get('decision')
            phases.append(rec);ss.append(rec)
        impl=next((x for x in ss if x['final_implementation']),None)
        initial=d.get('diagnostics',[]); initial_result=initial[0]['verdictStatus'] if initial else (e['status'] if arm!='D' else None)
        slots.append({'slot':slot,'architecture':arm,'lifecycle':d['status'],'final_verdict':e['status'],'initial_implementation_verdict':initial_result,'human_playable':r['human']['playable'],'failure_reason':d.get('failureReason'),'agent_duration_ms':d['durationMs'],'unused_global_budget_ms':5400000-d['durationMs'],'final_implementation_phase':impl['phase'] if impl else None,'broad_all_pass_claim':impl['broad_all_pass_claim'] if impl else None,'implementation_status':impl['status'] if impl else None})
    assert len(slots)==40 and session_count==195
    def summarize(rs):
        return {'count':len(rs),'statuses':dict(collections.Counter(r['status'] for r in rs)),'last_stop_reasons':dict(collections.Counter(str(r['last_stop_reason']) for r in rs)),'agent_end_present':sum(r['agent_end_events']>0 for r in rs),'broad_claims':sum(r['broad_all_pass_claim'] for r in rs),'last_tool_error':sum(r['last_tool_error'] is True for r in rs),'no_direct_mutations':sum(r['successful_direct_mutations']==0 for r in rs),'mutated_without_later_bash':sum(r['bash_after_last_direct_mutation']==0 for r in rs),'mutated_with_later_bash':sum((r['bash_after_last_direct_mutation'] or 0)>0 for r in rs),'budget_remaining_min_ms':min((r['budget_remaining_ms'] for r in rs if r['budget_remaining_ms'] is not None),default=None),'duration_ms':sum(r['duration_ms'] for r in rs)}
    return {'archive_sha256':sha(Path(archive).read_bytes()),'human_sha256':sha(Path(human).read_bytes()),'frozen_source_hashes':len(manifest['repo']['hashes']),'session_count':session_count,'phase_count':len(phases),'phase_summary':{k:summarize([r for r in phases if r['kind']==k]) for k in sorted({r['kind'] for r in phases})},'final_implementation_summary':{a:summarize([r for r in phases if r['final_implementation'] and r['architecture']==a]) for a in 'ABCD'},'slots':slots,'phases':phases,'limitations':['Broad completion claims are lexical matches, not a complete semantic annotation.','Bash after last direct mutation is a proxy for opportunity to test, not proof of testing. Bash may mutate code; direct edit/write is not exhaustive.','Phase completion does not prove doneWhen satisfaction. Final failures do not prove earlier packet failure.','D initial diagnostic and final verdict refer to different checkpoints. Human assessments are final-only.','No game code or archived commands executed.']}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('human');p.add_argument('--output',required=True);a=p.parse_args();Path(a.output).write_text(json.dumps(analyze(a.archive,a.human),indent=2)+'\n')
