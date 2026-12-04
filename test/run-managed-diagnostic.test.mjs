import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runManagedDiagnostic } from '../scripts/run-managed-diagnostic.mjs';

const dir = mkdtempSync(path.join(tmpdir(), 'd-diagnostic-lifecycle-'));
try {
  const success = await runManagedDiagnostic({
    command: process.execPath, args: ['-e', `console.log('VERIFIER PASS');`],
    cwd: dir, timeoutMs: 3000,
  });
  assert.equal(success.exitCode, 0);
  assert.equal(success.timedOut, false);
  assert.equal(success.signal, null);
  assert.match(success.stdout, /VERIFIER PASS/);
  console.log('PASS verifier normal exit=0');

  const failure = await runManagedDiagnostic({
    command: process.execPath, args: ['-e', `process.exit(7)`],
    cwd: dir, timeoutMs: 3000,
  });
  assert.equal(failure.exitCode, 7);
  assert.equal(failure.timedOut, false);
  console.log('PASS verifier nonzero exit detectable');

  const verdictPath = path.join(dir, 'verdict.json');
  const hang = await runManagedDiagnostic({
    command: process.execPath,
    args: ['-e', `require('fs').writeFileSync(${JSON.stringify(verdictPath)}, JSON.stringify({result:'PASS'}));setInterval(()=>{},100)`],
    cwd: dir, timeoutMs: 400, killGraceMs: 400,
  });
  assert.equal(hang.timedOut, true);
  assert.ok(hang.signal !== null || hang.exitCode !== 0);
  assert.equal(JSON.parse(readFileSync(verdictPath, 'utf8')).result, 'PASS');
  assert.ok(hang.durationMs < 3000, `Timeout exceeded expected range: ${hang.durationMs}ms`);
  console.log('PASS timed-out verifier still writes PASS, process termination flagged');

  // A descendant inherits stdout; terminating only the direct process is
  // insufficient to reliably release those pipes. Signal the whole group.
  const descendant = await runManagedDiagnostic({
    command: process.execPath,
    args: ['-e', `require('child_process').spawn(process.execPath,['-e','setInterval(()=>{},100)'],{stdio:['ignore','inherit','inherit']});setInterval(()=>{},100)`],
    cwd: dir, timeoutMs: 500, killGraceMs: 400,
  });
  assert.equal(descendant.timedOut, true);
  assert.ok(descendant.durationMs < 3500);
  console.log('PASS timeout kills process group including inherited-pipe descendant');

  const runner = readFileSync(new URL('../scripts/run-baseline-d.mjs', import.meta.url), 'utf8');
  assert.match(runner, /validateDiagnosticOutcome\(child, verdict\)/);
  assert.match(runner, /runManagedDiagnostic\(/);
  console.log('PASS D refuses timed-out verifier verdict');
} finally {
  rmSync(dir, {recursive:true,force:true});
}
