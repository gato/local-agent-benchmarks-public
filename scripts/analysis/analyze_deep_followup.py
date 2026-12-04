#!/usr/bin/env python3
"""Read-only, aggregate v023 follow-up. Never execute archived commands or code.
Usage: python3 analyze_deep_followup.py ARCHIVE --output report.json
Optional Node parser check uses node --check only (no execution).
"""
import argparse, collections, difflib, hashlib, json, re, statistics, subprocess, zipfile, shutil
from pathlib import Path
from html.parser import HTMLParser
class Scripts(HTMLParser):
    def __init__(self): super().__init__(convert_charrefs=False); self.inside=False; self.blocks=[]
    def handle_starttag(self, tag, attrs):
        if tag=='script' and not dict(attrs).get('src') and dict(attrs).get('type','').lower() in ('','text/javascript','application/javascript','module'): self.inside=True; self.blocks.append('')
    def handle_endtag(self,tag):
        if tag=='script': self.inside=False
    def handle_data(self,data):
        if self.inside:self.blocks[-1]+=data

def med(xs): return statistics.median(xs) if xs else None

def analyze(path):
    z=zipfile.ZipFile(path); slots=collections.defaultdict(dict); sessions=collections.defaultdict(list)
    for n in z.namelist():
        m=re.search(r'/slots/(\d+-[ABCD])/',n)
        if not m:continue
        k=m[1]
        if n.endswith('/submission/index.html'):slots[k]['html']=z.read(n)
        elif re.search(r'/diagnostic-\d+/verdict.json$',n):slots[k].setdefault('diagnostics',{})[n.split('/')[-2]]=json.loads(z.read(n))
        elif n.endswith('/execution.json'):slots[k]['execution']=json.loads(z.read(n))
        elif n.endswith('/final-evaluation/evaluation.json'):slots[k]['eval']=json.loads(z.read(n))
        elif n.endswith('/final-evaluation/verdict.json'):slots[k]['verdict']=json.loads(z.read(n))
        elif '/sessions/' in n and n.endswith('.jsonl'):
            events=[json.loads(l) for l in z.read(n).splitlines()]; sessions[k].append(events)
    manifest=json.loads(z.read('marathon-v023/manifest.json')); assert all(hashlib.sha256(z.read('repository/'+name)).hexdigest()==digest for name,digest in manifest['repo']['hashes'].items())
    assert len(slots)==40 and sum('html' in s for s in slots.values())==38
    rows=[]
    for k,s in sorted(slots.items()):
        html=s.get('html'); e=s['eval']; v=s.get('verdict'); assert e['submissionUnchanged']
        if html is not None: assert hashlib.sha256(b'index.html'+html).hexdigest()==v['submission_sha256']
        r={'arm':k[-1],'result':e['status'],'bytes':len(html) if html else None,'lines':len(html.splitlines()) if html else None,'duration_ms':e['agentDurationMs'],'calls':collections.Counter(),'tool_errors':collections.Counter(),'node_commands':0,'syntax_marker_commands':0,'syntax_positive_output_commands':0,'source_pattern_commands':0,'explicit_assert_commands':0,'syntax_check':None,'replay_match':None,'direct_edit_insert_bytes':0,'direct_edit_remove_bytes':0,'direct_write_bytes':0,'sessions':len(sessions[k]),'read_result_bytes':0,'cross_session_exact_read_duplicates':0,'cross_session_exact_read_bytes':0,'read_results':0,'diagnostic_checkpoints':0,'diagnostic_checkpoint_matches':0,'initial_diagnostic_checkpoints':0,'initial_diagnostic_checkpoint_matches':0}
        if html is not None and shutil.which('node'):
            parser=Scripts();parser.feed(html.decode()); r['syntax_check']=bool(parser.blocks) and all(subprocess.run(['node','--check','-'],input=b.encode(),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10).returncode==0 for b in parser.blocks)
        state=None; replay_skips=0; previous_read_hashes=set(); boundaries=[]; validated_diagnostics=[]
        for events in sorted(sessions[k],key=lambda x:x[0]['timestamp']):
            calls=[]; results={}; current_read_hashes=set()
            for ev in events:
                msg=ev.get('message',{})
                if msg.get('role')=='assistant':calls.extend(c for c in msg.get('content',[]) if c.get('type')=='toolCall')
                elif msg.get('role')=='toolResult':results[msg['toolCallId']]=msg
            for c in calls:
                name=c['name']; a=c['arguments']; rr=results.get(c['id']); r['calls'][name]+=1
                if rr is None or rr.get('isError'):r['tool_errors'][name]+=1;continue
                if name=='read' and a.get('path','').endswith('index.html'):
                    text='\n'.join(x.get('text','') for x in rr.get('content',[])).encode(); digest=hashlib.sha256(text).hexdigest(); r['read_result_bytes']+=len(text);r['read_results']+=1
                    if digest in previous_read_hashes:r['cross_session_exact_read_duplicates']+=1;r['cross_session_exact_read_bytes']+=len(text)
                    current_read_hashes.add(digest)
                if name=='bash':
                    cmd=a.get('command',''); out='\n'.join(x.get('text','') for x in rr.get('content',[]));
                    if re.search(r'\bnode\b',cmd):
                        r['node_commands']+=1
                        if re.search(r'--check\b|new\s+Function\s*\(|\b(?:syntax|parses?)\b',cmd,re.I):
                            r['syntax_marker_commands']+=1
                            if re.search(r'(?:syntax|pars(?:e|es|ing))[^\n]{0,50}(?:\bOK\b|\bvalid\b|without (?:syntax )?errors|success)|no syntax errors',out,re.I):r['syntax_positive_output_commands']+=1
                        if re.search(r'\.includes\s*\(|\.test\s*\(|\.match\s*\(',cmd):r['source_pattern_commands']+=1
                        if re.search(r'\bassert(?:\.\w+)?\s*\(',cmd):r['explicit_assert_commands']+=1
                if name not in ('write','edit') or not a.get('path','').endswith('index.html'):continue
                if name=='write':
                    state=a['content'];r['direct_write_bytes']+=len(state.encode());continue
                for edit in a.get('edits',[]):
                    old,new=edit['oldText'],edit['newText'];r['direct_edit_insert_bytes']+=len(new.encode());r['direct_edit_remove_bytes']+=len(old.encode())
                    if state is not None and state.count(old)==1:state=state.replace(old,new,1)
                    else:replay_skips+=1
            previous_read_hashes.update(current_read_hashes)
            if state is not None:boundaries.append((max(ev.get('timestamp','') for ev in events),hashlib.sha256(b'index.html'+state.encode()).hexdigest(),state))
        for d in s.get('execution',{}).get('diagnostics',[]):
            label=d['label']; vd=s.get('diagnostics',{}).get(label)
            if not vd or not vd.get('submission_sha256'):continue
            assert vd['submission_sha256']==d['submissionSha256']
            eligible=[(t,h,src) for t,h,src in boundaries if t<=d['startedAt']]
            match=bool(eligible) and eligible[-1][1]==vd['submission_sha256']
            if match:validated_diagnostics.append((label,eligible[-1][2],vd))
            r['diagnostic_checkpoints']+=1;r['diagnostic_checkpoint_matches']+=int(match)
            if label=='diagnostic-00':r['initial_diagnostic_checkpoints']+=1;r['initial_diagnostic_checkpoint_matches']+=int(match)
        r['repair_diffs']=[]
        for (oldlabel,old,ov),(newlabel,new,nv) in zip(validated_diagnostics,validated_diagnostics[1:]):
            if int(newlabel.split('-')[-1])!=int(oldlabel.split('-')[-1])+1:continue
            oldlines,newlines=old.splitlines(),new.splitlines(); added=removed=0
            for op,i,j,a,b in difflib.SequenceMatcher(None,oldlines,newlines,autojunk=False).get_opcodes():
                if op!='equal':removed+=j-i;added+=b-a
            r['repair_diffs'].append({'added_lines':added,'removed_lines':removed,'old_lines':len(oldlines),'new_lines':len(newlines),'changed_line_fraction':(added+removed)/(len(oldlines)+len(newlines)),'old_result':ov['result'],'new_result':nv['result'],'old_pass':ov['counts']['pass'],'new_pass':nv['counts']['pass']})
        r['replay_skips']=replay_skips
        if html is not None:r['replay_match']=state is not None and state.encode()==html
        rows.append(r)
    agg={}
    for arm in 'ABCD':
        rs=[r for r in rows if r['arm']==arm]; sub=[r for r in rs if r['bytes'] is not None]; passes=[r for r in sub if r['result']=='PASS']; failures=[r for r in sub if r['result']!='PASS'];
        sums={key:sum(r[key] for r in rs) for key in ('node_commands','syntax_marker_commands','syntax_positive_output_commands','source_pattern_commands','explicit_assert_commands','direct_edit_insert_bytes','direct_edit_remove_bytes','direct_write_bytes','sessions','replay_skips','read_result_bytes','read_results','cross_session_exact_read_duplicates','cross_session_exact_read_bytes','diagnostic_checkpoints','diagnostic_checkpoint_matches','initial_diagnostic_checkpoints','initial_diagnostic_checkpoint_matches')}
        agg[arm]={**sums,'submissions':len(sub),'median_bytes':med([r['bytes'] for r in sub]),'median_lines':med([r['lines'] for r in sub]),'median_bytes_pass':med([r['bytes'] for r in passes]),'median_bytes_nonpass':med([r['bytes'] for r in failures]),'parser_pass':sum(r['syntax_check'] is True for r in sub),'parser_measured':sum(r['syntax_check'] is not None for r in sub),'nonpass_with_positive_syntax_output':sum(r['syntax_positive_output_commands']>0 for r in failures),'nonpass_submissions':len(failures),'replay_exact':sum(r['replay_match'] is True for r in sub),'calls':dict(sum((r['calls'] for r in rs),collections.Counter())),'tool_errors':dict(sum((r['tool_errors'] for r in rs),collections.Counter()))}
    diffs=[d for r in rows for d in r['repair_diffs']]; diff_summary={'measured_transitions':len(diffs),'median_added_lines':med([d['added_lines'] for d in diffs]),'median_removed_lines':med([d['removed_lines'] for d in diffs]),'min_changed_line_fraction':min((d['changed_line_fraction'] for d in diffs),default=None),'max_changed_line_fraction':max((d['changed_line_fraction'] for d in diffs),default=None),'median_changed_line_fraction':med([d['changed_line_fraction'] for d in diffs]),'conversions_to_pass':sum(d['new_result']=='PASS' and d['old_result']!='PASS' for d in diffs),'conversion_edit_line_totals':sorted(d['added_lines']+d['removed_lines'] for d in diffs if d['new_result']=='PASS' and d['old_result']!='PASS')}
    return {'repair_diff_summary':diff_summary,'frozen_source_hash_matches':len(manifest['repo']['hashes']),'archive_sha256':hashlib.sha256(Path(path).read_bytes()).hexdigest(),'method':'Session toolCall joined to toolResult by ID; successful calls only for command markers and direct mutation volume. Regex markers overlap and are not test counts. Direct replay ignores Bash and fuzzy edit semantics; final match alone does not prove intermediate fidelity. HTML script parser uses Node --check, not runtime execution. Aggregate only to protect blinding.','architectures':agg}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('archive');p.add_argument('--output',required=True);a=p.parse_args();out=analyze(a.archive);Path(a.output).write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(out,indent=2))
