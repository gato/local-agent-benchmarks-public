#!/usr/bin/env python3
"""Read-only archived direct-write/edit replay; never executes archived code."""
import argparse, collections, difflib, hashlib, json, re, statistics, zipfile
from pathlib import Path

def sha(b): return hashlib.sha256(b).hexdigest()
def delta(a,b):
    a,b=a.splitlines(),b.splitlines()
    removed=added=0
    for op,i,j,k,l in difflib.SequenceMatcher(None,a,b,autojunk=False).get_opcodes():
        if op!='equal': removed+=j-i; added+=l-k
    return added,removed

def analyze(path):
    z=zipfile.ZipFile(path); slots=collections.defaultdict(dict); histories=collections.defaultdict(dict)
    manifest=json.loads(z.read('marathon-v023/manifest.json'))
    assert all(sha(z.read('repository/'+n))==h for n,h in manifest['repo']['hashes'].items())
    for n in z.namelist():
        m=re.search(r'/slots/(\d+-[ABCD])/',n)
        if not m: continue
        s=slots[m[1]]
        if n.endswith('/execution.json'): s['execution']=json.loads(z.read(n))
        elif n.endswith('/submission/index.html'): s['html']=z.read(n)
        elif n.endswith('/final-evaluation/verdict.json'): s['verdict']=json.loads(z.read(n))
        elif n.endswith('/final-evaluation/evaluation.json'): s['evaluation']=json.loads(z.read(n))
        elif re.search(r'/diagnostic-\d+/verdict.json$',n): s.setdefault('diagnostics',{})[n.split('/')[-2]]=json.loads(z.read(n))
        elif '/sessions/' in n and n.endswith('.jsonl'): histories[m[1]][n.split('/')[-1]]=[json.loads(l) for l in z.read(n).splitlines()]
    assert len(slots)==40
    rows=[]
    for slot,s in sorted(slots.items()):
        e=s['execution']; html=s.get('html'); assert s['evaluation']['submissionUnchanged']
        if html is not None: assert sha(b'index.html'+html)==s['verdict']['submission_sha256']
        phases={n:p for p in e.get('workers',[])+e.get('repairs',[])+e.get('gatekeepers',[])+list(e.get('phases',{}).values()) for n in p.get('newSessions',[])}
        state=''; skips=0; prior_reads=set(); records=[]
        for name,events in sorted(histories[slot].items(),key=lambda kv:kv[1][0]['timestamp']):
            p=phases.get(name,{}); before=state; seen=set(); calls=[]; results={}
            for ev in events:
                msg=ev.get('message',{})
                if msg.get('role')=='assistant': calls.extend(c for c in msg.get('content',[]) if c.get('type')=='toolCall')
                elif msg.get('role')=='toolResult': results[msg['toolCallId']]=msg
            r={'session':name,'ended_at':max(ev.get('timestamp','') for ev in events),'phase':p.get('phase','unmapped'),'duration_ms':p.get('durationMs'),'output_tokens':p.get('metrics',{}).get('outputTokensObserved'),'before_lines':len(state.splitlines()),'read_calls':0,'read_bytes':0,'prior_session_duplicate_reads':0,'prior_session_duplicate_bytes':0,'same_session_duplicate_reads':0,'before_first_mutation_calls':collections.Counter(),'before_first_mutation_read_bytes':0,'writes':0,'edits':0,'added_lines':0,'removed_lines':0,'mutation_failures':0,'max_single_mutation_removed':0,'first_mutation_tool_id':None,'mutations':[],'read_records':[],'write_payload_bytes':0,'edit_old_bytes':0,'edit_new_bytes':0,'retained_lines_in_full_writes':0}
            for c in calls:
                a=c['arguments']; tool=c['name']; result=results.get(c['id']); ok=result is not None and not result.get('isError'); target=a.get('path','').endswith('index.html')
                if not r['first_mutation_tool_id'] and not (ok and target and tool in ('write','edit')): r['before_first_mutation_calls'][tool]+=1
                if not ok: continue
                if tool=='read' and target:
                    b='\n'.join(x.get('text','') for x in result.get('content',[])).encode(); h=sha(b); r['read_calls']+=1;r['read_bytes']+=len(b)
                    if h in prior_reads:r['prior_session_duplicate_reads']+=1;r['prior_session_duplicate_bytes']+=len(b)
                    if h in seen:r['same_session_duplicate_reads']+=1
                    r['read_records'].append({'tool_id':c['id'],'bytes':len(b),'sha256':h,'seen_in_prior_session':h in prior_reads,'seen_in_same_session':h in seen,'before_first_mutation':not bool(r['first_mutation_tool_id'])})
                    seen.add(h)
                    if not r['first_mutation_tool_id']:r['before_first_mutation_read_bytes']+=len(b)
                if not target or tool not in ('write','edit'):continue
                if not r['first_mutation_tool_id']:r['first_mutation_tool_id']=c['id']
                old=state
                if tool=='write':
                    state=a['content'];r['writes']+=1;r['write_payload_bytes']+=len(state.encode())
                else:
                    r['edits']+=1
                    for edit in a.get('edits',[]):
                        x,y=edit['oldText'],edit['newText'];r['edit_old_bytes']+=len(x.encode());r['edit_new_bytes']+=len(y.encode())
                        if state.count(x)==1:state=state.replace(x,y,1)
                        else: skips+=1;r['mutation_failures']+=1
                add,rem=delta(old,state);r['added_lines']+=add;r['removed_lines']+=rem;r['max_single_mutation_removed']=max(r['max_single_mutation_removed'],rem)
                r['mutations'].append({'tool_id':c['id'],'tool':tool,'before_lines':len(old.splitlines()),'after_lines':len(state.splitlines()),'added':add,'removed':rem,'retained':len(old.splitlines())-rem,'before_sha256':sha(b'index.html'+old.encode()),'after_sha256':sha(b'index.html'+state.encode())})
                if tool=='write':r['retained_lines_in_full_writes']+=len(old.splitlines())-rem
            prior_reads.update(seen)
            add,rem=delta(before,state);r.update(after_lines=len(state.splitlines()),boundary_added=add,boundary_removed=rem,boundary_retained=len(before.splitlines())-rem,boundary_after_sha256=sha(b'index.html'+state.encode()))
            records.append(r)
        match=html is not None and state.encode()==html and skips==0
        checkpoints=[]
        for d in e.get('diagnostics',[]):
            v=s.get('diagnostics',{}).get(d['label'])
            if not v or not v.get('submission_sha256'):continue
            assert v['submission_sha256']==d['submissionSha256']
            eligible=[r for r in records if r['ended_at']<=d['startedAt']]
            checkpoints.append({'label':d['label'],'expected_sha256':v['submission_sha256'],'replayed_sha256':eligible[-1]['boundary_after_sha256'] if eligible else None,'matched':bool(eligible) and eligible[-1]['boundary_after_sha256']==v['submission_sha256']})
        rows.append({'slot':slot,'arm':slot[-1],'verdict':s['evaluation']['status'],'final_lines':len(html.splitlines()) if html else None,'exact_replay':match,'replay_skips':skips,'final_sha256':sha(b'index.html'+html) if html is not None else None,'diagnostic_checkpoints':checkpoints,'sessions':records})
    keys=['read_calls','read_bytes','prior_session_duplicate_reads','prior_session_duplicate_bytes','same_session_duplicate_reads','before_first_mutation_read_bytes','writes','edits','added_lines','removed_lines','boundary_added','boundary_removed','write_payload_bytes','edit_old_bytes','edit_new_bytes','retained_lines_in_full_writes']
    def sums(rs):return {k:sum(r[k] for r in rs) for k in keys}
    arms={}
    for a in 'ABCD':
        rr=[r for r in rows if r['arm']==a]; valid=[r for r in rr if r['exact_replay']]; sr=[s for r in valid for s in r['sessions']]; allsr=[s for r in rr for s in r['sessions']]; total=sums(sr); final=sum(r['final_lines'] for r in valid)
        assert total['added_lines']-total['removed_lines']==final
        workers=[s for s in allsr if s['phase'].startswith('worker-')]; later=[s for s in workers if s['phase']!='worker-01']; mut=[s for s in later if s['first_mutation_tool_id']]
        finalworkers=[w[-1] for r in rr if (w:=[s for s in r['sessions'] if s['phase'].startswith('worker-')])]
        arms[a]={'exact_runs':len(valid),'submitted':sum(r['final_lines'] is not None for r in rr),'exact_replay_totals':total,'exact_final_lines':final,'all_session_read_totals':{k:v for k,v in sums(allsr).items() if 'read' in k or k=='prior_session_duplicate_bytes'},'workers':len(workers),'later_workers':len(later),'later_mutating_workers':len(mut),'later_workers_read_before_mutation':sum(s['before_first_mutation_read_bytes']>0 for s in mut),'later_pre_mutation_read_bytes':sum(s['before_first_mutation_read_bytes'] for s in mut),'later_pre_mutation_calls':dict(sum((collections.Counter(s['before_first_mutation_calls']) for s in mut),collections.Counter())),'final_worker_count':len(finalworkers),'final_worker_ms':sum(s['duration_ms'] or 0 for s in finalworkers),'final_worker_output_tokens':sum(s['output_tokens'] or 0 for s in finalworkers),'all_worker_ms':sum(s['duration_ms'] or 0 for s in workers),'all_worker_output_tokens':sum(s['output_tokens'] or 0 for s in workers)}
        valid_later=[s for r in valid for s in r['sessions'] if s['phase'].startswith('worker-') and s['phase']!='worker-01']
        def stage_summary(ss):
            if not ss:return None
            return {'count':len(ss),'median_duration_ms':statistics.median(s['duration_ms'] for s in ss),'median_output_tokens':statistics.median(s['output_tokens'] for s in ss),'median_read_bytes':statistics.median(s['read_bytes'] for s in ss),'total_duration_ms':sum(s['duration_ms'] for s in ss),'total_output_tokens':sum(s['output_tokens'] for s in ss)}
        arms[a].update(median_removed_per_final_line=statistics.median(sum(s['removed_lines'] for s in r['sessions'])/r['final_lines'] for r in valid),later_boundary_count=len(valid_later),later_boundary_input_lines=sum(s['before_lines'] for s in valid_later),later_boundary_retained_lines=sum(s['boundary_retained'] for s in valid_later),later_boundary_removed_lines=sum(s['boundary_removed'] for s in valid_later),stages={'foundation':stage_summary([s for s in workers if s['phase']=='worker-01']),'intermediate':stage_summary([s for s in workers if s['phase']!='worker-01' and s not in finalworkers]),'final':stage_summary(finalworkers)})
    checkpoints=[c for r in rows for c in r['diagnostic_checkpoints']]
    assert len(checkpoints)==15 and all(c['matched'] for c in checkpoints)
    assert sum(len(v) for v in histories.values())==195
    assert sum('html' in v for v in slots.values())==38
    return {'diagnostic_checkpoint_count':len(checkpoints),'diagnostic_checkpoint_matches':sum(c['matched'] for c in checkpoints),'archive_sha256':sha(Path(path).read_bytes()),'frozen_source_hashes':len(manifest['repo']['hashes']),'session_count':sum(len(v) for v in histories.values()),'submission_count':sum('html' in v for v in slots.values()),'method':'Direct successful tool writes/edits to index.html only; line SequenceMatcher with autojunk disabled. Exact cohort requires final byte equality and zero skipped edits. All 15 D diagnostic checkpoint hashes reproduced; other intermediate states not independently authenticated. Bash mutations not replayed. Read bytes are tool output, not inference tokens. Session-boundary delta differs from sum of operation deltas.','architectures':arms,'slots':rows}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('--output',required=True);a=p.parse_args();Path(a.output).write_text(json.dumps(analyze(a.archive),indent=2)+'\n')
