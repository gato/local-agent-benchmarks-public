#!/usr/bin/env node
/** Offline contract tests using a simulated verifier (no browser or model). */
import { mkdtemp, mkdir, readFile, writeFile, cp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const root = await mkdtemp(path.join(os.tmpdir(), 'marathon-evaluator-test-'));
const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../scripts/evaluate-marathon-run.mjs');
const script = path.join(root, 'scripts/evaluate-marathon-run.mjs');
const verifier = path.join(root, 'verifier-v02/verifier/browser-game/verify-v02.mjs');
await mkdir(path.dirname(script), { recursive:true });
await mkdir(path.dirname(verifier), { recursive:true });
await cp(source, script);
// Test double emulates only the verifier CLI contract.
await writeFile(verifier, `import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const a=process.argv, sub=a[a.indexOf('--submission')+1], out=a[a.indexOf('--out')+1];
const source=await readFile(path.join(sub,'index.html'),'utf8');
const result=source.includes('GOOD')?'PASS':'FAIL';
const verdict={verifier:'browser-game-semantic',version:'0.2.3',result,requirements:['browser_loads','runtime_clean','interactive_game_starts','visible_3d_scene','move_forward','move_backward','strafe_left','strafe_right','turn_left','turn_right','weapon_fires','enemy_takes_damage','enemy_can_be_defeated','hud_unobstructed'].map(id=>({id,status:result})),counts:{pass:result==='PASS'?14:0,fail:result==='FAIL'?14:0,inconclusive:0,blocked:0},contract:{status:'PASS'}};
await writeFile(path.join(out,'verdict.json'),JSON.stringify(verdict));
process.exitCode=result==='PASS'?0:1;
`);
function invoke(...args) {return spawnSync(process.execPath,[script,...args],{encoding:'utf8'});}
for (const [architecture,contents,want,wantExit] of [['A','GOOD','PASS',0],['D','BROKEN','FAIL',1]]) {
  const run = path.join(root,`baseline-${architecture.toLowerCase()}-test`);
  await mkdir(path.join(run,'submission'), {recursive:true});
  await writeFile(path.join(run,'submission','index.html'),contents);
  await writeFile(path.join(run,'execution.json'),JSON.stringify({architecture,model:'test-model',prompt:'frozen task',status:'completed',durationMs:1200}));
  const p=invoke('--run-dir',run);
  assert.equal(p.status,wantExit,p.stderr+p.stdout);
  const evaluation=JSON.parse(await readFile(path.join(run,'final-evaluation','evaluation.json'),'utf8'));
  assert.equal(evaluation.status,want);
  assert.equal(evaluation.architecture,architecture);
  assert.equal(evaluation.submissionUnchanged,true);
  assert.equal(await readFile(path.join(run,'submission','index.html'),'utf8'),contents);
  assert.equal(invoke('--run-dir',run).status,2,'Must not overwrite existing evaluation');
  console.log(`PASS ${architecture}: ${want}; immutable submission; no overwrite`);
}
const noIndex = path.join(root,'baseline-b-no-index');
await mkdir(path.join(noIndex,'submission'),{recursive:true});
await writeFile(path.join(noIndex,'execution.json'),JSON.stringify({architecture:'B',status:'timeout'}));
assert.equal(invoke('--run-dir',noIndex).status,1);
assert.equal(JSON.parse(await readFile(path.join(noIndex,'final-evaluation','evaluation.json'),'utf8')).status,'NO_SUBMISSION');
console.log('PASS missing index.html recorded as NO_SUBMISSION');
const standalone = path.join(root,'standalone');
await mkdir(standalone);
await writeFile(path.join(standalone,'index.html'),'GOOD');
const output = path.join(root,'standalone-evaluation');
assert.equal(invoke('--submission',standalone,'--out',output,'--architecture','C').status,0);
console.log('PASS standalone submission');
