#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { makeSchedule, inspectArgDesign, classifySlot, spawnLogged, interruptionAction, detectInterruptedRunner, aggregateSummary, FROZEN_SHA, MODEL, QUANT, CONTEXT } from '../scripts/run-marathon.mjs';

const schedule=makeSchedule();
assert.equal(schedule.length,40);
assert.equal(new Set(schedule.map(x=>x.key)).size,40);
for(const a of 'ABCD')assert.equal(schedule.filter(s=>s.architecture===a).length,10);
console.log('PASS fixed interleaved schedule 40 unique slots, 10 per architecture');
for(const a of 'ABCD') {
  const args=inspectArgDesign(a);
  assert.deepEqual(args.slice(0,2),['--run','--model']);
  assert.equal(args[2],MODEL);
  assert.equal(args[args.indexOf('--thinking')+1],'off');
  assert.equal(args[args.indexOf('--timeout-minutes')+1],'90');
  assert.equal(args.includes('--prompt'),a==='A'||a==='B');
  assert.equal(args.includes('--prompt-file'),a==='C'||a==='D');
}
assert.equal(FROZEN_SHA,'6736866ad9ac76f0225315c85b3ea3786f9c4fdc');
assert.equal(QUANT,'UD-Q4_K_XL');assert.equal(CONTEXT,65536);
console.log('PASS all architecture CLI contracts / frozen model / budget');
assert.equal(classifySlot('completed','PASS',true),'verified-pass');
assert.equal(classifySlot('failed','FAIL',true),'verified-nonpass');
assert.equal(classifySlot('timeout','PASS',true),'verified-pass');
assert.equal(classifySlot('completed','PASS',false),'evaluation-error');
assert.equal(classifySlot('completed','EVALUATION_ERROR',true),'evaluation-error');
console.log('PASS outcome classification keeps agent and verifier statuses separate');
assert.equal(interruptionAction(false,'SIGINT'),'graceful');
assert.equal(interruptionAction(true,'SIGINT'),'force');
assert.equal(interruptionAction(false,'SIGTERM'),'force');
console.log('PASS first Ctrl+C graceful, second Ctrl+C forced; SIGTERM forced');
// Reproduction of archived slot 009-C: SIGINT after ~72m while execution.json
// still said running. Such a run cannot be marked agent_finished or evaluated.
assert.match(detectInterruptedRunner({exitCode:null,signal:'SIGINT',timedOut:false,error:null},{status:'running'}),/SIGINT/);
assert.match(detectInterruptedRunner({exitCode:0,signal:null,timedOut:false,error:null},{status:'running'}),/running state/);
assert.match(detectInterruptedRunner({exitCode:null,signal:null,timedOut:true,error:null},{status:'running'}),/deadline/);
assert.match(detectInterruptedRunner({exitCode:1,signal:null,timedOut:false,error:null},{status:'completed'}),/nonzero/);
assert.equal(detectInterruptedRunner({exitCode:1,signal:null,timedOut:false,error:null},{status:'failed'}),null);
assert.equal(detectInterruptedRunner({exitCode:0,signal:null,timedOut:false,error:null},{status:'completed'}),null);
console.log('PASS interrupted/inconsistent runner lifecycle is never silently evaluated');
const rows=makeSchedule();
const slots=Object.fromEntries(rows.map(e=>[e.key,{phase:'pending'}]));
slots['001-A']={phase:'evaluated',agentStatus:'completed',agentProcess:{exitCode:0},evaluationStatus:'PASS',submissionUnchanged:true,classification:'verified-pass'};
slots['002-B']={phase:'evaluated',agentStatus:'completed',agentProcess:{exitCode:0},evaluationStatus:'FAIL',submissionUnchanged:true,classification:'verified-nonpass'};
slots['003-C']={phase:'evaluated',agentStatus:'failed',agentProcess:{exitCode:1},evaluationStatus:'PASS',submissionUnchanged:true,classification:'verified-pass'};
slots['004-D']={phase:'agent_interrupted',agentStatus:'interrupted'};
const summary=aggregateSummary(rows,slots);
assert.equal(summary.evaluated,3);
assert.equal(summary.pending,36);
assert.equal(summary.agent_interrupted,1);
assert.equal(summary.verified_pass,2);
assert.equal(summary.verified_nonpass,1);
assert.equal(summary.end_to_end_pass,1);
assert.equal(summary.artifact_pass_runner_incomplete,1);
console.log('PASS summary counts verified outcomes and end-to-end success separately');
const dir=mkdtempSync(path.join(os.tmpdir(),'marathon-launcher-test-'));
try {
  let pid;
  const good=await spawnLogged(process.execPath,['-e','console.log("CHECKPOINT_TEST");'],{
    cwd:dir,log:path.join(dir,'good.log'),deadlineMs:3000,onSpawn:p=>{pid=p;},
  });
  assert.equal(good.exitCode,0);assert.equal(good.timedOut,false);assert.ok(pid>0);
  assert.match(readFileSync(path.join(dir,'good.log'),'utf8'),/CHECKPOINT_TEST/);
  console.log('PASS child PID callback, bounded execution, durable log');
  const bad=await spawnLogged(process.execPath,['-e','process.exit(7)'],{
    cwd:dir,log:path.join(dir,'bad.log'),deadlineMs:3000,
  });
  assert.equal(bad.exitCode,7);assert.equal(bad.timedOut,false);
  console.log('PASS nonzero child exit preserved');
  const timeout=await spawnLogged(process.execPath,['-e','setInterval(()=>{},1000)'],{
    cwd:dir,log:path.join(dir,'timeout.log'),deadlineMs:200,
  });
  assert.equal(timeout.timedOut,true);assert.ok(timeout.durationMs<3000);
  console.log('PASS bounded child process group termination');
} finally {rmSync(dir,{recursive:true,force:true});}
