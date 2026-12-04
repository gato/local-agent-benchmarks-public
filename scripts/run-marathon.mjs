#!/usr/bin/env node
/**
 * 40-run, checkpointed orchestration layer. NOT a modification to frozen A/B/C/D.
 * Node >=20. No npm dependencies. Run with caffeinate on macOS.
 * Commands: --init, --start, --resume, --status, --self-test.
 * This script intentionally never retries an agent trial automatically.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { constants, existsSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync } from 'node:fs';
import { request } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FROZEN_SHA = '6736866ad9ac76f0225315c85b3ea3786f9c4fdc';
export const MODEL = 'unsloth/Qwen3.6-35B-A3B-GGUF';
export const QUANT = 'UD-Q4_K_XL';
export const CONTEXT = 65536;
export const ORDER = ['A','B','C','D','B','D','A','C','C','A','D','B','D','C','B','A','A','D','C','B','B','C','A','D','C','B','D','A','D','A','B','C','A','C','D','B','B','D','C','A'];
export const PROMPT_REL = 'verifier-v02/tasks/doom/greenfield/marathon-prompt-v02.txt';
export const TRACKED = ['scripts/run-baseline-a.mjs','scripts/run-baseline-b.mjs','scripts/run-baseline-c.mjs','scripts/run-baseline-d.mjs','scripts/evaluate-marathon-run.mjs','scripts/run-managed-diagnostic.mjs','scripts/diagnostic-outcome.mjs','verifier-v02/verifier/browser-game/verify-v02.mjs',PROMPT_REL];
const DEFAULT_ROOT = path.join(os.homedir(), 'local-agent-runs/marathon-v023');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERIFIER_TIME_BUFFER_MS = 60_000;
const RUNNER_DEADLINE_MS = 95 * 60_000; // 90-min internal cap + 5-min teardown grace
const EVALUATOR_DEADLINE_MS = 120_000 + VERIFIER_TIME_BUFFER_MS;
const LOCK_FILE = 'launcher.lock';
const LOCAL_TZ = 'Europe/Madrid';
function stamp() {
  return `${new Date().toLocaleString('sv-SE',{timeZone:LOCAL_TZ,hour12:false})} ${LOCAL_TZ}`;
}
function announce(message) {console.log(`[${stamp()}] ${message}`);}

export function makeSchedule() {
  if (ORDER.length !== 40 || ORDER.some(a => !'ABCD'.includes(a))) throw new Error('Invalid frozen order');
  for (const a of 'ABCD') if (ORDER.filter(x => x === a).length !== 10) throw new Error(`Expected 10 ${a} runs`);
  return ORDER.map((architecture, i) => ({slot: i+1, architecture, key: `${String(i+1).padStart(3,'0')}-${architecture}`}));
}
export function sha256(text) { return createHash('sha256').update(text).digest('hex'); }
function digestFile(file) { return sha256(readFileSync(file)); }
function json(file) { return JSON.parse(readFileSync(file, 'utf8')); }
function save(file, value) {
  const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2)+'\n', {flag:'wx',mode:0o600});
  renameSync(tmp, file);
}
function exec(command, args, cwd = REPO) {
  const r = spawnSync(command, args, {cwd,encoding:'utf8',timeout:10_000});
  if (r.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${r.stderr || r.error?.message || r.stdout}`);
  return r.stdout.trim();
}
function parse(argv) {
  let mode = null, root = DEFAULT_ROOT, maxNewRuns = Infinity;
  for (let i=0;i<argv.length;i++) {
    const a=argv[i];
    if (['--init','--start','--resume','--status','--self-test','--help'].includes(a)) {
      if (mode) throw new Error('Choose exactly one mode'); mode=a.slice(2);
    } else if (a==='--root') { root=argv[++i]; if(!root || root.startsWith('--')) throw new Error('Missing --root value'); }
    else if (a==='--max-new-runs') {
      const v=argv[++i]; maxNewRuns=Number(v);
      if (!/^\d+$/.test(v ?? '') || maxNewRuns<1) throw new Error('--max-new-runs must be a positive integer');
    } else throw new Error(`Unknown argument: ${a}`);
  }
  if (!mode) throw new Error('Specify --init, --start, --resume or --status');
  if (mode==='help') { console.log('Usage: node scripts/run-marathon.mjs --init|--start|--resume|--status [--root PATH] [--max-new-runs N]'); process.exit(0); }
  if (mode==='init' && maxNewRuns!==Infinity) throw new Error('--max-new-runs applies to --start/--resume only');
  return {mode,root:path.resolve(root),maxNewRuns};
}
function verifyRepo() {
  const sha = exec('git',['rev-parse','HEAD']);
  // v2 must be a newly committed descendant of the original frozen experiment.
  // The new exact SHA is stored at --init and enforced for every subsequent invocation.
  exec('git',['merge-base','--is-ancestor',FROZEN_SHA,sha]);
  if (exec('git',['status','--porcelain','--untracked-files=no'])!=='') throw new Error('Tracked repository files modified; freeze violated');
  const hashes={};
  for (const rel of TRACKED) { const file=path.join(REPO,rel); if(!existsSync(file)) throw new Error(`Missing frozen file ${rel}`); hashes[rel]=digestFile(file); }
  return {sha,hashes,promptSha256:sha256(readFileSync(path.join(REPO,PROMPT_REL),'utf8').trim())};
}
function verifyRuntime() {
  const node=process.version;
  const pi=exec('pi',['--version']);
  if (pi!=='1.6.0' || node!=='v26.8.1') throw new Error(`Runtime drift: Pi ${pi}, Node ${node}; expected Pi 1.6.0, Node v26.8.1`);
  return {node,pi};
}
function assertRootOutsideRepo(root) {
  const rel=path.relative(REPO,root);
  if (rel==='' || (!rel.startsWith('..'+path.sep) && rel!=='..' && !path.isAbsolute(rel))) throw new Error('Marathon root must be outside benchmark repository');
}
async function getModelStatus() {
  return await new Promise((resolve,reject)=>{
    const req=request('http://127.0.0.1:8888/v1/models',{
      method:'GET',timeout:10_000,
      headers: process.env.UNSLOTH_API_KEY ? {Authorization:`Bearer ${process.env.UNSLOTH_API_KEY}`} : {},
    },res=>{
      let data='';
      res.on('data',chunk=>{data+=chunk; if(data.length>2_000_000) req.destroy(new Error('Model API response too large'));});
      res.on('end',()=>{try {
        if(res.statusCode!==200) throw new Error(`Model API HTTP ${res.statusCode}`);
        const candidate=JSON.parse(data).data?.find(x=>x.id===MODEL);
        if (!candidate) throw new Error(`Model ${MODEL} missing`);
        if (candidate.loaded!==true || candidate.quant!==QUANT || Number(candidate.context_length)!==CONTEXT) {
          throw new Error(`Model drift: loaded=${candidate.loaded}, quant=${candidate.quant}, context=${candidate.context_length}`);
        }
        resolve({id:candidate.id,loaded:candidate.loaded,quant:candidate.quant,context_length:candidate.context_length,max_context_length:candidate.max_context_length??null,native_context_length:candidate.native_context_length??null});
      } catch(e){reject(e);}});
    });
    req.on('timeout',()=>req.destroy(new Error('Model API timeout')));
    req.on('error',reject); req.end();
  });
}
function requireProvenance(manifest) {
  const repo=verifyRepo(), runtime=verifyRuntime();
  if (digestFile(fileURLToPath(import.meta.url))!==manifest.launcherSha256) throw new Error('Launcher checksum differs from frozen manifest');
  if (JSON.stringify(repo)!==JSON.stringify(manifest.repo)) throw new Error('Frozen file hashes or prompt differ from manifest');
  if (JSON.stringify(runtime)!==JSON.stringify(manifest.runtime)) throw new Error('Runtime differs from manifest');
}
function init(root) {
  const repo = verifyRepo(); verifyRuntime(); assertRootOutsideRepo(root);
  if (repo.sha===FROZEN_SHA) throw new Error('Commit the v2 harness fixes before initializing the new scored marathon');
  if (existsSync(root)) throw new Error(`Root already exists; refusing to overwrite: ${root}`);
  mkdirSync(root,{recursive:true,mode:0o700});
  const manifest={schemaVersion:2,experiment:'doom-v0.2.2-40-run-harness-v2',createdAt:new Date().toISOString(),supersedesExploratory:'marathon-v022',
    launcherSha256:digestFile(fileURLToPath(import.meta.url)),
    repo:verifyRepo(),runtime:verifyRuntime(),model:{id:MODEL,quant:QUANT,context:CONTEXT,thinking:'off',provider:'unsloth'},
    globalAgentBudgetMinutes:90,verifierVersion:'0.2.3',order:makeSchedule(),
    startupPreflight:'model loaded, quant/context matched before EACH new run',
    note:'Unsloth Desktop version not available from /v1/models; record separately if desired. Runs are untrusted executable code; verifier needs OS isolation.'};
  save(path.join(root,'manifest.json'),manifest);
  const state={schemaVersion:1,createdAt:new Date().toISOString(),slots:Object.fromEntries(makeSchedule().map(s=>[s.key,{phase:'pending'}]))};
  save(path.join(root,'state.json'),state);
  announce(`Initialized 40-slot schedule at ${root}`);
  console.log(`Frozen SHA: ${manifest.repo.sha}\nPrompt SHA256: ${manifest.repo.promptSha256}`);
}
function acquireLock(root) {
  const lockPath=path.join(root,LOCK_FILE);
  // Lock is create-only. A crash can leave it stale: never remove automatically.
  const fd=openSync(lockPath,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY,0o600);
  writeFileSync(fd,JSON.stringify({pid:process.pid,startedAt:new Date().toISOString()})+'\n');closeSync(fd);
  return ()=>{try { const lock=json(lockPath);if(lock.pid===process.pid) unlinkSync(lockPath); } catch(e){console.error(`Lock cleanup warning: ${e.message}`);} };
}
function readState(root) {return json(path.join(root,'state.json'));}
function setSlot(root,key,slot) {const state=readState(root);state.slots[key]=slot;save(path.join(root,'state.json'),state);}
function runDirs(slotRoot,architecture) {
  const base=path.join(slotRoot,'runs');
  if (!existsSync(base)) return [];
  return readdirSync(base,{withFileTypes:true}).filter(x=>x.isDirectory()&&x.name.startsWith(`baseline-${architecture.toLowerCase()}-`)).map(x=>path.join(base,x.name)).sort();
}
function maybeRunDir(root,s) {
  const dirs=runDirs(path.join(root,'slots',s.key),s.architecture);
  if(dirs.length>1) throw new Error(`Ambiguous multiple run directories for ${s.key}: ${dirs.join(', ')}`);
  return dirs[0]??null;
}
function loadEvaluation(runDir) {
  const file=path.join(runDir,'final-evaluation/evaluation.json');
  return existsSync(file)?json(file):null;
}
function checkEvaluation(runDir) {
  const evaluation=loadEvaluation(runDir);
  if (!evaluation) return {status:'missing'};
  return {status:evaluation.status,unchanged:evaluation.submissionUnchanged,counts:evaluation.counts,error:evaluation.error??null};
}
function buildArgs(arch,prompt) {
  const common=['--run','--model',MODEL,'--thinking','off','--timeout-minutes','90'];
  if (arch==='A'||arch==='B') return [...common,'--prompt',prompt];
  if (arch==='C'||arch==='D') return [...common,'--prompt-file',path.join(REPO,PROMPT_REL)];
  throw new Error(`Unknown architecture ${arch}`);
}
export function classifySlot(agentStatus,evaluationStatus,unchanged) {
  if (evaluationStatus==='PASS' && unchanged===true) return 'verified-pass';
  if (['FAIL','CONTRACT_FAIL','INCONCLUSIVE','NO_SUBMISSION'].includes(evaluationStatus)) return 'verified-nonpass';
  if (evaluationStatus==='EVALUATION_ERROR'||unchanged===false) return 'evaluation-error';
  return 'needs-review';
}
export function interruptionAction(alreadyStopping,signal) {
  return signal==='SIGINT' && !alreadyStopping ? 'graceful' : 'force';
}
// A launcher signal is not the only way a child can be interrupted: someone can
// signal the child PID directly, or Node can be externally terminated. Never
// evaluate a partial submission as a completed agent trial in that situation.
export function detectInterruptedRunner(processResult,execution) {
  if (!processResult) return 'Missing runner process result';
  if (processResult.timedOut) return 'Outer runner process exceeded its deadline';
  if (processResult.signal) return `Runner terminated by signal ${processResult.signal}`;
  if (processResult.error) return `Runner process error: ${processResult.error}`;
  if (processResult.exitCode === null || processResult.exitCode === undefined)
    return 'Runner has no exit code';
  if (execution?.status === 'running') return 'Runner execution.json remained in running state';
  if (processResult.exitCode !== 0 && execution?.status === 'completed')
    return 'Runner process exited nonzero despite execution.json completed';
  return null;
}
// Keep artifact validity separate from orchestrator completion. E.g. an agent
// timeout whose game happens to pass the verifier is NOT end-to-end success.
export function aggregateSummary(order,slots) {
  const summary={pending:0,running:0,agent_finished:0,agent_interrupted:0,
    evaluated:0,needs_review:0,verified_pass:0,verified_nonpass:0,
    evaluation_error:0,end_to_end_pass:0,artifact_pass_runner_incomplete:0};
  for(const entry of order) {
    const record=slots[entry.key]??{phase:'pending'};
    summary[record.phase]=(summary[record.phase]??0)+1;
    if(record.phase!=='evaluated')continue;
    const category=record.classification??classifySlot(record.agentStatus,record.evaluationStatus,record.submissionUnchanged);
    if(category==='verified-pass')summary.verified_pass++;
    else if(category==='verified-nonpass')summary.verified_nonpass++;
    else if(category==='evaluation-error')summary.evaluation_error++;
    if(category==='verified-pass') {
      if(record.agentStatus==='completed' && record.agentProcess?.exitCode===0 &&
          !record.agentProcess?.signal && !record.agentProcess?.timedOut && !record.agentProcess?.error)
        summary.end_to_end_pass++;
      else summary.artifact_pass_runner_incomplete++;
    }
  }
  return summary;
}
let stopRequested=false;
let forceAbort=false;
let activeChild=null;
let forcedKillTimer=null;
function signalHandler(signal) {
  if (interruptionAction(stopRequested,signal)==='graceful') {
    stopRequested=true;
    console.error(`[${stamp()}] Received Ctrl+C: graceful pause requested. `+
      'Current child and its independent evaluation will finish; then launcher stops. ' +
      'Press Ctrl+C again to force termination (trial will require review).');
    return;
  }
  forceAbort=true; stopRequested=true;
  console.error(`[${stamp()}] Received ${signal}: forcing active process-group shutdown; `+
    'current slot must not be counted as a completed scored trial.');
  if(activeChild?.pid) {
    const pid=activeChild.pid;
    try {process.kill(-pid,'SIGTERM');}catch {try {activeChild.kill('SIGTERM');}catch {}}
    if (forcedKillTimer) clearTimeout(forcedKillTimer);
    forcedKillTimer=setTimeout(()=>{
      try {process.kill(-pid,'SIGKILL');}catch {};
    },5000);
    forcedKillTimer.unref?.();
  }
}
export function spawnLogged(command,args,{cwd,log,deadlineMs,onSpawn=()=>{}}) {
  return new Promise((resolve,reject)=>{
    const fd=openSync(log,'a',0o600),started=Date.now();
    const child=spawn(command,args,{cwd,stdio:['ignore',fd,fd],detached:true,env:process.env});
    closeSync(fd);activeChild=child;
    let error=null,timedOut=false,killTimer=null;
    const kill=(sig)=>{ try{process.kill(-child.pid,sig);}catch{try{child.kill(sig);}catch{}} };
    const deadline=setTimeout(()=>{timedOut=true;kill('SIGTERM');killTimer=setTimeout(()=>kill('SIGKILL'),5000);},deadlineMs);
    child.on('error',e=>{error=e.message;});
    child.on('close',(code,signal)=>{clearTimeout(deadline);if(killTimer)clearTimeout(killTimer);if(forcedKillTimer){clearTimeout(forcedKillTimer);forcedKillTimer=null;}activeChild=null;
      resolve({pid:child.pid??null,exitCode:code,signal,error,timedOut,durationMs:Date.now()-started});});
    // Persist child PID before awaiting completion. If launcher crashes, resume refuses to re-run it.
    if(child.pid) {onSpawn(child.pid);announce(`Child pid ${child.pid}; log ${log}`);}
  });
}
function stateForReport(root) {
  const manifest=json(path.join(root,'manifest.json')),state=readState(root);
  const summary=aggregateSummary(manifest.order,state.slots);
  return {manifest,state,summary};
}
function status(root) {
  const {manifest,state,summary}=stateForReport(root);
  console.log(`Marathon ${root}\nSHA ${manifest.repo.sha}\n${JSON.stringify(summary,null,2)}`);
  for(const s of manifest.order){const e=state.slots[s.key];if(e.phase!=='pending')console.log(`${s.key}: ${e.phase} agent=${e.agentStatus??'-'} evaluation=${e.evaluationStatus??'-'}`);}
}
function emitSummary(root) {
  const {manifest,state,summary}=stateForReport(root);
  const rows=manifest.order.map(s=>({slot:s.slot,arch:s.architecture,phase:state.slots[s.key]?.phase??'pending',agentStatus:state.slots[s.key]?.agentStatus??'',evaluationStatus:state.slots[s.key]?.evaluationStatus??'',durationMs:state.slots[s.key]?.agentProcess?.durationMs??'',runDir:state.slots[s.key]?.runDir??''}));
  const csv=['slot,architecture,phase,agent_status,evaluation_status,duration_ms,run_dir',...rows.map(r=>[r.slot,r.arch,r.phase,r.agentStatus,r.evaluationStatus,r.durationMs,r.runDir].map(v=>`"${String(v).replaceAll('"','""')}"`).join(','))].join('\n')+'\n';
  save(path.join(root,'summary.json'),{updatedAt:new Date().toISOString(),frozenSha:manifest.repo.sha,summary,rows});
  const tmp=path.join(root,`summary.csv.${process.pid}.tmp`);writeFileSync(tmp,csv);renameSync(tmp,path.join(root,'summary.csv'));
}
async function evaluateSlot(root,s,record) {
  const runDir=record.runDir??maybeRunDir(root,s);
  if (!runDir) {setSlot(root,s.key,{...record,phase:'needs_review',error:'No run directory found; cannot evaluate'});return;}
  const evaluationFile=path.join(runDir,'final-evaluation/evaluation.json');
  if (existsSync(evaluationFile)) {
    const v=checkEvaluation(runDir);
    if(v.unchanged!==true || v.status==='EVALUATION_ERROR' || !v.status) {
      setSlot(root,s.key,{...record,runDir,phase:'needs_review',evaluationStatus:v.status,error:'Recovered evaluator evidence incomplete or integrity failed'});
      return;
    }
    setSlot(root,s.key,{...record,runDir,phase:'evaluated',evaluationStatus:v.status,submissionUnchanged:v.unchanged,classification:classifySlot(record.agentStatus,v.status,v.unchanged),evaluationRecovered:true});
    return;
  }
  if (existsSync(path.join(runDir,'final-evaluation'))) {
    setSlot(root,s.key,{...record,runDir,phase:'needs_review',error:'Partial final-evaluation exists; evaluator is create-only; manual inspection required'});
    return;
  }
  if (!existsSync(path.join(runDir,'execution.json'))) {
    setSlot(root,s.key,{...record,runDir,phase:'needs_review',error:'Missing execution.json; cannot independently evaluate'});
    return;
  }
  setSlot(root,s.key,{...record,phase:'agent_finished',runDir});
  announce(`[${s.key}] independent final evaluation starting`);
  const result=await spawnLogged(process.execPath,[path.join(REPO,'scripts/evaluate-marathon-run.mjs'),'--run-dir',runDir],{cwd:REPO,log:path.join(root,'slots',s.key,'evaluator.log'),deadlineMs:EVALUATOR_DEADLINE_MS});
  const v=checkEvaluation(runDir);
  if (v.status==='missing') {
    setSlot(root,s.key,{...record,runDir,phase:'needs_review',evaluatorProcess:result,error:'Evaluator did not create evaluation.json'});
  } else {
    const expectedExit=v.status==='PASS'?0: ['FAIL','CONTRACT_FAIL','INCONCLUSIVE','NO_SUBMISSION'].includes(v.status)?1:2;
    if (result.timedOut || result.signal || result.error || result.exitCode!==expectedExit || v.unchanged!==true) {
      setSlot(root,s.key,{...record,runDir,phase:'needs_review',evaluatorProcess:result,evaluationStatus:v.status,submissionUnchanged:v.unchanged,error:`Evaluator exit/integrity mismatch: actual=${result.exitCode}, expected=${expectedExit}, immutable=${v.unchanged}`});
    } else {
      setSlot(root,s.key,{...record,runDir,phase:'evaluated',evaluatorProcess:result,evaluationStatus:v.status,submissionUnchanged:v.unchanged,classification:classifySlot(record.agentStatus,v.status,v.unchanged)});
    }
  }
  announce(`[${s.key}] evaluation=${v.status}; immutable=${v.unchanged??'?'}; exit=${result.exitCode}`);
}
async function start(root,{resume,maxNewRuns}) {
  const manifest=json(path.join(root,'manifest.json'));
  if (manifest.schemaVersion!==2) throw new Error('Expected v2 experiment manifest');
  if (JSON.stringify(manifest.order)!==JSON.stringify(makeSchedule())) throw new Error('Schedule changed');
  requireProvenance(manifest);
  assertRootOutsideRepo(root);
  let release;try{release=acquireLock(root);}catch(e){throw new Error(`Marathon already active or stale lock. Inspect ${path.join(root,LOCK_FILE)}; ${e.message}`);}
  process.on('SIGINT',()=>signalHandler('SIGINT'));
  process.on('SIGTERM',()=>signalHandler('SIGTERM'));
  let launched=0;
  announce(`Marathon ${resume?'resume':'start'} — root=${root}, frozen=${manifest.repo.sha}, pending=${makeSchedule().filter(s=>readState(root).slots[s.key].phase==='pending').length}`);
  try {
    const prompt=readFileSync(path.join(REPO,PROMPT_REL),'utf8').trim();
    for(const s of manifest.order) {
      if(stopRequested)break;
      const record=readState(root).slots[s.key];
      if(record.phase==='evaluated')continue;
      if(record.phase==='needs_review'||record.phase==='agent_interrupted') {
        throw new Error(`${s.key} is ${record.phase}; investigate manually. No automatic retry allowed.`);
      }
      if(record.phase==='running') {
        throw new Error(`${s.key} was left RUNNING by previous invocation (pid=${record.pid??'unknown'}). Inspect process and evidence before manually recovering.`);
      }
      if(record.phase==='agent_finished') {
        if(!resume)throw new Error(`${s.key} awaiting evaluation: run with --resume`);
        await evaluateSlot(root,s,record);emitSummary(root);
        if(readState(root).slots[s.key].phase!=='evaluated')throw new Error(`${s.key} requires manual review`);
        continue;
      }
      if(record.phase!=='pending')throw new Error(`Unknown phase ${record.phase}`);
      if(launched>=maxNewRuns)break;
      const model=await getModelStatus();
      const slotRoot=path.join(root,'slots',s.key),runParent=path.join(slotRoot,'runs');
      mkdirSync(runParent,{recursive:true,mode:0o700});
      if(runDirs(slotRoot,s.architecture).length)throw new Error(`Unexpected existing run before ${s.key}; refusing to duplicate`);
      const runner=path.join(REPO,`scripts/run-baseline-${s.architecture.toLowerCase()}.mjs`);
      const args=[runner,...buildArgs(s.architecture,prompt),'--out',runParent];
      const begun={phase:'running',startedAt:new Date().toISOString(),modelPreflight:model,runnerArgs:args.slice(1).map((v,i,a)=>a[i-1]==='--prompt'?'[frozen prompt text]':v),runParent};
      // Do not store raw large prompt in state or log; raw exact prompt hash is in manifest.
      setSlot(root,s.key,begun);
      announce(`[${s.key}/40] architecture ${s.architecture} starting`);
      const result=await spawnLogged(process.execPath,args,{cwd:REPO,log:path.join(slotRoot,'runner.log'),deadlineMs:RUNNER_DEADLINE_MS,onSpawn:(pid)=>setSlot(root,s.key,{...begun,pid})});
      const runDir=maybeRunDir(root,s);
      const execution=runDir&&existsSync(path.join(runDir,'execution.json'))?json(path.join(runDir,'execution.json')):null;
      const completed={...begun,phase:'agent_finished',finishedAt:new Date().toISOString(),agentProcess:result,agentStatus:execution?.status??'missing-execution',runDir};
      launched++;
      announce(`[${s.key}] agent=${completed.agentStatus} exit=${result.exitCode} duration=${Math.round(result.durationMs/1000)}s`);
      const unexpectedInterruption=detectInterruptedRunner(result,execution);
      if(forceAbort || unexpectedInterruption){
        const reason=forceAbort?'Forced interruption':unexpectedInterruption;
        setSlot(root,s.key,{...completed,phase:'agent_interrupted',
          originalExecutionStatus:execution?.status??null,
          agentStatus:execution?.status==='running'?'interrupted':completed.agentStatus,
          error:`${reason}; not scored; manual review required`});
        announce(`[${s.key}] INTERRUPTED: ${reason}; no evaluation launched`);
        emitSummary(root);break;
      }
      // Save a completed-agent checkpoint only AFTER ruling out interrupted
      // execution; a crash in this narrow window leaves the prior 'running'
      // state for manual recovery instead of a falsely scoreable trial.
      setSlot(root,s.key,completed);
      await evaluateSlot(root,s,completed);emitSummary(root);
      if(forceAbort) {
        setSlot(root,s.key,{...readState(root).slots[s.key],phase:'needs_review',error:'Forced interruption during evaluation; manually inspect before scoring'});
        emitSummary(root);break;
      }
      if(readState(root).slots[s.key].phase!=='evaluated')throw new Error(`${s.key} requires manual review; stopping marathon`);
    }
  } finally { emitSummary(root);release(); }
  announce(`Finished launcher invocation; newly launched ${launched}, total evaluated ${stateForReport(root).summary.evaluated}/40. Use --resume to continue.`);
}
export function inspectArgDesign(a) {return buildArgs(a,'FROZEN PROMPT');}
function selfTest() {
  const order=makeSchedule();
  if(order.length!==40||new Set(order.map(x=>x.key)).size!==40)throw new Error('Invalid schedule');
  for(const a of 'ABCD')if(order.filter(x=>x.architecture===a).length!==10)throw new Error(`Bad count ${a}`);
  for(const a of 'ABCD') {
    const args=inspectArgDesign(a);if(!args.includes('--timeout-minutes')||!args.includes('90'))throw new Error(`Wrong budget for ${a}`);
    if((a==='A'||a==='B')&&!args.includes('--prompt'))throw new Error(`Missing inline prompt ${a}`);
    if((a==='C'||a==='D')&&!args.includes('--prompt-file'))throw new Error(`Missing prompt-file ${a}`);
  }
  console.log('PASS schedule exactly 40, 10 per architecture');
  console.log('PASS CLI routing A/B inline prompt, C/D prompt-file, shared 90min');
  console.log('PASS classes', ['PASS','FAIL','EVALUATION_ERROR'].map(x=>classifySlot('completed',x,true)).join(', '));
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const opt=parse(process.argv.slice(2));
    if(opt.mode==='self-test')selfTest();
    else if(opt.mode==='init')init(opt.root);
    else if(opt.mode==='status')status(opt.root);
    else await start(opt.root,{resume:opt.mode==='resume',maxNewRuns:opt.maxNewRuns});
  }catch(e){console.error(`MARATHON ERROR: ${e.stack??e}`);process.exitCode=1;}
}
