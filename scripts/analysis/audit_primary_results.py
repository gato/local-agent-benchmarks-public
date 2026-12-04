#!/usr/bin/env python3
"""Recalculate publication primary metrics from the private frozen archive and locked review.
No external dependencies. Never executes archived code. Output has no raw notes, paths or per-game source.
Usage: python3 audit_primary_results.py ARCHIVE JOINED_REVIEW_JSON --output primary-results-audit.json
"""
import argparse
import collections
import hashlib
import json
import statistics
import zipfile
from pathlib import Path

ARCHIVE_SHA='aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86'
REVIEW_SHA='215abe46e6b77e62d34756b2daf0e492d50e5a33b41adce93c5d72f3a8e81f25'
REV='4aa67587215c5d31f8136211a09a1a2d1030e3e3'

def sha(data): return hashlib.sha256(data).hexdigest()
def require(test,msg):
    if not test: raise ValueError(msg)

def audit(archive,review):
    require(sha(Path(archive).read_bytes())==ARCHIVE_SHA,'Frozen archive mismatch')
    raw=Path(review).read_bytes(); require(sha(raw)==REVIEW_SHA,'Locked review mismatch')
    human=json.loads(raw); require(human['frozen_sha']==REV,'Human revision mismatch')
    rows={r['slot']:r for r in human['rows'] if not r['repeat']}
    require(len(rows)==40 and len(human['rows'])==44,'Unexpected human inventory')
    tokens=collections.Counter(); calls=collections.Counter(); errors=collections.Counter(); sessions=0
    evals={}; paired=collections.Counter(); delivery=0
    with zipfile.ZipFile(archive) as z:
        names=z.namelist(); require(len(names)==len(set(names)),'Duplicate archive paths')
        manifest=json.loads(z.read('marathon-v023/manifest.json'))
        require(manifest['repo']['sha']==REV,'Frozen revision mismatch')
        require(len(manifest['repo']['hashes'])==9,'Frozen source inventory mismatch')
        for name,digest in manifest['repo']['hashes'].items():require(sha(z.read('repository/'+name))==digest,'Frozen source hash mismatch')
        for name in names:
            if name.endswith('/final-evaluation/evaluation.json'):
                slot=name.split('/')[2]; require(slot not in evals,'Duplicate slot'); e=json.loads(z.read(name)); evals[slot]=e
                r=rows[slot]; require(e['architecture']==r['architecture'] and e['status']==r['automatic_result'] and e['agentDurationMs']==r['agent_duration_ms'],'Evaluation/review mismatch')
                require(e['gitRevision']==REV,'Run revision mismatch')
                if e['indexPresent']:
                    delivery+=1; artifact=z.read(name.removesuffix('final-evaluation/evaluation.json')+'submission/index.html')
                    require(sha(b'index.html'+artifact)==e['verdict']['submissionSha256']==r['verifier_submission_sha256'],'Submission hash mismatch')
                    require(sha(artifact)==r['copied_inventory']['index.html']['sha256'],'Copied artifact hash mismatch')
                    require(e['submissionUnchanged'] is True,'Evaluator changed submission')
                    require(len(r['automatic_checks'])==14,'Wrong check count')
                    verdict=json.loads(z.read(name.removesuffix('evaluation.json')+'verdict.json'))
                    require({q['id']:q['status'] for q in verdict['requirements']}==r['automatic_checks'],'Checklist mismatch')
                    for key,v in r['automatic_checks'].items():paired[(v,r['human']['checks'][key])]+=1
                else:require(e['status']=='NO_SUBMISSION','Missing submission not classified')
            elif '/sessions/' in name and name.endswith('.jsonl'):
                sessions+=1; arm=name.split('/')[2][-1]
                for line in z.read(name).splitlines():
                    message=json.loads(line).get('message',{})
                    if message.get('role')=='assistant':
                        tokens[arm]+=message.get('usage',{}).get('output',0) or 0
                        calls[arm]+=sum(c.get('type')=='toolCall' for c in message.get('content',[]) if isinstance(c,dict))
                    elif message.get('role')=='toolResult':errors[arm]+=bool(message.get('isError'))
    require(set(evals)==set(rows) and delivery==38 and sessions==195,'Unexpected cohort')
    arms={}
    weights={'movement':15,'combat':15,'completeness':15,'stability':10,'camera':5,'world':10,'graphics':10,'enemies':10,'polish':10}
    scores=[]
    for r in rows.values():
        h=r['human']; q=h['quality'] if h.get('available') else {}
        for keys,field in [(list(weights)[:5],'functional_60'),(list(weights)[5:],'product_40')]:
            calculated=sum(q[k]*weights[k]/4 for k in keys) if all(isinstance(q.get(k),int) for k in keys) else None
            require(calculated==h.get(field),'Human subtotal mismatch')
        if h.get('functional_60') is not None and h.get('product_40') is not None:scores.append(h['functional_60']+h['product_40'])
    for arm in 'ABCD':
        keys=[k for k,e in evals.items() if e['architecture']==arm]; require(len(keys)==10,'Arm size mismatch')
        hh=[rows[k]['human'] for k in keys]; playable=[h for h in hh if h['playable']=='y']; count=collections.Counter(evals[k]['status'] for k in keys); ms=sum(evals[k]['agentDurationMs'] for k in keys)
        arms[arm]={'attempts':len(keys),'delivered':sum(evals[k]['indexPresent'] for k in keys),'verdicts':dict(count),'playability':dict(collections.Counter(h['playable'] for h in hh)),'agent_ms':ms,'agent_minutes':ms/60000,'minutes_per_pass':ms/60000/count['PASS'],'minutes_per_playable':ms/60000/len(playable),'mean_playable_quality':statistics.mean(h['functional_60']+h['product_40'] for h in playable),'output_tokens':tokens[arm],'tool_calls':calls[arm],'explicit_tool_errors':errors[arm]}
    agreement=paired['PASS','y']+paired['FAIL','n']; disagreement=paired['PASS','n']+paired['FAIL','y']; total=sum(paired.values())
    result={'scope':'Direct recalculation of primary metrics from frozen evidence, not independent human re-rating or new generation.', 'archive_sha256':ARCHIVE_SHA,'locked_review_sha256':REVIEW_SHA,'revision':REV,'attempts':len(evals),'delivered':delivery,'sessions':sessions,'arms':arms,'total_agent_ms':sum(a['agent_ms'] for a in arms.values()),'output_tokens':sum(tokens.values()),'tool_calls':sum(calls.values()),'explicit_tool_errors':sum(errors.values()),'playable':sum(a['playability'].get('y',0) for a in arms.values()),'strict_pass':sum(a['verdicts']['PASS'] for a in arms.values()),'max_complete_quality':max(scores),'complete_quality_scores':len(scores),'checklist':{'paired':total,'definitive':agreement+disagreement,'agree':agreement,'disagree':disagreement,'other':total-agreement-disagreement,'both_positive':paired['PASS','y'],'both_negative':paired['FAIL','n'],'auto_negative_human_positive':paired['FAIL','y'],'auto_positive_human_negative':paired['PASS','n'],'agreement_fraction':agreement/(agreement+disagreement)},'D_over_A_minutes_per_playable':arms['D']['minutes_per_playable']/arms['A']['minutes_per_playable']}
    require((result['total_agent_ms'],result['output_tokens'],result['playable'],result['strict_pass'],result['tool_calls'],result['max_complete_quality'],agreement,total)==(53493972,2046971,25,11,1976,55,410,532),'Published primary result mismatch')
    return result
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('archive');p.add_argument('review');p.add_argument('--output',required=True);a=p.parse_args();out=audit(a.archive,a.review);Path(a.output).write_text(json.dumps(out,indent=2,sort_keys=True)+'\n');print('Primary publication metrics reproduced.')
