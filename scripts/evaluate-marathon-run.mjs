#!/usr/bin/env node
/** Independent, read-only (to submission) final verifier for architectures A/B/C/D.
 * No Pi, Gatekeeper, or repair process is started. Runtime failures are separate
 * from negative game verdicts. Run the browser verifier in an OS sandbox for
 * untrusted submissions; Playwright/browser contexts are NOT security boundaries.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, readdir, realpath, lstat, access, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(SCRIPT_DIR, '..');
const VERIFIER = path.join(REPO, 'verifier-v02/verifier/browser-game/verify-v02.mjs');
const EXPECTED_VERSION = '0.2.3';
const REQUIRED_CHECK_IDS = [
  'browser_loads','runtime_clean','interactive_game_starts','visible_3d_scene',
  'move_forward','move_backward','strafe_left','strafe_right','turn_left','turn_right',
  'weapon_fires','enemy_takes_damage','enemy_can_be_defeated','hud_unobstructed',
];
const EXPECTED_IDS = REQUIRED_CHECK_IDS.length;
const TIMEOUT_MS = 120_000;
const VALID_RESULTS = new Set(['PASS', 'FAIL', 'INCONCLUSIVE', 'CONTRACT_FAIL']);

function usage() {
  console.log(`Usage:
  node scripts/evaluate-marathon-run.mjs --run-dir /path/to/baseline-a-run
  node scripts/evaluate-marathon-run.mjs --run-dir /path/to/run --out /path/to/final-evaluation
  node scripts/evaluate-marathon-run.mjs --submission /path/to/game --out /path/to/evaluation [--architecture A|B|C|D]

Options:
  --run-dir DIR       Existing A/B/C/D run directory containing submission/ and execution.json
  --submission DIR    Evaluate an existing fixture/submission without run metadata
  --out DIR           Output directory (default: RUN_DIR/final-evaluation)
  --architecture ID   Optional for standalone --submission; not accepted with --run-dir
  --help              Show this help

Output is create-only. No overwriting previous evaluations. Verifier timeout: 120 seconds.
Exit: 0 PASS, 1 non-PASS game, 2 evaluation/integrity error.`);
}
function parseArgs(args) {
  const o = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') { o.help = true; continue; }
    if (!['--run-dir', '--submission', '--out', '--architecture'].includes(a)) throw new Error(`Unknown argument: ${a}`);
    const v = args[++i];
    if (!v || v.startsWith('--')) throw new Error(`Missing value for ${a}`);
    const k = a.slice(2).replaceAll('-', '_');
    if (o[k] !== undefined) throw new Error(`Duplicate argument: ${a}`);
    o[k] = v;
  }
  if (o.help) return o;
  if (!!o.run_dir === !!o.submission) throw new Error('Provide exactly one of --run-dir or --submission');
  if (o.run_dir && o.architecture) throw new Error('--architecture is derived from execution.json in --run-dir mode');
  if (o.architecture && !['A','B','C','D'].includes(o.architecture)) throw new Error('--architecture must be A, B, C, or D');
  if (o.submission && !o.out) throw new Error('--submission requires --out');
  return o;
}
function isInside(target, parent) {
  const relative = path.relative(parent, target);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}
async function jsonIfExists(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw new Error(`Invalid JSON ${file}: ${e.message}`); }
}
async function digestFile(file) {
  const h = createHash('sha256');
  for await (const buf of createReadStream(file)) h.update(buf);
  return h.digest('hex');
}
async function hashSubmission(dir) {
  const h = createHash('sha256');
  let files = 0, bytes = 0;
  async function walk(current, relative = '') {
    const names = (await readdir(current)).sort();
    for (const name of names) {
      const rel = relative ? `${relative}/${name}` : name;
      const full = path.join(current, name);
      const st = await lstat(full);
      // Never follow a malicious submission symlink into the repository or home dir.
      if (st.isSymbolicLink()) throw new Error(`Symlink in submission not supported: ${rel}`);
      if (st.isDirectory()) { h.update(`D\0${rel}\0`); await walk(full, rel); }
      else if (st.isFile()) { const sha = await digestFile(full); h.update(`F\0${rel}\0${st.size}\0${sha}\0`); files++; bytes += st.size; }
      else throw new Error(`Special file in submission not supported: ${rel}`);
    }
  }
  await walk(dir);
  return { sha256: h.digest('hex'), files, bytes };
}
function gitRevision() {
  const p = spawnSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8', timeout: 3000 });
  return p.status === 0 ? p.stdout.trim() : null;
}
function runVerifier(submission, out) {
  return new Promise((resolve) => {
    const started = Date.now();
    const child = spawn(process.execPath, [VERIFIER, '--submission', submission, '--out', out], {
      cwd: REPO, stdio: ['ignore', 'pipe', 'pipe'], env: process.env,
    });
    let stdout = '', stderr = '', truncated = false, timedOut = false, spawnError = null;
    const append = (key, chunk) => {
      const next = chunk.toString('utf8');
      if (key === 'stdout') { if (stdout.length < 100_000) stdout += next.slice(0,100_000-stdout.length); else truncated = true; }
      else { if (stderr.length < 100_000) stderr += next.slice(0,100_000-stderr.length); else truncated = true; }
    };
    child.stdout.on('data', b => append('stdout', b));
    child.stderr.on('data', b => append('stderr', b));
    child.on('error', e => { spawnError = e.message; });
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, TIMEOUT_MS);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      resolve({ exitCode: code, signal, timedOut, spawnError, durationMs: Date.now()-started, stdout, stderr, logTruncated: truncated });
    });
  });
}
function summarizeVerdict(verdict, processResult) {
  if (!verdict || typeof verdict !== 'object') return { status: 'EVALUATION_ERROR', error: 'Verifier did not produce a readable verdict.json' };
  if (verdict.verifier !== 'browser-game-semantic' || verdict.version !== EXPECTED_VERSION || !VALID_RESULTS.has(verdict.result)) {
    return { status: 'EVALUATION_ERROR', error: 'Verifier result missing required v0.2.3 identity or status' };
  }
  if (!Array.isArray(verdict.requirements) || verdict.requirements.length !== EXPECTED_IDS ||
      verdict.requirements.some((r,i) => r?.id !== REQUIRED_CHECK_IDS[i] || !['PASS','FAIL','INCONCLUSIVE'].includes(r.status))) {
    return { status: 'EVALUATION_ERROR', error: 'Verifier returned unexpected requirement set' };
  }
  if (verdict.result === 'PASS' && verdict.requirements.some(r => r.status !== 'PASS')) {
    return { status: 'EVALUATION_ERROR', error: 'Verifier returned PASS without 14 passing checks' };
  }
  const expectedExit = { PASS:0, FAIL:1, CONTRACT_FAIL:2, INCONCLUSIVE:3 }[verdict.result];
  if (processResult.timedOut || processResult.spawnError || processResult.exitCode !== expectedExit) {
    return { status: 'EVALUATION_ERROR', error: `Verifier process failed or returned unexpected exit code (${processResult.exitCode}; expected ${expectedExit})` };
  }
  return { status: verdict.result, error: null };
}
async function evaluate(args) {
  const runDir = args.run_dir ? await realpath(path.resolve(args.run_dir)) : null;
  const submissionPath = args.submission ? path.resolve(args.submission) : path.join(runDir, 'submission');
  // Missing run workspaces are valid failed-run evidence (NO_SUBMISSION).
  const submission = await realpath(submissionPath).catch(e => { if (e.code === 'ENOENT' && runDir) return submissionPath; throw e; });
  const output = path.resolve(args.out ?? path.join(runDir, 'final-evaluation'));
  if (runDir && !isInside(submission, runDir)) throw new Error('Submission resolves outside its run directory');
  if (isInside(output, submission) || isInside(submission, output)) throw new Error('Evaluation output and submission must be disjoint');
  const vstat = await lstat(submission).catch(e => { if (e.code === 'ENOENT' && runDir) return null; throw e; });
  if (vstat && !vstat.isDirectory()) throw new Error('Submission must be a directory');
  const metadata = runDir ? await jsonIfExists(path.join(runDir, 'execution.json')) : null;
  if (runDir && !metadata) throw new Error('Missing run execution.json; cannot establish architecture and execution context');
  const architecture = runDir ? (metadata.architecture ?? (/^baseline-([abcd])-/.exec(path.basename(runDir))?.[1]?.toUpperCase() ?? null)) : (args.architecture ?? null);
  if (architecture && !['A','B','C','D'].includes(architecture)) throw new Error(`Unexpected architecture: ${architecture}`);
  if (runDir && !architecture) throw new Error('Cannot establish architecture from execution.json or run directory');
  const before = vstat ? await hashSubmission(submission) : null;
  const indexPresent = vstat ? await access(path.join(submission, 'index.html')).then(()=>true,()=>false) : false;
  const startedAt = new Date().toISOString();
  // Atomic create-only reservation: a prior evaluation can never be silently replaced.
  await mkdir(output, { recursive: false });
  const report = {
    schemaVersion: 1, evaluationType: 'independent-final',
    runDirectory: runDir, submission, output, architecture,
    model: metadata?.model ?? null, provider: metadata?.provider ?? null, thinking: metadata?.thinking ?? null,
    originalPromptSha256: metadata?.promptSha256 ?? (typeof metadata?.prompt === 'string' ? createHash('sha256').update(metadata.prompt).digest('hex') : null),
    agentStatus: metadata?.status ?? null,
    agentStartedAt: metadata?.startedAt ?? null,
    agentDurationMs: metadata?.durationMs ?? null,
    agentBudgetMs: metadata?.sharedBudgetMs ?? metadata?.timeoutMs ?? null,
    gitRevision: gitRevision(), verifier: { id:'browser-game-semantic', expectedVersion: EXPECTED_VERSION, script: path.relative(REPO,VERIFIER), scriptSha256: await digestFile(VERIFIER), timeoutMs: TIMEOUT_MS },
    startedAt, endedAt: null, submissionBefore: before, submissionAfter: null,
    submissionUnchanged: null, indexPresent, status: 'EVALUATION_ERROR', verdict: null, counts: null,
    verifierProcess: null, error: null,
    limitations: ['This evaluator does not start or repair coding agents.', 'Browser verifier must run under an external OS sandbox for untrusted code.'],
  };
  let verdict = null;
  try {
    if (!indexPresent) { report.status = 'NO_SUBMISSION'; report.error = 'Missing submission/index.html or submission directory'; }
    else {
      const execResult = await runVerifier(submission, output);
      report.verifierProcess = { ...execResult, stdout: undefined, stderr: undefined };
      await Promise.all([
        writeFile(path.join(output,'verifier-stdout.log'),execResult.stdout),
        writeFile(path.join(output,'verifier-stderr.log'),execResult.stderr),
      ]);
      let parseError = null;
      try { verdict = await jsonIfExists(path.join(output, 'verdict.json')); }
      catch (e) { parseError = e.message; }
      const outcome = summarizeVerdict(verdict, execResult);
      report.status = outcome.status;
      report.error = parseError ?? outcome.error;
      report.verdict = verdict ? { result: verdict.result, version: verdict.version, contract: verdict.contract?.status ?? null, submissionSha256: verdict.submission_sha256 ?? null, diagnostics: verdict.diagnostics ?? null } : null;
      report.counts = verdict?.counts ?? null;
    }
  } catch(e) { report.status = 'EVALUATION_ERROR'; report.error = e.stack || String(e); }
  finally {
    try {
      const after = vstat ? await hashSubmission(submission) : null;
      report.submissionAfter = after;
      report.submissionUnchanged = before?.sha256 === after?.sha256;
      if (!report.submissionUnchanged) { report.status = 'EVALUATION_ERROR'; report.error = 'Submission changed during verification; result invalid'; }
    } catch(e) { report.status = 'EVALUATION_ERROR'; report.error = `Post-verification hash failed: ${e.message}`; }
    report.endedAt = new Date().toISOString();
    await writeFile(path.join(output,'evaluation.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    const summary = `# Independent final evaluation\n\n**Result:** ${report.status}\n\nArchitecture: ${architecture ?? 'unknown'}  \nModel: ${report.model ?? 'unknown'}  \nPrompt SHA-256: ${report.originalPromptSha256 ?? 'unknown'}  \nRun: ${runDir ?? '(standalone submission)'}  \nSubmission SHA-256: ${before?.sha256 ?? 'not available'}  \nSubmission unchanged: ${report.submissionUnchanged}  \nVerifier: ${EXPECTED_VERSION}  \nChecks passed: ${report.counts?.pass ?? 'n/a'}/${EXPECTED_IDS}\n\n${report.error ? `Error: ${report.error}\n\n` : ''}Full evidence: [evaluation.json](evaluation.json), [verdict.json](verdict.json) (if generated).\n\nThe verifier is not a security sandbox; isolate untrusted submissions at OS level.\n`;
    await writeFile(path.join(output,'summary.md'),summary,{flag:'wx'});
  }
  return { report, output };
}
async function main() {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) return usage();
    const {report,output} = await evaluate(args);
    console.log(`Final evaluation: ${report.status}; ${report.counts?.pass ?? '?'}/${EXPECTED_IDS} PASS; unchanged=${report.submissionUnchanged}; evidence=${path.join(output,'evaluation.json')}`);
    process.exitCode = report.status === 'PASS' ? 0 : ['EVALUATION_ERROR'].includes(report.status) ? 2 : 1;
  } catch(e) { console.error(`EVALUATION ERROR: ${e.message}`); process.exitCode=2; }
}
await main();
