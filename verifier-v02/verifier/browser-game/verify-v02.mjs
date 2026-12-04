#!/usr/bin/env node
/** Browser game semantic verifier v0.2.0. Read-only application bridge, with visual corroboration.
 * Run inside an OS-level sandbox: Playwright's browser context is NOT a security boundary.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, realpath, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';

export const VERSION = '0.2.3';
export const IDS = Object.freeze([
  'browser_loads', 'runtime_clean', 'interactive_game_starts', 'visible_3d_scene',
  'move_forward', 'move_backward', 'strafe_left', 'strafe_right',
  'turn_left', 'turn_right', 'weapon_fires', 'enemy_takes_damage',
  'enemy_can_be_defeated', 'hud_unobstructed',
]);
export const THRESHOLDS = Object.freeze({
  minTranslation: 0.12, minTurnRad: 0.12, maxCrossAxis: 0.12,
  maxMinimapViewportFraction: 0.20, maxHudViewportFraction: 0.20,
  maxCombinedOverlayFraction: 0.32, minSceneNonDark: 0.12,
  minScenePaletteBins: 5, minSceneEdgeRatio: 0.018,
  minSceneMotion: 0.035,
});
const VIEWPORT = { width: 960, height: 600 };
const WAIT_MS = 260;
const DEFAULT_MAX_SHOTS = 6;

export function normAngle(rad) { return Math.atan2(Math.sin(rad), Math.cos(rad)); }
export function projection(dx, dy, angle) {
  return { forward: dx * Math.cos(angle) + dy * Math.sin(angle),
    right: -dx * Math.sin(angle) + dy * Math.cos(angle) };
}
export function directionCheck(kind, before, after) {
  const dx = after.player.x - before.player.x;
  const dy = after.player.y - before.player.y;
  const p = projection(dx, dy, before.player.angle);
  const deltaAngle = normAngle(after.player.angle - before.player.angle);
  const min = THRESHOLDS.minTranslation;
  if (kind === 'move_forward') return { pass: p.forward > min && Math.abs(p.right) < THRESHOLDS.maxCrossAxis, metrics: { ...p, deltaAngle } };
  if (kind === 'move_backward') return { pass: p.forward < -min && Math.abs(p.right) < THRESHOLDS.maxCrossAxis, metrics: { ...p, deltaAngle } };
  if (kind === 'strafe_left') return { pass: p.right < -min && Math.abs(p.forward) < THRESHOLDS.maxCrossAxis, metrics: { ...p, deltaAngle } };
  if (kind === 'strafe_right') return { pass: p.right > min && Math.abs(p.forward) < THRESHOLDS.maxCrossAxis, metrics: { ...p, deltaAngle } };
  if (kind === 'turn_left') return { pass: deltaAngle < -THRESHOLDS.minTurnRad && Math.abs(p.forward) < THRESHOLDS.maxCrossAxis && Math.abs(p.right) < THRESHOLDS.maxCrossAxis, metrics: { ...p, deltaAngle } };
  if (kind === 'turn_right') return { pass: deltaAngle > THRESHOLDS.minTurnRad && Math.abs(p.forward) < THRESHOLDS.maxCrossAxis && Math.abs(p.right) < THRESHOLDS.maxCrossAxis, metrics: { ...p, deltaAngle } };
  throw new Error(`Unknown control ${kind}`);
}
export function overlayCheck(snapshot) {
  const ui = snapshot.ui;
  const { width, height } = VIEWPORT;
  const area = width * height;
  if (!ui || !Array.isArray(ui.overlays)) return { known: false, pass: false, reason: 'ui.overlays unavailable' };
  let minimapArea = 0, hudArea = 0, allArea = 0;
  for (const o of ui.overlays) {
    if (!['minimap', 'hud'].includes(o.type) || ![o.x, o.y, o.width, o.height].every(Number.isFinite)) {
      return { known: false, pass: false, reason: 'Invalid overlay rectangle or type' };
    }
    if (o.width < 0 || o.height < 0 || o.x < 0 || o.y < 0 || o.x + o.width > width + 1 || o.y + o.height > height + 1) {
      return { known: true, pass: false, reason: 'Overlay exceeds viewport bounds' };
    }
    const a = o.width * o.height;
    allArea += a; // conservative sum; overlap is double-counted on purpose
    if (o.type === 'minimap') minimapArea += a;
    if (o.type === 'hud') hudArea += a;
  }
  const fractions = { minimap: minimapArea / area, hud: hudArea / area, combined: allArea / area };
  return { known: true, pass: fractions.minimap <= THRESHOLDS.maxMinimapViewportFraction && fractions.hud <= THRESHOLDS.maxHudViewportFraction && fractions.combined <= THRESHOLDS.maxCombinedOverlayFraction, fractions };
}
export function validateSnapshot(s) {
  if (!s || typeof s !== 'object' || !['menu','playing','victory','defeat'].includes(s.state)) return 'Missing valid state';
  if (!s.player || ![s.player.x,s.player.y,s.player.angle].every(Number.isFinite)) return 'Missing finite player x/y/angle';
  if (!s.combat || ![s.combat.ammo,s.combat.shotsFired,s.combat.hits,s.combat.enemiesAlive].every(Number.isFinite)) return 'Missing combat counters';
  if (!Number.isInteger(s.combat.shotsFired) || !Number.isInteger(s.combat.hits) || !Number.isInteger(s.combat.enemiesAlive)) return 'Combat counts must be integers';
  return null;
}
export function imageFeatures(rgb, w, h) {
  let nonDark = 0, edges = 0, nEdges = 0;
  const bins = new Set();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y*w+x)*3, lum = (rgb[i]+rgb[i+1]+rgb[i+2])/3;
    if (lum > 24) nonDark++;
    bins.add(((rgb[i]>>5)<<6)|((rgb[i+1]>>5)<<3)|(rgb[i+2]>>5));
    if (x < w-1) {const j=i+3; if ((Math.abs(rgb[i]-rgb[j])+Math.abs(rgb[i+1]-rgb[j+1])+Math.abs(rgb[i+2]-rgb[j+2]))/3 > 18) edges++;nEdges++;}
  }
  return { nonDarkRatio: nonDark/(w*h), paletteBins: bins.size, edgeRatio: edges/Math.max(1,nEdges) };
}
export function imageMotion(a,b) {
  if (!a || !b || a.length !== b.length) return null;
  let changed=0;
  for (let i=0;i<a.length;i+=3) {
    if ((Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]))/3>18) changed++;
  }
  return changed/(a.length/3);
}
function check(id,status,summary,metrics={},evidence=[]) {return { id,status,summary,metrics,evidence };}
function positive(id,pass,summary,metrics={},evidence=[]) {return check(id,pass?'PASS':'FAIL',summary,metrics,evidence);}
// BLOCKED is a structured subtype of INCONCLUSIVE: never count an unexecuted probe as a failure.
function blocked(id, cause, errors=[]) {return {...check(id,'INCONCLUSIVE',`Blocked by ${cause}; behavior was not evaluated`,{runtimeErrors:errors.slice(0,5)}),blocked_by:cause};}
const CONTROL_IDS = ['move_forward','move_backward','strafe_left','strafe_right','turn_left','turn_right'];
const COMBAT_IDS = ['weapon_fires','enemy_takes_damage','enemy_can_be_defeated'];
// Preserve Chromium's source frame rather than relying on the exception message alone.
// Local file:// paths are expected because the benchmark runs without a server.
export function extractRuntimeLocation(stack) {
  if (typeof stack !== 'string') return null;
  for (const line of stack.split('\n')) {
    const match = line.match(/((?:file:\/\/[^\s)]+|https?:\/\/[^\s)]+|\/?[^\s()]+\.(?:html|js|mjs))):(\d+):(\d+)/);
    if (match) return { url: match[1], line: Number(match[2]), column: Number(match[3]) };
  }
  return null;
}
function cleanErrorText(value, maxLength=8000) {
  return String(value ?? '').slice(0,maxLength);
}
function recordRuntimeException(error, runtime, seen, detailRecords, phase) {
  const message=cleanErrorText(error?.message || error,2000);
  const stack=cleanErrorText(error?.stack || `${error?.name || 'Error'}: ${message}`);
  const location=extractRuntimeLocation(stack);
  const details={kind:'uncaught_exception',name:cleanErrorText(error?.name || 'Error',120),message,stack,
    location,phase,occurrences:1};
  const identity=`${details.name}|${details.message}|${location?.url || ''}:${location?.line || ''}:${location?.column || ''}`;
  const existing=detailRecords.find(d=>d.identity===identity);
  if(existing) existing.occurrences++;
  else detailRecords.push({...details,identity});
  // Keep the historical string array for consumers still reading runtime_errors.
  runtime.push(stack); seen.push(stack);
}
const sleep = ms => new Promise(r => setTimeout(r,ms));

async function hashTree(dir) {
  const sha=createHash('sha256'); let count=0,bytes=0;
  async function walk(folder) {
    for (const e of (await readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))) {
      const full=path.join(folder,e.name);
      if(e.isSymbolicLink()) throw new Error('Symlinks forbidden in submission');
      if(e.isDirectory()) {if(e.name==='node_modules'||e.name==='.git') throw new Error('Dependencies and Git metadata forbidden');await walk(full);}
      else if(e.isFile()) {count++;const b=await readFile(full);bytes+=b.length;if(count>500||bytes>30*1024*1024)throw new Error('Submission too large');sha.update(path.relative(dir,full));sha.update(b);}
    }
  }
  await walk(dir);return sha.digest('hex');
}
async function verifyStatic(dir) {
  const index=path.join(dir,'index.html');
  if (!(await stat(index).catch(()=>null))?.isFile()) throw new Error('index.html required at submission root');
  const html=await readFile(index,'utf8');
  if (/<script[^>]+type\s*=\s*['"]module['"]/i.test(html)) throw new Error('ES module entrypoint not supported for file:// contract');
  if (/<script[^>]+src\s*=\s*['"](?:https?:|\/\/)/i.test(html)) throw new Error('External script URL forbidden');
  return html;
}
async function newPage(browser, dir, runtime, runtimeDetails, consoleDetails, phase) {
  const context=await browser.newContext({ viewport:VIEWPORT, deviceScaleFactor:1, serviceWorkers:'block', acceptDownloads:false });
  const page=await context.newPage();
  const seen=[];
  page.on('request', req => {if (/^https?:/i.test(req.url())) runtime.push('Disallowed external request: '+req.url().slice(0,350));});
  page.on('pageerror',e=>recordRuntimeException(e,runtime,seen,runtimeDetails,phase));
  page.on('console',m=>{if(m.type()==='error') {const location=m.location();const message=cleanErrorText(m.text(),1000);consoleDetails.push({message,location:location?.url?{url:location.url,line:location.lineNumber+1,column:location.columnNumber+1}:null,phase});seen.push('console: '+message);}});
  await context.route('**/*', async route=> {
    const url=route.request().url();
    if (/^(https?:|wss?:|data:|blob:)/i.test(url)) return route.abort('blockedbyclient');
    if (url.startsWith('file:')) {
      try {const fsPath=new URL(url).pathname;const real=await realpath(decodeURIComponent(fsPath));const rel=path.relative(dir,real);if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))return route.abort('blockedbyclient');}catch{return route.abort('blockedbyclient');}
    }
    return route.continue();
  });
  await page.goto(pathToFileURL(path.join(dir,'index.html')).href,{waitUntil:'load',timeout:15000});
  await page.waitForTimeout(250);
  return {context,page,seen};
}
async function snapshot(page) {
  const data=await page.evaluate(()=> {
    const bridge=window.__DOOM_BENCH__;
    if(!bridge||typeof bridge.getSnapshot!=='function')return null;
    return bridge.getSnapshot();
  });
  const reason=validateSnapshot(data);if(reason)throw new Error(`Benchmark bridge invalid: ${reason}`);
  return data;
}
async function start(page) {
  let s=await snapshot(page);
  if(s.state==='playing')return s;
  const button=page.getByRole('button',{name:/start|play|begin/i}).first();
  if(await button.count()) await button.click({timeout:2500}).catch(()=>{});
  await page.waitForTimeout(300);s=await snapshot(page);
  if(s.state!=='playing') {
    await page.keyboard.down('Enter');
    await page.waitForTimeout(300);
    await page.keyboard.up('Enter');
    await page.waitForTimeout(300);
    s = await snapshot(page);
  }
  if(s.state!=='playing')throw new Error(`No gameplay transition (state=${s.state})`);
  return s;
}
async function capture(page, filename) {
  const evidence=[];
  await page.screenshot({path:filename, animations:'disabled'});
  evidence.push(path.basename(filename));
  const sample=await page.evaluate(()=> {
    const canvas=[...document.querySelectorAll('canvas')].filter(c=>c.width>0&&c.height>0).sort((a,b)=>b.width*b.height-a.width*a.height)[0];
    if(!canvas)return {error:'No canvas'};
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)return {error:'Canvas not 2D-readable'};
    const w=48,h=32; const tmp=document.createElement('canvas');tmp.width=w;tmp.height=h;
    const g=tmp.getContext('2d',{willReadFrequently:true});
    // Crop center 60% to avoid HUD/minimap overriding scene evidence.
    g.drawImage(canvas,canvas.width*0.25,canvas.height*0.15,canvas.width*0.65,canvas.height*0.65,0,0,w,h);
    const d=g.getImageData(0,0,w,h).data; const rgb=[];for(let i=0;i<d.length;i+=4)rgb.push(d[i],d[i+1],d[i+2]);
    return {rgb,w,h};
  });
  return {sample,evidence};
}
async function hold(page,key,ms=WAIT_MS) {await page.keyboard.down(key);await page.waitForTimeout(ms);await page.keyboard.up(key);await page.waitForTimeout(120);}

export async function runVerification({submissionDir,outputDir, browserExecutablePath}={}) {
  if(!submissionDir||!outputDir)throw new Error('submissionDir and outputDir required');
  const root=await realpath(path.resolve(submissionDir)); const out=path.resolve(outputDir);
  if(out===root||out.startsWith(root+path.sep))throw new Error('Output cannot be inside submission');
  await mkdir(out,{recursive:true});
  const started=performance.now();const checks=[];const runtime=[];const runtimeDetails=[];const consoleDetails=[];let browser;
  let contract={status:'NOT_EVALUATED',reason:'Browser verification did not reach the observation bridge'};
  let gameplayProbesExecuted=false;
  let sha=null;
  try {
    await verifyStatic(root);sha=await hashTree(root);
    const { chromium } = await import('playwright');
    browser=await chromium.launch({headless:true,...(browserExecutablePath?{executablePath:browserExecutablePath}:{})});
    const s=await newPage(browser,root,runtime,runtimeDetails,consoleDetails,'initial');
    try {
      checks.push(check('browser_loads','PASS','index.html loaded over file://; network blocked'));
      const initial=await snapshot(s.page).catch(e=>{
        // A malformed/missing observation bridge is a contract failure, NOT evidence
        // that the game itself failed a startup or gameplay test.
        const message=String(e?.message||e);
        if(message.startsWith('Benchmark bridge invalid:')) {
          contract={status:'FAIL',reason:message};
        } else {
          checks.push(check('interactive_game_starts','INCONCLUSIVE',`Could not inspect initial game state: ${message}`));
        }
        return null;
      });
      if(initial){
        contract={status:'PASS',reason:'Valid initial observation bridge snapshot'};
        let startedSnapshot;
        try{startedSnapshot=await start(s.page); checks.push(check('interactive_game_starts','PASS','Entered playing state via visible Start or Enter', {state:startedSnapshot.state}));}
        catch(e){checks.push(check('interactive_game_starts','FAIL',e.message));}
        if(startedSnapshot){
          gameplayProbesExecuted=true;
          const beforeCap=await capture(s.page,path.join(out,'playing-before.png'));
          const f=beforeCap.sample.error?null:imageFeatures(beforeCap.sample.rgb,beforeCap.sample.w,beforeCap.sample.h);
          if(f) checks.push(positive('visible_3d_scene',f.nonDarkRatio>THRESHOLDS.minSceneNonDark&&f.paletteBins>=THRESHOLDS.minScenePaletteBins&&f.edgeRatio>=THRESHOLDS.minSceneEdgeRatio,'Centered canvas scene has visual structure (heuristic; not geometric proof)',f,beforeCap.evidence));
          else checks.push(check('visible_3d_scene','INCONCLUSIVE',beforeCap.sample.error));
          const keys={move_forward:'w',move_backward:'s',strafe_left:'a',strafe_right:'d',turn_left:'ArrowLeft',turn_right:'ArrowRight'};
          // A fatal exception in the shared startup/render path invalidates subsequent
          // control/combat observations. Preserve the scene's observed FAIL independently.
          // The per-page runtime listener is attached before navigation, so startup errors
          // cannot be lost. Console-only warnings are not classified as fatal exceptions.
          const baselineRuntime=s.seen.filter(message=>!message.startsWith('console:'));
          if(baselineRuntime.length) {
            for(const id of [...CONTROL_IDS,...COMBAT_IDS]) checks.push(blocked(id,'runtime_clean',baselineRuntime));
          } else {
            for(const [id,key] of Object.entries(keys)) {
              const p=await newPage(browser,root,runtime,runtimeDetails,consoleDetails,id);
              try {
                const a=await start(p.page);
                const x=await capture(p.page,path.join(out,`${id}-before.png`));
                if(p.seen.some(message=>!message.startsWith('console:'))) {
                  checks.push(blocked(id,'runtime_clean',p.seen));
                  continue;
                }
                await hold(p.page,key);
                const b=await snapshot(p.page);
                const y=await capture(p.page,path.join(out,`${id}-after.png`));
                if(p.seen.some(message=>!message.startsWith('console:'))) {
                  checks.push(blocked(id,'runtime_clean',p.seen));
                  continue;
                }
                const {pass,metrics}=directionCheck(id,a,b);
                const visualChange=(x.sample.rgb&&y.sample.rgb)?imageMotion(x.sample.rgb,y.sample.rgb):null;
                const viewPass=visualChange!==null && visualChange>=THRESHOLDS.minSceneMotion;
                checks.push(positive(id,pass&&viewPass,`Input ${key}: signed coordinate/orientation response ${pass?'correct':'incorrect'}; visual change ${viewPass?'observed':'insufficient'}`,{...metrics,visualChangedRatio:visualChange},[...x.evidence,...y.evidence]));
              } catch(e) {checks.push(check(id,'INCONCLUSIVE',e.message));}
              finally{await p.context.close();}
            }
            // Combat is tested in a fresh unmodified level, starting with an unobstructed enemy in the player's crosshair.
            const combatPage=await newPage(browser,root,runtime,runtimeDetails,consoleDetails,'combat');
            try {
              const a=await start(combatPage.page);
              if(combatPage.seen.some(message=>!message.startsWith('console:'))) {
                for(const id of COMBAT_IDS) checks.push(blocked(id,'runtime_clean',combatPage.seen));
              } else {
                let final=null;
                for(let i=0;i<DEFAULT_MAX_SHOTS;i++) {
                  await hold(combatPage.page,'Space',75);
                  const next=await snapshot(combatPage.page);
                  final=next;
                  if(combatPage.seen.some(message=>!message.startsWith('console:')))break;
                  if(next.combat.enemiesAlive<a.combat.enemiesAlive || next.state==='victory')break;
                  await sleep(220);
                }
                if(combatPage.seen.some(message=>!message.startsWith('console:'))) {
                  for(const id of COMBAT_IDS) checks.push(blocked(id,'runtime_clean',combatPage.seen));
                } else {
                  const fired=final.combat.shotsFired>a.combat.shotsFired&&final.combat.ammo<a.combat.ammo;
                  checks.push(positive('weapon_fires',fired,'Space must increment shotsFired and consume ammo',{before:a.combat,after:final.combat}));
                  const hit=final.combat.hits>a.combat.hits;
                  checks.push(positive('enemy_takes_damage',hit,'Hits must increment when an enemy is damaged',{before:a.combat,after:final.combat}));
                  const defeated=final.combat.enemiesAlive<a.combat.enemiesAlive;
                  checks.push(positive('enemy_can_be_defeated',defeated,'At least one enemy must die within six aimed shots',{before:a.combat,after:final.combat,state:final.state}));
                }
              }
            } catch(e) {for(const id of COMBAT_IDS)checks.push(check(id,'INCONCLUSIVE',e.message));}
            finally {await combatPage.context.close();}
          }
          const o=overlayCheck(startedSnapshot);
          checks.push(check('hud_unobstructed',o.known?(o.pass?'PASS':'FAIL'):'INCONCLUSIVE',o.reason||'HUD/minimap overlay size within viewport limits',o.fractions||{}));
        }
      }
    } finally {await s.context.close();}
  } catch(e) {if(!checks.some(c=>c.id==='browser_loads')) checks.push(check('browser_loads','FAIL',String(e?.message||e)));else checks.push(check('verification_exception','ERROR',String(e?.message||e)));}
  finally {if(browser) await browser.close();}
  // Compute runtime status before inserting placeholders for unevaluated checks.
  // Otherwise runtime_clean gets an INCONCLUSIVE placeholder that masks its real result.
  const errorCount=runtime.length+checks.filter(c=>c.id==='verification_exception').length;
  if(errorCount) {
    checks.push(check('runtime_clean','FAIL','Browser errors were observed during exercised probes',{pageErrors:runtime.slice(0,30)}));
  } else if(gameplayProbesExecuted) {
    checks.push(check('runtime_clean','PASS','No uncaught browser errors during exercised gameplay probes',{pageErrors:[]}));
  } else {
    checks.push(check('runtime_clean','INCONCLUSIVE','Gameplay probes did not execute; runtime cleanliness not established',{pageErrors:[]}));
  }
  const seen=new Set(checks.map(c=>c.id));
  for(const id of IDS) if(!seen.has(id)) {
    const reason=contract.status==='FAIL'?'Not evaluated: game contract invalid':'Not evaluated: prerequisite not met';
    checks.push(check(id,'INCONCLUSIVE',reason));
  }
  const ordered=IDS.map(id=>checks.find(c=>c.id===id));
  // Contract rejection is distinct from an observed gameplay failure.
  const result=contract.status==='FAIL'?'CONTRACT_FAIL':ordered.every(c=>c.status==='PASS')?'PASS':ordered.some(c=>c.status==='FAIL')?'FAIL':'INCONCLUSIVE';
  const blockedChecks=ordered.filter(c=>c.blocked_by);
  const diagnostics={root_cause:runtime.length?'runtime_exception':contract.status==='FAIL'?'contract_failure':null,blocked_requirements:blockedChecks.map(c=>c.id),runtime_error_count:runtime.length,distinct_runtime_errors:runtimeDetails.length};
  const verdict={diagnostics,verifier:'browser-game-semantic',version:VERSION,task:'doom-playable-v2',result,contract,gameplay_probes_executed:gameplayProbesExecuted,submission_sha256:sha,duration_ms:Math.round(performance.now()-started),requirements:ordered,counts:{pass:ordered.filter(c=>c.status==='PASS').length,fail:ordered.filter(c=>c.status==='FAIL').length,inconclusive:ordered.filter(c=>c.status==='INCONCLUSIVE').length,blocked:blockedChecks.length},runtime_errors:runtime.slice(0,30),runtime_error_details:runtimeDetails.slice(0,30).map(({identity,...details})=>details),console_error_details:consoleDetails.slice(0,30),limitations:['Canvas structure heuristic is not proof of genuine 3D geometry','Read-only telemetry is a reported measurement; visual changes independently corroborate control probes','Aimed combat relies on a documented starting-enemy fixture contract','Verifier execution is NOT a sandbox: isolate untrusted code at OS level']};
  await writeFile(path.join(out,'verdict.json'),JSON.stringify(verdict,null,2)+'\n');
  const rows=ordered.map(c=>`| ${c.id} | ${c.status} | ${c.summary.replaceAll('|','/')} |`).join('\n');
  await writeFile(path.join(out,'report.md'),`# DOOM-like browser game verifier v${VERSION}\n\n**Verdict: ${result}** · PASS ${verdict.counts.pass}/${IDS.length}, FAIL ${verdict.counts.fail}, INCONCLUSIVE ${verdict.counts.inconclusive} (blocked ${verdict.counts.blocked})\n\n**Contract:** ${contract.status} — ${contract.reason}\n\n**Gameplay probes executed:** ${gameplayProbesExecuted?'yes':'no'}\n\nSHA-256: \`${sha}\`\n\n| Requirement | Status | Evidence summary |\n|---|---|---|\n${rows}\n\n## Root cause and blocked checks\n\nRoot cause: ${diagnostics.root_cause||'(none)'}\n\nBlocked: ${diagnostics.blocked_requirements.join(', ')||'(none)'}\n\n## Runtime errors (including source locations and stacks)\n\n${runtimeDetails.length?runtimeDetails.slice(0,20).map((d,i)=>`### Exception ${i+1}: ${d.name} (${d.occurrences} occurrence${d.occurrences===1?'':'s'})\n\nSource: ${d.location?`${d.location.url}:${d.location.line}:${d.location.column}`:'(unavailable)'}\n\nPhase: ${d.phase}\n\n\`\`\`text\n${d.stack.replaceAll('\`\`\`','[fence removed]')}\n\`\`\`\n`).join('\n'):'(none)'}\n\n## Browser console errors (non-fatal)\n\n${consoleDetails.length?consoleDetails.slice(0,20).map(d=>`- ${d.message} (${d.location?`${d.location.url}:${d.location.line}:${d.location.column}`:'location unavailable'})`).join('\n'):'(none)'}\n\n## Limitations\n\n${verdict.limitations.map(l=>'- '+l).join('\n')}\n`);
  return verdict;
}
function argsOf(argv) {
  const a={};for(let i=0;i<argv.length;i++){
    const k=argv[i];if(k==='--help'){a.help=true;continue;}
    if(k==='--self-test'){a.selfTest=true;continue;}
    if(!['--submission','--out'].includes(k)||!argv[i+1])throw new Error('Unknown/missing CLI argument: '+k);
    a[k==='--submission'?'submissionDir':'outputDir']=argv[++i];
  }return a;
}
async function selfTest(){
  const base={player:{x:5,y:5,angle:0}}, move={player:{x:5.6,y:5,angle:0}};
  if(!directionCheck('move_forward',base,move).pass||directionCheck('move_backward',base,move).pass)throw new Error('direction assertion');
  if(!directionCheck('turn_right',base,{player:{x:5,y:5,angle:0.3}}).pass)throw new Error('rotation assertion');
  const o=overlayCheck({ui:{overlays:[{type:'minimap',x:0,y:0,width:900,height:500}]}});
  if(o.pass)throw new Error('oversize minimap assertion');
  const extracted=extractRuntimeLocation('TypeError: oops\n    at castRay (file:///tmp/submission/index.html:173:21)\n    at render (file:///tmp/submission/index.html:240:15)');
  if(extracted?.line!==173||extracted?.column!==21||!extracted.url.endsWith('/index.html'))throw new Error('source location parsing assertion');
  const errors=[];const seen=[];const details=[];const sample=new TypeError("Cannot read properties of undefined (reading '4')");
  sample.stack="TypeError: Cannot read properties of undefined (reading '4')\n    at castRay (file:///tmp/submission/index.html:173:21)";
  recordRuntimeException(sample,errors,seen,details,'initial');
  recordRuntimeException(sample,errors,seen,details,'initial');
  if(details.length!==1||details[0].occurrences!==2||details[0].location?.line!==173||!errors[0].includes('castRay'))throw new Error('runtime evidence aggregation assertion');
  console.log('PASS v0.2 semantic assertions (offline)');
}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
  try{const o=argsOf(process.argv.slice(2));if(o.help)console.log('node verifier/browser-game/verify-v02.mjs --submission DIRECTORY --out DIRECTORY\nnode verifier/browser-game/verify-v02.mjs --self-test');else if(o.selfTest)await selfTest();else{const r=await runVerification(o);console.log(`v${VERSION}: ${r.result}; ${r.counts.pass}/${IDS.length} PASS; evidence=${path.resolve(o.outputDir)}/verdict.json`);process.exitCode=r.result==='PASS'?0:r.result==='FAIL'?1:r.result==='CONTRACT_FAIL'?2:3;}}catch(e){console.error(e.stack||String(e));process.exitCode=3;}
}
