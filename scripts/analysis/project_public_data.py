#!/usr/bin/env python3
"""Recreate the public data projections from the private frozen evidence and analysis JSONs.
Run only with authorized local access. Does not publish or execute archived code.
Output is a new directory; review the resulting files before distribution.
"""
import argparse, json, csv, hashlib, zipfile, pathlib, collections
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--archive',type=pathlib.Path,required=True)
p.add_argument('--review',type=pathlib.Path,required=True)
p.add_argument('--reports',type=pathlib.Path,required=True)
p.add_argument('--output',type=pathlib.Path,required=True)
a=p.parse_args();R=a.reports;D=a.output
if D.exists():raise SystemExit('Choose a new output directory; refusing to overwrite existing data.')
D.mkdir(parents=True)
def sha(b):return hashlib.sha256(b).hexdigest()
def read(f):
 p=R/f
 if f=='marathon-v023-d-analysis.json' and not p.exists():p=R/'d-analysis.json'
 return json.loads(p.read_text())
def write(p,x):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(x,indent=2,sort_keys=True,allow_nan=False)+'\n')
def put(p,b):p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(b)
def pick(d,keys):return {k:d[k] for k in keys.split() if k in d}
def nums(v):
 if v is None or isinstance(v,(int,float,bool)):return v
 if isinstance(v,dict):return {k:nums(x) for k,x in v.items() if not isinstance(x,str)}
 if isinstance(v,list):return [nums(x) for x in v if not isinstance(x,str)]
 return None

def check(q):return {**pick(q,'id status blocked_by'), 'metrics':nums(q.get('metrics',{}))}
def source_check(q):return {**pick(q,'direction'), 'checks':[check(x) for x in q.get('checks',[])]} if isinstance(q,dict) else None
z=zipfile.ZipFile(a.archive); m=json.loads(z.read('marathon-v023/manifest.json'))
assert sha(a.archive.read_bytes())=='aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86'
assert sha(a.review.read_bytes())=='215abe46e6b77e62d34756b2daf0e492d50e5a33b41adce93c5d72f3a8e81f25'
assert len(m['repo']['hashes'])==9
for n,h in m['repo']['hashes'].items():assert sha(z.read('repository/'+n))==h
# Per-attempt public evaluation data: explicitly chosen fields only, no raw notes, paths, run UUIDs, commands or generated code.
h=read('human-evaluation.json'); assert h['provenance']['review_sha256']==sha(a.review.read_bytes()); human={x['slot']:x for x in h['slots']}; tool=collections.defaultdict(collections.Counter)
for n in z.namelist():
 if '/sessions/' not in n or not n.endswith('.jsonl'):continue
 slot=n.split('/')[2];tool[slot]['sessions']+=1
 for line in z.read(n).splitlines():
  msg=json.loads(line).get('message',{})
  if msg.get('role')=='assistant':
   tool[slot]['output_tokens']+=msg.get('usage',{}).get('output',0) or 0
   tool[slot]['input_tokens']+=msg.get('usage',{}).get('input',0) or 0
   tool[slot]['tool_calls']+=sum(c.get('type')=='toolCall' for c in msg.get('content',[]) if isinstance(c,dict))
  if msg.get('role')=='toolResult':tool[slot]['explicit_tool_errors']+=bool(msg.get('isError'))
rows=[]
for n in sorted(n for n in z.namelist() if n.endswith('/final-evaluation/evaluation.json')):
 e=json.loads(z.read(n));slot=n.split('/')[2];u=human[slot]; assert e['status']==u['automatic'] and e['agentDurationMs']==u['agent_duration_ms']; delivered=e['indexPresent'];v=json.loads(z.read(n.removesuffix('evaluation.json')+'verdict.json')) if delivered else {}
 rows.append({'slot':slot,'architecture':e['architecture'],'delivered':delivered,'automatic':e['status'],'agent_status':e['agentStatus'],'agent_duration_ms':e['agentDurationMs'],'contract':v.get('contract',{}).get('status'),'submission_sha256':v.get('submission_sha256'),'automatic_checks':[check(q) for q in v.get('requirements',[])],'human':pick(u,'playable checks composite functional product observations quality'),'usage':{k:tool[slot][k] for k in ['sessions','output_tokens','input_tokens','tool_calls','explicit_tool_errors']}})
assert len(rows)==40
write(D/'attempts.json',rows)
with (D/'attempts.csv').open('w',newline='') as f:
 keys=['slot','architecture','delivered','automatic','agent_status','agent_duration_ms','human_playable','human_composite','human_functional','human_product','auto_pass_checks','output_tokens','input_tokens','tool_calls','explicit_tool_errors','sessions'];w=csv.DictWriter(f,fieldnames=keys);w.writeheader()
 for r in rows:w.writerow({**pick(r,'slot architecture delivered automatic agent_status agent_duration_ms'), **{'human_'+k:r['human'][k] for k in ('playable','composite','functional','product')},'auto_pass_checks':sum(x['status']=='PASS' for x in r['automatic_checks']) if r['delivered'] else None,**r['usage']})
# Every derived report has a deliberately projected machine-readable companion.
proj={}
proj['human-evaluation.json']={**pick(h,'all_human_yes architectures check_totals movement_only_slots overall per_check provenance repeats slots verdict_playability visual_only_slots'),'disagreements':[pick(x,'automatic check human metrics slot') for x in h['disagreements']]}
f=read('failure-analysis.json');proj['failure-analysis.json']={**pick(f,'archive_sha256 frozen_sha archive_files statistics limitations'),'cohorts':{k:[{**pick(x,'slot status pass_count counts submission_sha256 movement_only_failure duration_ms agent_status failure_families'),'contract':(x.get('contract') or {}).get('status'),'checks':[check(q) for q in x.get('checks',[])]} for x in v] for k,v in f['cohorts'].items()}}
p=read('plan-propagation.json');proj['plan-propagation.json']={**pick(p,'archive_sha256 frozen_commit frozen_source_hashes scope method coordinate_spec aggregate'),'slots':[{**pick(x,'slot arm final_evaluation_status plan_label source_label initial_checkpoint initial_sha256 final_sha256 initial_verdict final_verdict direct_replay_final_exact direct_replay_skipped_edits final_source_label'), 'initial_runtime':source_check(x.get('initial_runtime')), 'final_runtime':source_check(x.get('final_runtime'))} for x in p['slots']]}
for name in ['requirements-coverage.json','static-complexity-POST-LOCK.json','deep-followup.json','consolidated-audit.json']:
 proj[name]=read(name)
# Do not include report free-text code snippets, command strings, raw diffs or trace records.
r=read('repair-precision.json');rr=[]
for x in r['repairs']:
 rr.append({**pick(x,'slot repair status duration_ms metrics comparison before_sha after_sha before_pass after_pass fixed regressed added_lines removed_lines'), 'decision':(x.get('decision') or {}).get('decision'), 'visual_only_target':all('visual change insufficient' in f['summary'] and 'response correct' in f['summary'] for f in x['before_failures']), 'before_failures':[check(q) for q in x['before_failures']], 'after_failures':[check(q) for q in x['after_failures']]})
proj['repair-precision.json']={**pick(r,'human_sha256 archive_sha256 totals'), 'repairs':rr,'runs':[{**pick(x,'human_playable human_checks slot agent_ms diagnostic_ms gatekeeper_ms diagnostics final'),'gatekeepers':[{**pick(g,'phase duration_ms metrics'),'decision':(g.get('decision') or {}).get('decision')} for g in x['gatekeepers']]} for x in r['runs']]}
c=read('implementation-churn.json');sessionkeys='phase duration_ms output_tokens before_lines read_calls read_bytes prior_session_duplicate_reads prior_session_duplicate_bytes same_session_duplicate_reads before_first_mutation_calls before_first_mutation_read_bytes writes edits added_lines removed_lines mutation_failures max_single_mutation_removed write_payload_bytes edit_old_bytes edit_new_bytes retained_lines_in_full_writes after_lines boundary_added boundary_removed boundary_retained boundary_after_sha256'
proj['implementation-churn.json']={**pick(c,'diagnostic_checkpoint_count diagnostic_checkpoint_matches archive_sha256 frozen_source_hashes session_count submission_count method architectures'),'slots':[{**pick(x,'slot arm verdict final_lines exact_replay replay_skips final_sha256'),'sessions':[{'session_index':i+1,**pick(s,sessionkeys)} for i,s in enumerate(x['sessions'])]} for x in c['slots']]}
t=read('test-validity.json');proj['test-validity.json']=pick(t,'aggregate archive_sha256 frozen_sha integrity limitations locked_at manual_labels per_slot review_csv_sha256 review_json_sha256 schema_version tool_counts');proj['test-validity.json']['call_classifications']=[pick(x,'slot flags tool_error command_sha256 output_sha256') for x in t['call_ledger']]
e=read('tool-error-recovery.json');proj['tool-error-recovery.json']={**pick(e,'archive_sha256 frozen_source_hashes method architectures slot_outcomes'),'errors':[{**pick(x,'slot tool category duration_ms producing_assistant_output_tokens producing_assistant_duration_ms producing_stop_reason first_later_same_tool_error later_same_target_mutation_tool next_assistant_output_tokens'),'later_same_tool_success':bool(x.get('later_same_tool_success_id')),'later_same_tool_attempt':bool(x.get('first_later_same_tool_id')),'later_same_target_mutation':bool(x.get('later_same_target_mutation_id'))} for x in e['errors']]}
o=read('observation-interface.json');proj['observation-interface.json']={**pick(o,'archive_sha256 checks controls frozen_sha review_sha256 synthetic_predicate_tests threshold_sensitivity'),'disagreements':[pick(x,'automatic check human metrics slot') for x in o['disagreements']],'games':[{**pick(x,'console_errors playable slot verdict'),'contract':(x.get('contract') or {}).get('status')} for x in o['games']]}
w=read('worker-stopping.json');proj['worker-stopping.json']={**pick(w,'archive_sha256 human_sha256 frozen_source_hashes session_count phase_count phase_summary final_implementation_summary limitations'),'slots':[pick(x,'slot architecture lifecycle final_verdict initial_implementation_verdict human_playable agent_duration_ms unused_global_budget_ms final_implementation_phase broad_all_pass_claim implementation_status') for x in w['slots']],'phases':[pick(x,'slot architecture phase kind final_implementation status exit_code duration_ms budget_ms budget_remaining_ms agent_end_events settled_aborted assistant_messages last_stop_reason broad_all_pass_claim tool_calls explicit_tool_errors last_tool_error successful_direct_mutations calls_after_last_direct_mutation bash_after_last_direct_mutation output_tokens_after_last_direct_mutation') for x in w['phases']]}
d=read('marathon-v023-d-analysis.json');proj['d-analysis.json']=pick(d,'source_file_count experiment frozen_repo_sha prompt_sha256 model verifier_version global_budget_minutes marathon_summary by_architecture d_attribution transitions')
for name,obj in proj.items():write(D/name,obj)

print(f'Projected {len(rows)} attempts and {len(proj)} analysis JSON files into {D}. Review before publication.')
