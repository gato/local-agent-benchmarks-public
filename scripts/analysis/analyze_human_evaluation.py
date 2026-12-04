#!/usr/bin/env python3
"""Read-only aggregation of locked v023 human observations and archived evaluations."""
import argparse
import collections
import csv
import hashlib
import json
import statistics
import zipfile
from pathlib import Path


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


WEIGHTS = dict(movement=15, combat=15, completeness=15, stability=10, camera=5,
               world=10, graphics=10, enemies=10, polish=10)
CHECKS = ('browser_loads', 'runtime_clean', 'interactive_game_starts', 'visible_3d_scene',
          'move_forward', 'move_backward', 'strafe_left', 'strafe_right', 'turn_left',
          'turn_right', 'weapon_fires', 'enemy_takes_damage', 'enemy_can_be_defeated', 'hud_unobstructed')


def subtotal(q, keys):
    return None if any(q[k] is None for k in keys) else sum(q[k]*WEIGHTS[k]/4 for k in keys)


def score(r):
    h = r['human']
    return None if None in (h['functional_60'], h['product_40']) else h['functional_60']+h['product_40']


def dist(values):
    v = [x for x in values if x is not None]
    return dict(n=len(v), mean=statistics.mean(v) if v else None,
                median=statistics.median(v) if v else None, min=min(v) if v else None, max=max(v) if v else None)


def aggregate(rows):
    minutes = sum(r['agent_duration_ms'] for r in rows)/60000
    playable = [r for r in rows if r['human']['playable']=='y']
    passed = sum(r['automatic_result']=='PASS' for r in rows)
    require(all(score(r) is not None for r in playable), 'Missing playable score')
    return dict(attempts=len(rows), delivered=sum(r['human']['available'] for r in rows),
                playability=dict(collections.Counter(r['human']['playable'] for r in rows)),
                verdicts=dict(collections.Counter(r['automatic_result'] for r in rows)),
                agent_minutes=minutes, minutes_per_playable=minutes/len(playable) if playable else None,
                minutes_per_pass=minutes/passed if passed else None,
                playable_per_hour=len(playable)*60/minutes,
                playable_quality_points_per_hour=sum(score(r) for r in playable)*60/minutes,
                functional=dist(r['human']['functional_60'] for r in rows),
                product=dist(r['human']['product_40'] for r in rows), composite=dist(score(r) for r in rows),
                playable_composite=dist(score(r) for r in playable),
                observations={k:dict(collections.Counter(r['human']['observations'].get(k,'missing') for r in rows))
                              for k in ('textures','map','enemy_count','enemy_shape','enemy_speed','input_lag')})


def analyze(archive, review, csv_path):
    raw=Path(review).read_bytes(); h=json.loads(raw); rows=h['rows']; orig={r['slot']:r for r in rows if not r['repeat']}
    require(len(rows)==44 and len(orig)==40 and len({r['blind_id'] for r in rows})==44 and h['locked_at'], 'Review inventory')
    require(sum(not r['repeat'] for r in rows)==40, 'Duplicate original')
    csv_raw=Path(csv_path).read_bytes(); csv_rows=list(csv.DictReader(csv_raw.decode().splitlines(keepends=True)))
    require(len(csv_rows)==44, 'CSV inventory')
    by_id={r['blind_id']:r for r in csv_rows}
    for r in rows:
        b=r['human']; c=by_id[r['blind_id']]; q=b['quality']; keys=list(WEIGHTS)
        require(set(q)==set(keys) and all(v is None or type(v) is int and 0<=v<=4 for v in q.values()), 'Ratings')
        require(subtotal(q,keys[:5])==b['functional_60'] and subtotal(q,keys[5:])==b['product_40'], 'Score mismatch')
        require(set(b['checks'])==set(CHECKS) and set(b['checks'].values())<={'y','n','u'}, 'Checklist')
        expected={k:r[k] for k in ('blind_id','slot','architecture','repeat','automatic_result','agent_duration_ms')}
        expected.update({k:b[k] for k in ('playable','functional_60','product_40','play_seconds','notes')})
        expected['automatic_pass_count']=(r['automatic_counts'] or {}).get('pass')
        expected.update({'human_'+k:v for k,v in b['checks'].items()})
        expected.update({'auto_'+k:r['automatic_checks'].get(k) for k in CHECKS})
        expected.update({'quality_'+k:v for k,v in q.items()}); expected.update({k:b['observations'].get(k) for k in ('textures','map','enemy_count','enemy_shape','enemy_speed','input_lag')})
        for k,v in expected.items():
            require(c[k]==('' if v is None else str(v)), f'CSV mismatch {r["slot"]} {k}: {c[k]!r} vs {v!r}')
    controls=[]; seen=set(); verdicts={}; disagreements=[]; paired=collections.defaultdict(collections.Counter)
    with zipfile.ZipFile(archive) as z:
        m=json.loads(z.read('marathon-v023/manifest.json'))
        require(m['repo']['sha']==h['frozen_sha']=='4aa67587215c5d31f8136211a09a1a2d1030e3e3','Revision')
        for p,d in m['repo']['hashes'].items(): require(sha(z.read('repository/'+p))==d,p)
        for n in sorted(z.namelist()):
            if not n.endswith('/final-evaluation/evaluation.json'): continue
            slot=n.split('/')[2]; require(slot not in seen,slot); seen.add(slot); r=orig[slot]; e=json.loads(z.read(n))
            require(e['status']==r['automatic_result'] and e['agentDurationMs']==r['agent_duration_ms'] and e['architecture']==r['architecture'],slot)
            if e['status']=='NO_SUBMISSION':
                require(not r['human']['available'] and not r['copied_inventory'] and score(r) is None,slot); continue
            base=n.removesuffix('final-evaluation/evaluation.json'); v=json.loads(z.read(base+'final-evaluation/verdict.json')); data=z.read(base+'submission/index.html')
            require(r['human']['available'] and sha(b'index.html'+data)==v['submission_sha256']==r['verifier_submission_sha256'] and r['copied_inventory']=={'index.html':{'sha256':sha(data),'bytes':len(data)}},slot)
            require(e['counts']==r['automatic_counts'] and v['result']==r['automatic_result'],slot)
            require(len(v['requirements'])==14 and {c['id'] for c in v['requirements']}==set(CHECKS),slot)
            verdicts[slot]=v
            for c in v['requirements']:
                k=c['id']; a=c['status']; b=r['human']['checks'][k]; require(a==r['automatic_checks'][k],slot+' '+k); paired[k][a+'/'+b]+=1
                if a in ('PASS','FAIL') and b in ('y','n') and (a=='PASS')!=(b=='y'):
                    disagreements.append(dict(slot=slot,check=k,automatic=a,human=b,metrics=c['metrics']))
                if k in CHECKS[4:10] and a=='FAIL':
                    q=c['metrics'];
                    if all(x in q for x in ('forward','right','deltaAngle','visualChangedRatio')):
                        f,s,t=q['forward'],q['right'],q['deltaAngle']; direction={'move_forward':f>.12 and abs(s)<.12,'move_backward':f<-.12 and abs(s)<.12,'strafe_left':s<-.12 and abs(f)<.12,'strafe_right':s>.12 and abs(f)<.12,'turn_left':t<-.12 and abs(f)<.12 and abs(s)<.12,'turn_right':t>.12 and abs(f)<.12 and abs(s)<.12}[k]
                        controls.append(dict(slot=slot,check=k,direction_pass=direction,visual_ratio=q['visualChangedRatio'],human=b))
        require(seen==set(orig),'Missing evaluations')
    repeats=[]
    for r in rows:
        if not r['repeat']: continue
        o=orig[r['slot']]; require(all(r[k]==o[k] for k in ('copied_inventory','automatic_checks','automatic_result','automatic_counts','verifier_submission_sha256','agent_duration_ms','architecture')), 'Repeat mismatch')
        a,b=o['human'],r['human']; repeats.append(dict(slot=r['slot'],playability_agrees=a['playable']==b['playable'],checks_agree=sum(a['checks'][k]==b['checks'][k] for k in CHECKS),quality_agrees=sum(a['quality'][k]==b['quality'][k] for k in WEIGHTS),original_score=score(o),repeat_score=score(r),absolute_difference=abs(score(o)-score(r)),review_order_gap=abs(rows.index(o)-rows.index(r))))
    originals=list(orig.values()); total=collections.Counter(); per_check={}
    for k,c in paired.items():
        total.update(c); per_check[k]=dict(counts=dict(c),agreement=c['PASS/y']+c['FAIL/n'],disagreement=c['PASS/n']+c['FAIL/y'],other=sum(c.values())-sum(c[x] for x in ('PASS/y','FAIL/n','PASS/n','FAIL/y')))
    visual_only=[]; movement_only=[]
    for slot,v in verdicts.items():
        failed=[c['id'] for c in v['requirements'] if c['status']!='PASS']
        if failed and set(failed)<=set(CHECKS[4:10]):
            movement_only.append(slot)
            if all(any(c['slot']==slot and c['check']==k and c['direction_pass'] and c['visual_ratio'] is not None and c['visual_ratio']<.035 for c in controls) for k in failed): visual_only.append(slot)
    return dict(provenance=dict(archive_sha256=sha(Path(archive).read_bytes()),review_sha256=sha(raw),csv_sha256=sha(csv_raw),frozen_sha=h['frozen_sha'],locked_at=h['locked_at'],source_hashes=len(m['repo']['hashes'])),overall=aggregate(originals),architectures={a:aggregate([r for r in originals if r['architecture']==a]) for a in 'ABCD'},verdict_playability={v:dict(collections.Counter(r['human']['playable'] for r in originals if r['automatic_result']==v)) for v in sorted({r['automatic_result'] for r in originals})},check_totals=dict(total),per_check=per_check,disagreements=disagreements,repeats=repeats,visual_only_slots=visual_only,movement_only_slots=movement_only,all_human_yes=[r['slot'] for r in originals if all(x=='y' for x in r['human']['checks'].values())],slots=[dict(slot=r['slot'],architecture=r['architecture'],automatic=r['automatic_result'],playable=r['human']['playable'],functional=r['human']['functional_60'],product=r['human']['product_40'],composite=score(r),agent_duration_ms=r['agent_duration_ms'],checks=r['human']['checks'],quality=r['human']['quality'],observations=r['human']['observations']) for r in sorted(originals,key=lambda r:r['slot'])])


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('archive'); p.add_argument('review'); p.add_argument('--csv',required=True); p.add_argument('--output',required=True); a=p.parse_args()
    Path(a.output).write_text(json.dumps(analyze(a.archive,a.review,a.csv),indent=2,sort_keys=True)+'\n')
