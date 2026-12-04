#!/usr/bin/env python3
"""Read-only replay of archived metrics; no application execution or verdict changes."""
import argparse, collections, hashlib, json, zipfile, subprocess, tempfile
from pathlib import Path

def sha(b): return hashlib.sha256(b).hexdigest()
def require(ok, msg):
    if not ok: raise ValueError(msg)

VERIFIER = 'repository/verifier-v02/verifier/browser-game/verify-v02.mjs'
CONTROL_IDS = ('move_forward','move_backward','strafe_left','strafe_right','turn_left','turn_right')
CHECK_IDS = ('browser_loads','runtime_clean','interactive_game_starts','visible_3d_scene',*CONTROL_IDS,'weapon_fires','enemy_takes_damage','enemy_can_be_defeated','hud_unobstructed')

def check_predicates(source):
    # Only import the fingerprint-validated frozen verifier. No submitted JS is run.
    with tempfile.TemporaryDirectory() as tmp:
        f=Path(tmp)/'verify.mjs'; f.write_bytes(source)
        code="""import {validateSnapshot,overlayCheck,directionCheck,imageFeatures,imageMotion} from './verify.mjs';
const invalid={state:'playing',player:{x:1,y:1,angle:0},combat:{ammo:-1,shotsFired:-2,hits:99,enemiesAlive:-3}};
console.log(JSON.stringify({negativeCountersAccepted:validateSnapshot(invalid)===null,emptyOverlay:overlayCheck({ui:{overlays:[]}}),translationWithRotation:directionCheck('move_forward',{player:{x:0,y:0,angle:0}},{player:{x:.5,y:0,angle:1}}),syntheticStripes:imageFeatures(Array.from({length:48*32*3},(_,i)=>[64,96,128,160,192,224][Math.floor(i/3)%6]),48,32),unrelatedBrightnessChange:imageMotion(Array(48*32*3).fill(64),Array(48*32*3).fill(96))}));"""
        return json.loads(subprocess.check_output(['node','--input-type=module','-e',code],cwd=tmp,text=True,timeout=30))

def analyze(archive, review, run_predicates=False):
    h=json.loads(Path(review).read_bytes()); rows=h['rows']; originals={r['slot']:r for r in rows if not r['repeat']}
    require(len(rows)==44 and len(originals)==40 and h['locked_at'], 'Unexpected review inventory')
    checks=collections.defaultdict(collections.Counter); cases=[]; controls=[]; games=[]; verdicts={}; source_evidence={}
    with zipfile.ZipFile(archive) as z:
        m=json.loads(z.read('marathon-v023/manifest.json')); require(m['repo']['sha']==h['frozen_sha']=='4aa67587215c5d31f8136211a09a1a2d1030e3e3','Revision mismatch')
        for p,d in m['repo']['hashes'].items(): require(sha(z.read('repository/'+p))==d,p)
        require(len(z.namelist())==len(set(z.namelist())), 'Duplicate archive members')
        source=z.read(VERIFIER)
        seen=set()
        for n in sorted(z.namelist()):
            if not n.endswith('/final-evaluation/evaluation.json'): continue
            slot=n.split('/')[2]; require(slot not in seen,slot); seen.add(slot); r=originals[slot]; e=json.loads(z.read(n)); require(e['status']==r['automatic_result'],slot)
            if e['status']=='NO_SUBMISSION': require(not r['human']['available'],slot); continue
            base=n.removesuffix('final-evaluation/evaluation.json'); v=json.loads(z.read(base+'final-evaluation/verdict.json')); raw=z.read(base+'submission/index.html'); require(v['version']=='0.2.3' and sha(b'index.html'+raw)==v['submission_sha256']==r['verifier_submission_sha256'] and sha(raw)==r['copied_inventory']['index.html']['sha256'],slot)
            verdicts[slot]=v
            lines=raw.decode('utf-8').splitlines()
            # Exact source anchors for selected manually reviewed cases; not a general static proof.
            needles={'005-B':['return Math.cos(angle) / s;', 'const yIntersect = player.y + (xIntersect - player.x) * tan(angle);','x: parseFloat(player.x.toFixed(4))','const hudW = Math.min(250, canvas.width * 0.2);','width: 250, height: 60'], '033-A':['let player, enemies, weapon, keys','for (var i = 0; i < enemies.length; i++)','function startGame()'], '009-C':['function getSnapshot()','BenchmarkInterface.init('], '015-B':['hudOverlay = { x: 0','function getOverlays()'], '025-C':['restart: function()','function startGame()'], '032-C':['ui: { overlays: game.ui.overlays }'], '034-C':['const k = e.key;','keysDown["W"]'], '011-D':['JSON.parse(JSON.stringify(benchState))','Object.assign(benchState.combat, combat)']}
            if slot in needles:
                source_evidence[slot]=[{'line':i,'text':l.strip(),'anchor':needle} for needle in needles[slot] for i,l in enumerate(lines,1) if needle in l]
                require(all(any(x['anchor']==needle for x in source_evidence[slot]) for needle in needles[slot]),slot+' source anchor missing')
            games.append({'slot':slot,'verdict':v['result'],'playable':r['human']['playable'],'contract':v['contract'],'console_errors':len(v.get('console_error_details',[]))})
            require(len(v['requirements'])==14 and {c['id'] for c in v['requirements']}==set(CHECK_IDS),slot)
            for c in v['requirements']:
                k=c['id']; a=c['status']; b=r['human']['checks'][k]; require(a==r['automatic_checks'][k],slot+' '+k); checks[k][a+'/'+b]+=1
                if a in ('PASS','FAIL') and b in ('y','n') and (a=='PASS')!=(b=='y'): cases.append({'slot':slot,'check':k,'automatic':a,'human':b,'metrics':c['metrics'],'notes':r['human']['notes']})
                if k not in CONTROL_IDS: continue
                q=c['metrics'];
                if not all(x in q for x in ('forward','right','deltaAngle','visualChangedRatio')): continue
                f,s,t=q['forward'],q['right'],q['deltaAngle']; visual=q['visualChangedRatio']; d={'move_forward':f>.12 and abs(s)<.12,'move_backward':f<-.12 and abs(s)<.12,'strafe_left':s<-.12 and abs(f)<.12,'strafe_right':s>.12 and abs(f)<.12,'turn_left':t<-.12 and abs(f)<.12 and abs(s)<.12,'turn_right':t>.12 and abs(f)<.12 and abs(s)<.12}[k]
                require(a==('PASS' if d and visual is not None and visual>=.035 else 'FAIL'),slot+' '+k+' predicate mismatch')
                controls.append({'slot':slot,'check':k,'automatic':a,'human':b,'direction_pass':d,'visual_ratio':visual,'metrics':q})
        require(seen==set(originals), 'Missing evaluations')
        for r in rows:
            if r['repeat']: require(r['copied_inventory']==originals[r['slot']]['copied_inventory'] and r['automatic_checks']==originals[r['slot']]['automatic_checks'],'Repeat mismatch')
    sweep=[]
    for threshold in (.035,.03,.025,.02,.01,.005,0):
        counts=collections.Counter(); changed=[]
        for c in controls:
            p=c['direction_pass'] and c['visual_ratio'] is not None and c['visual_ratio']>=threshold
            if c['human'] in ('y','n'): counts['comparable']+=1; counts['agree']+=p==(c['human']=='y')
            if p and c['automatic']=='FAIL': changed.append({'slot':c['slot'],'check':c['check'],'human':c['human']})
        changed_keys={(c['slot'],c['check']) for c in changed}
        new_passes=[slot for slot,v in sorted(verdicts.items()) if v['result']!='PASS' and v['contract']['status']=='PASS' and all(c['status']=='PASS' or (slot,c['id']) in changed_keys for c in v['requirements'])]
        sweep.append({'threshold':threshold,**counts,'changed':changed,'additional_overall_pass_slots':new_passes,'hypothetical_overall_pass':sum(v['result']=='PASS' for v in verdicts.values())+len(new_passes)})
    return {'synthetic_predicate_tests':check_predicates(source) if run_predicates else None,'source_evidence':source_evidence,'archive_sha256':sha(Path(archive).read_bytes()),'review_sha256':sha(Path(review).read_bytes()),'frozen_sha':h['frozen_sha'],'checks':checks,'disagreements':cases,'controls':controls,'threshold_sensitivity':sweep,'games':games}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('archive'); p.add_argument('review'); p.add_argument('--output',required=True); p.add_argument('--check-predicates',action='store_true'); a=p.parse_args(); Path(a.output).write_text(json.dumps(analyze(a.archive,a.review,a.check_predicates),indent=2,sort_keys=True)+'\n')
