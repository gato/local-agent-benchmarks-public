#!/usr/bin/env python3
"""Local blind review harness. Python 3.9+; review requires Node + Playwright."""
import argparse, csv, hashlib, json, os, re, secrets, shutil, subprocess, tempfile, time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

VERSION = '1.0'
CHECKS = [
 ('browser_loads','Page loads and displays a game or start screen'),
 ('runtime_clean','No visible crash, freeze or obvious runtime failure (not a console audit)'),
 ('interactive_game_starts','Start or Enter enters gameplay'),
 ('visible_3d_scene','Recognizable 3D first-person scene'),
 ('move_forward','W moves forward in the scene'),('move_backward','S moves backward'),
 ('strafe_left','A moves left without unintended forward/backward motion or turning'),
 ('strafe_right','D moves right without unintended forward/backward motion or turning'),
 ('turn_left','Left arrow rotates view left'),('turn_right','Right arrow rotates view right'),
 ('weapon_fires','Space fires and ammo decreases (if observable)'),
 ('enemy_takes_damage','Aimed shots visibly damage an enemy'),
 ('enemy_can_be_defeated','A starting enemy can be defeated within six aimed shots (if observable)'),
 ('hud_unobstructed','HUD/minimap do not excessively obstruct gameplay')]
QUALITY = [
 ('movement','Movement responsiveness, precision and control feel','unusable; awkward; adequate; smooth; excellent'),
 ('combat','Combat feedback, aiming and enemy behavior','absent/broken; very poor; adequate; convincing; excellent'),
 ('completeness','Playable loop, start, objective, outcome and restart','none; fragment; basic loop; coherent loop; polished complete loop'),
 ('stability','Observed stability and usability','unusable; frequent interruptions; usable with issues; stable; seamless'),
 ('camera','Camera/render clarity','unreadable; poor; adequate; clear; excellent'),
 ('world','Map design and exploration','none; trivial room; basic layout; varied; engaging coherent level'),
 ('graphics','Graphics, atmosphere and textures','none; crude; adequate; distinctive; polished'),
 ('enemies','Enemy visual design','absent; primitive; recognizable; distinctive; polished'),
 ('polish','Overall presentation, feedback and feel','none; rough; adequate; cohesive; polished')]
WEIGHTS = dict(zip([x[0] for x in QUALITY], [15,15,15,10,5,10,10,10,10]))
BROWSER = r'''
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.argv[1];
const origin='http://blind-review.invalid';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp','.gif':'image/gif','.wav':'audio/wav','.mp3':'audio/mpeg','.ogg':'audio/ogg','.woff':'font/woff','.woff2':'font/woff2','.wasm':'application/wasm'};
let browser;
try {
 browser=await chromium.launch({headless:false,chromiumSandbox:true,args:['--disable-background-networking','--disable-extensions']});
 const ctx=await browser.newContext({viewport:{width:1280,height:720},acceptDownloads:false,serviceWorkers:'block'});
 await ctx.route('**/*', async r=>{
  try {
   const u=new URL(r.request().url());
   if(u.origin!==origin || !['GET','HEAD'].includes(r.request().method())) return await r.abort();
   const rel=decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
   const file=path.resolve(root,rel);
   if(!file.startsWith(root+path.sep)) return await r.abort();
   const real=await fs.realpath(file);
   if(!real.startsWith(root+path.sep)) return await r.abort();
   const data=await fs.readFile(real);
   await r.fulfill({status:200,contentType:types[path.extname(real).toLowerCase()]||'application/octet-stream',body:data});
  } catch {try {await r.fulfill({status:404,body:'Not found'});} catch {}}
 });
 if(ctx.routeWebSocket) await ctx.routeWebSocket('**/*', ws=>ws.close());
 else throw new Error('Playwright with routeWebSocket required (>=1.48)');
 const page=await ctx.newPage();
 ctx.on('page',p=>{if(p!==page) p.close().catch(()=>{});});
 try {await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded',timeout:15000});} catch {}
 console.log('READY');
 await new Promise(resolve=>{process.stdin.resume();process.stdin.once('data',resolve);browser.on('disconnected',resolve);});
} finally {if(browser) await browser.close().catch(()=>{});}
'''

def require(ok,msg):
 if not ok: raise ValueError(msg)
def read(p): return json.loads(p.read_text())
def now(): return datetime.now(timezone.utc).isoformat()
def save(p,obj):
 p.parent.mkdir(parents=True,exist_ok=True)
 fd,tmp=tempfile.mkstemp(dir=p.parent,prefix='.tmp-')
 try:
  with os.fdopen(fd,'w') as f: json.dump(obj,f,indent=2); f.write('\n'); f.flush(); os.fsync(f.fileno())
  os.replace(tmp,p)
 finally:
  if os.path.exists(tmp): os.unlink(tmp)
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def tree(p):
 if not p.exists(): return {}
 require(not p.is_symlink() and p.is_dir(),'Invalid submission directory')
 out={}
 for f in sorted(p.rglob('*')):
  require(not f.is_symlink() and (f.is_dir() or f.is_file()),'Symlink or special file in submission')
  if f.is_file(): out[f.relative_to(p).as_posix()]={'sha256':sha(f),'bytes':f.stat().st_size}
 return out

def prepare(a):
 root=a.root.resolve(); review=a.review.resolve(); key=a.key.resolve()
 require(not review.exists() and not key.exists(),'Review directory/key already exists; refusing overwrite')
 require(not (review==root or root in review.parents or review in root.parents or key==root or root in key.parents or review in key.parents or key==review),'Keep review and key separate and outside evidence tree')
 manifest=read(root/'manifest.json'); summary=read(root/'summary.json')
 frozen=manifest['repo']['sha']; require(frozen==summary['frozenSha'],'Manifest/summary mismatch')
 require(frozen=='4aa67587215c5d31f8136211a09a1a2d1030e3e3','Not the frozen v023 experiment')
 rows=summary['rows']; require(len(rows)==40 and len({r['slot'] for r in rows})==40 and Counter(r['arch'] for r in rows)==dict.fromkeys('ABCD',10),'Expected 40 unique trials, ten per architecture')
 sources=[]
 for r in rows:
  slot=f"{r['slot']:03d}-{r['arch']}"; matches=list((root/'slots'/slot/'runs').glob('*/final-evaluation/evaluation.json'))
  require(len(matches)==1,f'{slot}: expected exactly one final evaluation')
  ep=matches[0]; e=read(ep); vp=ep.with_name('verdict.json'); v=read(vp) if vp.exists() else None
  require(e['gitRevision']==frozen and e['architecture']==r['arch'] and e['status']==r['evaluationStatus'] and e['submissionUnchanged'] and e['submissionBefore']==e['submissionAfter'],f'{slot}: inconsistent evaluation')
  require((v is None and e['status']=='NO_SUBMISSION') or (v is not None and v['result']==e['status'] and v['counts']==e['counts'] and v['submission_sha256']==e['verdict']['submissionSha256'] and v['version']==manifest['verifierVersion'] and set(x['id'] for x in v['requirements'])==set(x[0] for x in CHECKS)),f'{slot}: inconsistent verdict')
  src=ep.parent.parent/'submission'; inventory=tree(src); present='index.html' in inventory
  require(present==e['indexPresent'],f'{slot}: index presence mismatch')
  require(len(inventory)==e['submissionAfter']['files'] and sum(x['bytes'] for x in inventory.values())==e['submissionAfter']['bytes'],f'{slot}: file count/size changed')
  if v:
   require(set(inventory)=={'index.html'},f'{slot}: expected single-file v023 submission')
   require(hashlib.sha256(b'index.html'+(src/'index.html').read_bytes()).hexdigest()==v['submission_sha256'],f'{slot}: submission differs from verifier fingerprint')
  sources.append({'slot':slot,'src':src,'inventory':inventory,'present':present,'evaluation':e,'verdict':v})
 rng=secrets.SystemRandom(); order=[(s,False) for s in sources]
 if a.repeats:
  order += [(s,True) for s in rng.sample([s for s in sources if s['present']],a.repeats)]
 rng.shuffle(order); review.mkdir(parents=True,mode=0o700); entries=[]; mapping={}
 for s,repeat in order:
  ident='G-'+secrets.token_hex(5).upper(); dest=review/'games'/ident
  if s['present']:
   dest.mkdir(parents=True)
   for rel in s['inventory']:
    target=dest/rel; target.parent.mkdir(parents=True,exist_ok=True); shutil.copyfile(s['src']/rel,target)
   require(tree(dest)==s['inventory'],'Copy verification failed')
  entries.append({'id':ident,'available':s['present']}); mapping[ident]={k:v for k,v in s.items() if k!='src'}; mapping[ident]['repeat']=repeat
 session=secrets.token_hex(16)
 save(key,{'version':VERSION,'session':session,'frozen_sha':frozen,'manifest_sha256':sha(root/'manifest.json'),'summary_sha256':sha(root/'summary.json'),'mapping':mapping})
 save(review/'queue.json',{'version':VERSION,'session':session,'entries':entries,'rubric':{'checks':CHECKS,'quality':QUALITY,'weights':WEIGHTS},'created':now()})
 print(f'Prepared {len(entries)} anonymous entries. Keep the key closed until all ratings are locked.')
 print('Review directory:',review)

def ask(prompt,choices):
 while True:
  s=input(prompt+' ['+'/'.join(choices)+']: ').strip().lower()
  if s in choices: return s
  print('Choose one of the listed values.')
def score(rec,keys):
 vals=rec['quality']; return sum(vals[k]*WEIGHTS[k]/4 for k in keys) if all(vals.get(k) is not None for k in keys) else None

def review(a):
 root=a.review.resolve(); q=read(root/'queue.json'); require(not (root/'LOCKED.json').exists(),'Review is locked')
 require(q['version']==VERSION,'Rubric version mismatch')
 print('Review protocol: same 1280x720 viewport, keyboard/mouse, up to 5 minutes per game. No source, devtools, verdicts or repairs. Escape releases pointer lock.')
 print('Use y/n/u (unknown or not observable). For quality: 0 absent/unusable, 1 poor, 2 adequate, 3 good, 4 excellent, x not assessable. Do not guess.')
 print('Games are untrusted. Use a disposable OS account/VM without secrets; browser routing is not an OS sandbox.')
 require(a.isolated,'Pass --isolated only after setting up an isolated review environment')
 for i,item in enumerate(q['entries'],1):
  ident=item['id']; target=root/'ratings'/f'{ident}.json'
  if target.exists(): continue
  print(f'\nReview {i}/{len(q["entries"])} — {ident} (Ctrl-C pauses; unfinished rating is not saved)')
  start=time.monotonic(); record={'id':ident,'version':VERSION,'started_at':now(),'available':item['available']}
  if not item['available']:
   print('No game available. Recording as missing, not a zero-quality game.')
   record.update(playable='u',checks={k:'u' for k,_ in CHECKS},quality={k:None for k,*_ in QUALITY},observations={},notes='No entrypoint available',play_seconds=0)
  else:
   game=(root/'games'/ident).resolve(); require((game/'index.html').is_file(),'Missing anonymous entrypoint')
   p=subprocess.Popen(['node','--input-type=module','-e',BROWSER,str(game)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True,cwd=a.repo.resolve())
   try:
    require(p.stdout.readline().strip()=='READY','Browser startup failed. Check Node/Playwright installation and Chromium sandbox; no rating saved.')
    play_start=time.monotonic(); input('Play now: Start/Enter; W/S/A/D; arrows; Space; explore and try restart. Return here after ~5 minutes and press Enter to score. ')
    record['play_seconds']=round(time.monotonic()-play_start,1)
    record['playable']=ask('Overall: practically playable (not necessarily contract-compliant)?',['y','n','u'])
    record['checks']={k:ask(label,['y','n','u']) for k,label in CHECKS}
    record['quality']={}
    for k,label,anchors in QUALITY:
     print(f'{label}\n  0–4: {anchors}')
     v=ask('Rating',['0','1','2','3','4','x']); record['quality'][k]=None if v=='x' else int(v)
    record['observations']={k:ask(label,opts) for k,label,opts in [
     ('textures','Wall textures?',['yes','no','mixed','unknown']),('map','Map complexity?',['room','corridor','multiroom','complex','unknown']),('enemy_count','Distinct enemies observed?',['0','1','2-5','6+','unknown']),('enemy_shape','Enemy appearance?',['none','primitive','sprite','other','unknown']),('enemy_speed','Enemy speed?',['slow','reasonable','fast','unknown']),('input_lag','Noticeable input lag?',['none','some','severe','unknown'])]}
    record['notes']=input('Free notes (defects, positive aspects, uncertainty): ').strip()
   finally:
    if p.poll() is None:
     try: p.stdin.write('\n'); p.stdin.flush(); p.wait(timeout=10)
     except (OSError,subprocess.TimeoutExpired): p.kill(); p.wait()
    p.stdout.close(); p.stdin.close()
  record['functional_60']=score(record,[x[0] for x in QUALITY[:5]])
  record['product_40']=score(record,[x[0] for x in QUALITY[5:]])
  record['finished_at']=now(); record['review_seconds']=round(time.monotonic()-start,1)
  save(target,record); print('Saved',ident)
 print('All entries rated. Run lock before revealing the mapping.')

def lock(a):
 root=a.review.resolve(); q=read(root/'queue.json'); require(not (root/'LOCKED.json').exists(),'Already locked')
 expected={x['id'] for x in q['entries']}; paths=list((root/'ratings').glob('*.json')); require({p.stem for p in paths}==expected,'Finish every review before locking')
 for p in paths:
  r=read(p); require(r['id']==p.stem and r['version']==VERSION and set(r['checks'])==set(k for k,_ in CHECKS) and set(r['quality'])==set(k for k,*_ in QUALITY),'Invalid rating')
 save(root/'LOCKED.json',{'session':q['session'],'queue_sha256':sha(root/'queue.json'),'ratings':{p.stem:sha(p) for p in paths},'locked_at':now()}); print('Ratings locked. Now unblind.')

def unblind(a):
 root=a.review.resolve(); q=read(root/'queue.json'); lock=read(root/'LOCKED.json'); key=read(a.key.resolve()); out=a.output.resolve()
 require(not out.exists(),'Output already exists'); require(q['session']==lock['session']==key['session'] and sha(root/'queue.json')==lock['queue_sha256'],'Session/queue mismatch')
 require(set(key['mapping'])==set(lock['ratings'])=={x['id'] for x in q['entries']},'Mapping/rating mismatch')
 result=[]
 for entry in q['entries']:
  ident=entry['id']; p=root/'ratings'/f'{ident}.json'; require(sha(p)==lock['ratings'][ident],'Rating changed after lock'); r=read(p); m=key['mapping'][ident]; e=m['evaluation']; v=m['verdict'];
  if m['present']: require(tree(root/'games'/ident)==m['inventory'],'Anonymous game changed since preparation')
  auto={x['id']:x['status'] for x in v['requirements']} if v else {}
  result.append({'blind_id':ident,'slot':m['slot'],'architecture':e['architecture'],'repeat':m['repeat'],'automatic_result':e['status'],'automatic_counts':e['counts'],'automatic_checks':auto,'agent_duration_ms':e['agentDurationMs'],'verifier_submission_sha256':v['submission_sha256'] if v else None,'copied_inventory':m['inventory'],'human':r})
 out.mkdir(parents=True); save(out/'joined-review.json',{'version':VERSION,'frozen_sha':key['frozen_sha'],'locked_at':lock['locked_at'],'rows':result})
 fields=['blind_id','slot','architecture','repeat','automatic_result','automatic_pass_count','agent_duration_ms','playable','functional_60','product_40','play_seconds','notes']+[f'human_{k}' for k,_ in CHECKS]+[f'auto_{k}' for k,_ in CHECKS]+[f'quality_{k}' for k,*_ in QUALITY]+['textures','map','enemy_count','enemy_shape','enemy_speed','input_lag']
 with (out/'joined-review.csv').open('w',newline='') as f:
  w=csv.DictWriter(f,fieldnames=fields); w.writeheader()
  for x in result:
   r=x['human']; row={k:x[k] for k in fields if k in x}; row.update({k:r.get(k) for k in ['playable','functional_60','product_40','play_seconds','notes']}); row['automatic_pass_count']=(x['automatic_counts'] or {}).get('pass'); row.update({f'human_{k}':v for k,v in r['checks'].items()}); row.update({f'auto_{k}':v for k,v in x['automatic_checks'].items()}); row.update({f'quality_{k}':v for k,v in r['quality'].items()}); row.update(r['observations']); w.writerow(row)
 print('Joined',len(result),'ratings. Primary analysis excludes repeat=true; missing/unknown are not zeros.')

def main():
 p=argparse.ArgumentParser(description=__doc__); sub=p.add_subparsers(dest='cmd',required=True)
 s=sub.add_parser('prepare'); s.add_argument('--root',type=Path,required=True); s.add_argument('--review',type=Path,required=True); s.add_argument('--key',type=Path,required=True); s.add_argument('--repeats',type=int,choices=range(5),default=0); s.set_defaults(fn=prepare)
 s=sub.add_parser('review'); s.add_argument('--review',type=Path,required=True); s.add_argument('--repo',type=Path,default=Path.cwd()); s.add_argument('--isolated',action='store_true'); s.set_defaults(fn=review)
 s=sub.add_parser('lock'); s.add_argument('--review',type=Path,required=True); s.set_defaults(fn=lock)
 s=sub.add_parser('unblind'); s.add_argument('--review',type=Path,required=True); s.add_argument('--key',type=Path,required=True); s.add_argument('--output',type=Path,required=True); s.set_defaults(fn=unblind)
 a=p.parse_args(); a.fn(a)
if __name__=='__main__':
 try: main()
 except (KeyboardInterrupt,EOFError): print('\nPaused. Completed ratings remain saved.'); raise SystemExit(130)
 except (ValueError,OSError) as e: print('ERROR:',e); raise SystemExit(1)
