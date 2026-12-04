import assert from 'node:assert/strict';
import { validateDiagnosticOutcome, EXIT_BY_VERDICT, REQUIRED_CHECKS } from '../scripts/diagnostic-outcome.mjs';

const child = (exitCode, overrides={})=>({exitCode,signal:null,error:null,timedOut:false,outputOverflow:false,...overrides});
function verdict(result) {
  const requirements = REQUIRED_CHECKS.map(id=>({id,status:'PASS',summary:'test fixture'}));
  if(result==='FAIL') requirements[4].status='FAIL';
  if(result==='INCONCLUSIVE') requirements[4].status='INCONCLUSIVE';
  const contract={status: result==='CONTRACT_FAIL'?'FAIL':'PASS'};
  return {verifier:'browser-game-semantic',version:'0.2.3',result,requirements,contract,
    counts:{pass:requirements.filter(r=>r.status==='PASS').length,
      fail:requirements.filter(r=>r.status==='FAIL').length,
      inconclusive:requirements.filter(r=>r.status==='INCONCLUSIVE').length}};
}
for (const [status,exit] of Object.entries(EXIT_BY_VERDICT)) {
  assert.equal(validateDiagnosticOutcome(child(exit),verdict(status)).ok,true,status);
  console.log(`PASS valid ${status} verdict exits ${exit} and reaches Gatekeeper`);
}
const pass = verdict('PASS');
for(const [name,ch,v] of [
  ['wrong exit for PASS',child(1),pass],
  ['wrong exit for FAIL',child(0),verdict('FAIL')],
  ['inconclusive exit without verdict',child(3),null],
  ['timed-out verifier with PASS artifact',child(0,{timedOut:true}),pass],
  ['signaled verifier with PASS artifact',child(null,{signal:'SIGTERM'}),pass],
  ['process error with FAIL artifact',child(1,{error:'EIO'}),verdict('FAIL')],
  ['overflow with PASS artifact',child(0,{outputOverflow:true}),pass],
  ['wrong verifier identity',child(0),{...pass,verifier:'forged'}],
  ['mismatched result and check statuses',child(1),{...pass,result:'FAIL'}],
  ['missing check',child(0),{...pass,requirements:pass.requirements.slice(1)}],
  ['duplicate check',child(0),{...pass,requirements:[...pass.requirements.slice(1),pass.requirements[1]]}],
  ['malformed counts',child(0),{...pass,counts:{...pass.counts,pass:4}}],
]) {
  assert.equal(validateDiagnosticOutcome(ch,v).ok,false,name);
  console.log(`PASS reject ${name}`);
}

// End-to-end process lifecycle and verdict semantics (no browser required).
// Negative results must be processed as legitimate evidence, not infrastructure errors.
import { runManagedDiagnostic } from '../scripts/run-managed-diagnostic.mjs';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const tmp=mkdtempSync(path.join(os.tmpdir(),'diagnostic-contract-'));
try {
  for (const [status,exit] of Object.entries(EXIT_BY_VERDICT)) {
    const file=path.join(tmp,`${status}.json`);
    const result=await runManagedDiagnostic({command:process.execPath,
      args:['-e',`require('fs').writeFileSync(${JSON.stringify(file)},${JSON.stringify(JSON.stringify(verdict(status)))});process.exit(${exit})`],
      cwd:tmp,timeoutMs:3000});
    const captured=JSON.parse(readFileSync(file,'utf8'));
    assert.equal(validateDiagnosticOutcome(result,captured).ok,true,status);
    console.log(`PASS real subprocess exit ${exit} delivers ${status} verdict`);
  }
} finally {rmSync(tmp,{recursive:true,force:true});}
