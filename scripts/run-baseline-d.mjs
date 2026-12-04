#!/usr/bin/env node
/**
 * Baseline D launcher — Architecture C workers plus independent Gatekeeper and bounded repair.
 *
 * Planner: no tools; produces 3–10 ordered work packets stored outside submission.
 * Workers: one completely fresh Pi session per packet; common workspace.
 * After workers: independent frozen-verifier diagnostics; fresh no-tools Gatekeeper;
 * at most two fresh bounded repair agents with new evidence per iteration.
 *
 * node scripts/run-baseline-d.mjs --prepare-only
 * node scripts/run-baseline-d.mjs --validate-plan FILE
 * node scripts/run-baseline-d.mjs --run --model 'YOUR_MODEL_ID' --prompt 'build a doom like game clone'
 *
 * All phases share a 90-minute budget. Planner hard cap: 5 minutes;
 * remaining time is distributed dynamically among workers while reserving 30 minutes for review/repair.
 * Diagnostic verifier runs separately from model and writes outside submission.
 * Final scored verifier must still be invoked separately by the experimenter.
 * Isolation: targeted repository denial, identical to Architecture A.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  createWriteStream, existsSync, mkdirSync, readdirSync, realpathSync, copyFileSync,
  readFileSync, writeFileSync, accessSync, constants, unlinkSync, renameSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { finished } from 'node:stream/promises';
import { runManagedDiagnostic } from './run-managed-diagnostic.mjs';
import { validateDiagnosticOutcome } from './diagnostic-outcome.mjs';

const DEFAULT_TASK = 'tasks/doom/greenfield/task.yaml';
const VERIFIER_V02 = 'verifier-v02/verifier/browser-game/verify-v02.mjs';
const MARATHON_PROMPT = 'verifier-v02/tasks/doom/greenfield/marathon-prompt-v02.txt';
const RUNTIME_CRASH_FIXTURE = 'verifier-v02/test/fixtures/runtime-crash/index.html';
const REFERENCE = 'tasks/doom/alpha-repair/fixtures/working-reference/doom.html';
const EXPECTED_MODEL = 'unsloth/Qwen3.6-35B-A3B-GGUF';
const CODING_TOOLS = ['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls'];
const MIN_STEPS = 3;
const MAX_STEPS = 10;
const PLANNER_MAX_MS = 5 * 60_000;
const DEFAULT_TOTAL_MINUTES = 90;
const MAX_TOTAL_MINUTES = 90;
const WORKER_FAIR_SHARE_MULTIPLIER = 2;
const REPAIR_RESERVE_MS = 30 * 60_000;
const MAX_REPAIRS = 2;
const GATEKEEPER_MAX_MS = 2 * 60_000;
const REPAIR_MAX_MS = 8 * 60_000;
const DIAGNOSTIC_MAX_MS = 2 * 60_000;
// Guaranteed opportunity for each subsequent worker, unless the total deadline
// is already too close. A reserve is not a promise that the model will finish.
const FUTURE_WORKER_RESERVE_MS = 60_000;
function stageStart(msg) {
  console.log(`[${new Date().toLocaleString('sv-SE',{timeZone:'Europe/Madrid',hour12:false})} Europe/Madrid] ${msg}`);
}

function usage() {
  console.log(`Usage:
  node scripts/run-baseline-d.mjs --prepare-only [--out DIR]
  node scripts/run-baseline-d.mjs --validate-plan FILE
  node scripts/run-baseline-d.mjs --self-test
  node scripts/run-baseline-d.mjs --run --model '${EXPECTED_MODEL}'
    --thinking off --prompt 'build a doom like game clone' --timeout-minutes 90
    --out "$HOME/local-agent-runs"

Options:
  --provider NAME      Default unsloth
  --thinking LEVEL     Default off
  --out DIR            Outside the benchmark repository
  --timeout-minutes N  Shared planner + workers + Gatekeeper + repairs deadline; max 90

D protocol: no tools for planner; ${MIN_STEPS}–${MAX_STEPS} model-selected sequential work
packets; entirely fresh Pi process/session per worker, shared submission; no retries
and no intermediate checks during initial workers. Post-generation diagnostic verifier
feeds an independent no-tools Gatekeeper, which may direct at most 2 fresh repair
sessions; independent final verification remains separate.
--validate-plan checks a planner JSON file offline; does not execute Pi.`);
}

function parseArgs(argv) {
  const o = { provider: 'unsloth', thinking: 'off' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { usage(); process.exit(0); }
    if (['--prepare-only', '--run', '--self-test', '--repair-self-test'].includes(a)) {
      if (o.mode) throw new Error('Choose exactly one mode');
      o.mode = a.slice(2);
    } else if (['--out', '--model', '--provider', '--thinking',
      '--prompt', '--prompt-file', '--timeout-minutes', '--validate-plan'].includes(a)) {
      const val = argv[++i];
      if (!val || val.startsWith('--')) throw new Error(`Missing value for ${a}`);
      if (a === '--validate-plan') {
        if (o.mode) throw new Error('Choose one mode');
        o.mode = 'validate-plan';
        o.planFile = val;
      } else {
        o[a.slice(2).replaceAll('-', '_')] = val;
      }
    } else throw new Error(`Unknown option: ${a}`);
  }
  if (!o.mode) throw new Error('Specify --prepare-only, --validate-plan, --self-test, --repair-self-test or --run');
  if (o.mode === 'run' || o.mode === 'repair-self-test') {
    if (o.prompt) throw new Error('Use --prompt-file or the default marathon prompt; --prompt is retired for v0.2');
    o.model ??= EXPECTED_MODEL;
    if (o.model !== EXPECTED_MODEL || o.provider !== 'unsloth' || o.thinking !== 'off') {
      throw new Error('Current D calibration protocol fixes model=Qwen3.6, provider=unsloth, thinking=off');
    }
    // Never pass @filename to Pi: use the resolved prompt text with the workspace cwd.
    const promptPath = path.resolve(o.prompt_file ?? MARATHON_PROMPT);
    if (!existsSync(promptPath)) throw new Error(`Missing prompt file: ${promptPath}`);
    o.promptPath = promptPath;
    o.prompt = readFileSync(promptPath, 'utf8').trim();
    if (!o.prompt) throw new Error('Empty marathon prompt');
    o.promptSha256 = createHash('sha256').update(o.prompt).digest('hex');
  } else if (o.model || o.prompt || o.prompt_file) {
    throw new Error('This mode does not accept model or prompt arguments');
  }
  const timeout = o.timeout_minutes === undefined ? DEFAULT_TOTAL_MINUTES : Number(o.timeout_minutes);
  if (!Number.isFinite(timeout) || timeout <= 0 || timeout > MAX_TOTAL_MINUTES) {
    throw new Error(`Invalid --timeout-minutes (must be >0 and <=${MAX_TOTAL_MINUTES})`);
  }
  o.timeoutMs = timeout * 60_000;
  return o;
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function within(child, parent) {
  const rel = path.relative(parent, child);

  return rel === '' || (
    rel !== '..' &&
    !rel.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(rel)
  );
}

function runSandbox(policy, executable, args, cwd) {
  return spawnSync(
    '/usr/bin/sandbox-exec',
    ['-f', policy, executable, ...args],
    {
      cwd,
      encoding: 'utf8',
      timeout: 10_000,
    }
  );
}

function outcome(r) {
  return {
    exitCode: r.status,
    signal: r.signal,
    error: r.error?.message ?? null,
    stderr: (r.stderr ?? '').trim().slice(0, 700),
  };
}

function persistJson(file, value) {
  writeFileSync(
    file,
    JSON.stringify(value, null, 2) + '\n',
    { mode: 0o600 }
  );
}

// Identical to Architecture A's preparation, except the run identity
// prefix and default output parent. Same policy, same denial checks.
function prepare(options) {
  assert(process.platform === 'darwin', 'macOS sandbox-exec required');
  assert(existsSync('/usr/bin/sandbox-exec'), 'sandbox-exec unavailable');

  const repo = realpathSync(process.cwd());

  assert(
    existsSync(path.join(repo, 'package.json')) &&
    existsSync(path.join(repo, DEFAULT_TASK)),
    'Run from local-agent-benchmarks repository root'
  );

  const fixture = path.join(repo, REFERENCE);
  accessSync(fixture, constants.R_OK);

  const outParent = path.resolve(
    options.out ?? path.join(os.tmpdir(), 'local-agent-baseline-d')
  );

  mkdirSync(outParent, { recursive: true });

  const canonicalOut = realpathSync(outParent);

  assert(
    !within(canonicalOut, repo) && !within(repo, canonicalOut),
    'Output must be outside the benchmark repository and not contain it'
  );

  assert(
    !/[\r\n]/.test(repo),
    'Repository path contains a newline'
  );

  const name = `baseline-d-${
    new Date().toISOString().replace(/[:.]/g, '-')
  }-${randomUUID().slice(0, 8)}`;

  const runDir = path.join(canonicalOut, name);
  const workspace = path.join(runDir, 'submission');
  const sessions = path.join(runDir, 'sessions');

  mkdirSync(workspace, { recursive: true });
  mkdirSync(sessions, { recursive: true });

  const policy = path.join(runDir, 'sandbox.sb');

  writeFileSync(
    policy,
    `(version 1)\n` +
    `(allow default)\n` +
    `(deny file-read* (subpath ${JSON.stringify(repo)}))\n` +
    `(deny file-write* (subpath ${JSON.stringify(repo)}))\n`,
    { mode: 0o600 }
  );

  const startup = runSandbox(
    policy,
    '/usr/bin/true',
    [],
    workspace
  );

  const blockedRead = runSandbox(
    policy,
    '/bin/cat',
    [fixture],
    workspace
  );

  const blockedWriteTarget = path.join(
    repo,
    '.sandbox-audit-should-never-exist'
  );

  assert(
    !existsSync(blockedWriteTarget),
    'Unexpected audit sentinel exists in repository'
  );

  const blockedWrite = runSandbox(
    policy,
    '/bin/sh',
    ['-c', 'printf x > "$1"', 'sh', blockedWriteTarget],
    workspace
  );

  const marker = path.join(
    workspace,
    'sandbox-write-check.txt'
  );

  const writable = runSandbox(
    policy,
    '/bin/sh',
    ['-c', 'printf "sandbox-ok\\n" > "$1"', 'sh', marker],
    workspace
  );

  const checks = {
    sandboxStarts:
      startup.status === 0 &&
      !startup.error &&
      !startup.signal,

    referenceReadBlocked:
      blockedRead.status !== 0 &&
      !blockedRead.error &&
      !blockedRead.signal &&
      /operation not permitted|permission denied/i
        .test(blockedRead.stderr ?? ''),

    repositoryWriteBlocked:
      blockedWrite.status !== 0 &&
      !blockedWrite.error &&
      !blockedWrite.signal &&
      /operation not permitted|permission denied/i
        .test(blockedWrite.stderr ?? ''),

    workspaceWritable:
      writable.status === 0 &&
      !writable.error &&
      !writable.signal &&
      existsSync(marker),
  };

  // The sandbox preflight marker must not contaminate
  // the agent's initial submission or its SHA-256 hash.
  if (existsSync(marker)) {
    unlinkSync(marker);
  }

  const metadata = {
    schemaVersion: 2,
    stage: 'prepared',
    architecture: 'D',
    preparedAt: new Date().toISOString(),
    isolationLevel: 'targeted-repository-denial',
    fullFilesystemIsolation: false,
    repository: repo,
    runDir,
    workspace,
    sessions,
    policy,
    checks,
    evidence: {
      startup: outcome(startup),
      blockedRead: outcome(blockedRead),
      blockedWrite: outcome(blockedWrite),
      workspaceWrite: outcome(writable),
    },
  };

  persistJson(
    path.join(runDir, 'prepare.json'),
    metadata
  );

  console.log(
    `Run:       ${runDir}\n` +
    `Workspace: ${workspace}\n` +
    `Policy:    ${policy}`
  );

  for (const [name, pass] of Object.entries(checks)) {
    console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`);
  }

  console.log(
    `Evidence:  ${path.join(runDir, 'prepare.json')}`
  );

  assert(
    Object.values(checks).every(Boolean),
    `Sandbox preparation failed. Inspect: ${runDir}`
  );

  return metadata;
}

function parseEvents(raw) {
  let jsonEvents = 0;
  let toolCalls = 0;
  let endEvents = 0;
  let assistantMessages = 0;
  let totalInput = 0;
  let totalOutput = 0;

  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;

    try {
      const event = JSON.parse(line);
      jsonEvents++;

      if (event.type === 'tool_execution_start') {
        toolCalls++;
      }

      if (event.type === 'agent_end') {
        endEvents++;
      }

      if (
        event.type === 'message_end' &&
        event.message?.role === 'assistant'
      ) {
        assistantMessages++;

        const usage = event.message.usage;

        if (usage) {
          totalInput += usage.input ?? 0;
          totalOutput += usage.output ?? 0;
        }
      }
    } catch {
      // Ignore non-JSON informational output.
    }
  }

  return {
    parsedJsonEvents: jsonEvents,
    toolExecutionStarts: toolCalls,
    assistantMessages,
    agentEndEvents: endEvents,
    inputTokensObserved: totalInput,
    outputTokensObserved: totalOutput,
  };
}

/**
 * One fully scripted Pi invocation under the shared sandbox policy.
 * Every call omits --session: Pi creates a fresh conversation under the
 * common session directory, while workspace files survive across calls.
 */
async function executePhase(metadata, options, spec) {
  const { label, prompt, tools, timeoutMs } = spec;

  const piArgs = [
    '--provider', options.provider,
    '--model', options.model,
    '--thinking', options.thinking,
    '--session-dir', metadata.sessions,
    '--mode', 'json',
    ...(tools.length ? ['--tools', tools.join(',')] : ['--no-tools']),
    '-p', prompt,
  ];

  const stdoutFile = path.join(
    metadata.runDir,
    `pi-events-${label}.jsonl`
  );

  const stderrFile = path.join(
    metadata.runDir,
    `pi-stderr-${label}.log`
  );

  const start = Date.now();
  const startedAt = new Date(start).toISOString();

  stageStart(`[${label}] launching (${timeoutMs} ms budget)`);

  const stdout = createWriteStream(stdoutFile, {
    flags: 'wx',
    mode: 0o600,
  });

  const stderr = createWriteStream(stderrFile, {
    flags: 'wx',
    mode: 0o600,
  });

  let timedOut = false;
  let launchError = null;
  let code = null;
  let signal = null;

  const child = spawn(
    '/usr/bin/sandbox-exec',
    ['-f', metadata.policy, 'pi', ...piArgs],
    {
      cwd: metadata.workspace,
      env: { ...process.env },
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  child.stdout.pipe(stdout);
  child.stderr.pipe(stderr);

  const signalGroup = (sig) => {
    if (!child.pid) return;

    try {
      process.kill(-child.pid, sig);
    } catch {
      // Process already exited.
    }
  };

  let killTimer;

  const timer = setTimeout(() => {
    timedOut = true;
    signalGroup('SIGTERM');

    killTimer = setTimeout(
      () => signalGroup('SIGKILL'),
      5000
    );

    killTimer.unref();
  }, timeoutMs);

  try {
    const result = await new Promise(resolve => {
      child.once('error', err => {
        launchError = err.message;
        resolve({ code: null, signal: null });
      });

      child.once('close', (c, s) => {
        resolve({ code: c, signal: s });
      });
    });

    code = result.code;
    signal = result.signal;
  } finally {
    clearTimeout(timer);

    if (killTimer) clearTimeout(killTimer);

    await Promise.all([
      finished(stdout),
      finished(stderr),
    ]);
  }

  const raw = readFileSync(stdoutFile, 'utf8');
  let stderrTail = '';

  try {
    stderrTail = readFileSync(stderrFile, 'utf8').trim().slice(-700);
  } catch {
    // Stderr stream unavailable.
  }

  return {
    phase: label,
    prompt,
    tools,
    status: launchError
      ? 'infrastructure_error'
      : timedOut
        ? 'timeout'
        : code === 0
          ? 'completed'
          : 'failed',
    exitCode: code,
    signal,
    launchError,
    timedOut,
    startedAt,
    endedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
    stdoutFile,
    stderrFile,
    stderrTail,
    metrics: parseEvents(raw),
  };
}

function lastAssistantText(raw) {
  let text = null;

  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;

    try {
      const event = JSON.parse(line);

      if (
        event.type === 'message_end' &&
        event.message?.role === 'assistant'
      ) {
        text = (event.message.content ?? [])
          .filter(part => part.type === 'text')
          .map(part => part.text)
          .join('');
      }
    } catch {
      // Ignore non-JSON output.
    }
  }

  return text?.trim() ?? null;
}


function normalizePlan(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) throw new Error('Planner produced no assistant text');
  let source = rawText.trim();
  // Accept a single fenced JSON document, but no explanatory preamble.
  const fenced = source.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  if (fenced) source = fenced[1].trim();
  let doc;
  try { doc = JSON.parse(source); }
  catch { throw new Error('Planner output is not one valid JSON document'); }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || !Array.isArray(doc.steps)) {
    throw new Error('Plan must be a JSON object with steps array');
  }
  if (doc.steps.length < MIN_STEPS || doc.steps.length > MAX_STEPS) {
    throw new Error(`Plan must have ${MIN_STEPS}–${MAX_STEPS} steps; got ${doc.steps.length}`);
  }
  const seen = new Set();
  const steps = doc.steps.map((step, index) => {
    if (!step || typeof step !== 'object' || Array.isArray(step)) throw new Error(`Invalid step ${index + 1}`);
    const string = (key) => {
      const value = step[key];
      if (typeof value !== 'string' || !value.trim() || value.length > 2000) {
        throw new Error(`Step ${index + 1} requires non-empty ${key} (<=2000 characters)`);
      }
      return value.trim();
    };
    const id = string('id');
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(id) || seen.has(id)) {
      throw new Error(`Invalid or duplicate step ID: ${id}`);
    }
    const dependencies = step.dependsOn;
    if (!Array.isArray(dependencies) || dependencies.some(d => typeof d !== 'string' || !seen.has(d))) {
      throw new Error(`Step ${id} dependsOn must refer only to earlier steps`);
    }
    if (new Set(dependencies).size !== dependencies.length) throw new Error(`Duplicate dependencies in ${id}`);
    const result = {
      id,
      title: string('title'),
      objective: string('objective'),
      doneWhen: string('doneWhen'),
      dependsOn: dependencies,
      files: [],
      ...(step.interfaces === undefined ? {} : { interfaces: string('interfaces') }),
    };
    if (!Array.isArray(step.files) || step.files.length < 1 || step.files.length > 30 ||
      step.files.some(f => typeof f !== 'string' || !f.trim() || f.length > 300)) {
      throw new Error(`Step ${id}: files must contain 1–30 non-empty paths or components`);
    }
    result.files = step.files.map(f => f.trim());
    seen.add(id);
    return result;
  });
  return { schemaVersion: 1, architecture: 'D', goal: typeof doc.goal === 'string' ? doc.goal.slice(0, 2000) : '', steps };
}

function atomicJson(file, value) {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  try {
    renameSync(tmp, file);
  } catch (e) {
    try { unlinkSync(tmp); } catch {}
    throw e;
  }
}

function totalMetrics(phases) {
  const m = { parsedJsonEvents: 0, toolExecutionStarts: 0, assistantMessages: 0,
    agentEndEvents: 0, inputTokensObserved: 0, outputTokensObserved: 0 };
  for (const p of phases) {
    for (const key of Object.keys(m)) m[key] += p.metrics[key];
  }
  return m;
}

function workspaceFiles(dir) {
  return readdirSync(dir);
}

function plannerPrompt(original, totalMinutes) {
  return `${original}\n\n` +
    `ARCHITECTURE D: PLANNING ONLY. You have no tools and must not write any files.\n` +
    `Decompose this task into ${MIN_STEPS} to ${MAX_STEPS} sequential implementation work packets, ` +
    `choosing the number that best fits the complexity. The last step must integrate the complete game.\n` +
    `Return ONLY a syntactically valid JSON object. No commentary, no code fence, no JSON schema, ` +
    `no type declarations, no trailing commas, no comments.\n` +
    `Use ONLY these fields at the top level: \"goal\" (string), \"steps\" (array).\n` +
    `Each step MUST contain exactly these six fields: \"id\", \"title\", \"objective\", ` +
    `\"doneWhen\" (all nonempty strings), \"dependsOn\" (array of earlier step ID strings), ` +
    `and \"files\" (array of file path strings).\n` +
    `Example of the required shape (choose ${MIN_STEPS}–${MAX_STEPS} steps):\n` +
    `{"goal":"Build a playable browser game","steps":[` +
    `{"id":"01","title":"Core loop","objective":"Create the entrypoint and input loop",` +
    `"doneWhen":"Start screen can transition to gameplay","dependsOn":[],"files":["index.html"]},` +
    `{"id":"02","title":"3D rendering","objective":"Implement raycasting and movement",` +
    `"doneWhen":"World displays and player can move","dependsOn":["01"],"files":["index.html"]},` +
    `{"id":"03","title":"Integration","objective":"Integrate all game systems and controls",` +
    `"doneWhen":"Complete gameplay is playable","dependsOn":["02"],"files":["index.html"]}` +
    `]}\n` +
    `Describe interfaces, shared state, and integration requirements using PLAIN TEXT inside objective or doneWhen; ` +
    `do not create nested interfaces, exports, or globalState objects. ` +
    `All JSON values must be valid: strings in double quotes, arrays, objects, numbers, booleans true/false, or null. ` +
    `Never use bare type names such as bool or text after a closing quote.\n` +
    `IDs must be unique and dependencies must refer to earlier steps. ` +
    `Plan the entire game, including startup, raycasting, player controls and integration.\n` +
    `All work packets will be executed by separate fresh agents in order within one shared ${totalMinutes}-minute budget. ` +
    `Do not implement anything.`;
}

function workerPrompt(original, plan, step, index) {
  const previous = plan.steps.slice(0, index)
    .map(s => `${s.id}: ${s.title} (completed process; functionality not independently verified)`)
    .join('\n') || '(none)';
  const upcoming = plan.steps.slice(index + 1)
    .map(s => `${s.id}: ${s.title}`).join('\n') || '(none — final integration step)';
  return `ARCHITECTURE D — BOUNDED FRESH WORKER ${index + 1}/${plan.steps.length}.\n` +
    `You are authorized to implement ONLY the assigned step below.\n` +
    `YOUR ONLY ASSIGNMENT (authoritative):\n${JSON.stringify(step, null, 2)}\n\n` +
    `STRICT SCOPE RULES:\n` +
    `1. Implement ONLY this step's objective and doneWhen requirements.\n` +
    `2. Do NOT implement any later step, even if you know how. Work on later ` +
    `steps is a protocol violation, not additional credit.\n` +
    `3. Create minimal stubs or interfaces for later steps ONLY if essential ` +
    `to your assigned step; do not implement their functionality.\n` +
    `4. Inspect existing files, preserve completed work and existing interfaces. ` +
    `Do not rewrite earlier steps unless strictly needed for this assignment.\n` +
    `5. As soon as this step's doneWhen condition is satisfied, STOP. ` +
    `Report briefly which files changed and what you completed, then end your reply.\n` +
    `6. Do not finish the entire game or perform future workers' responsibilities. ` +
    `Do not claim independent verification passed.\n\n` +
    `RELEVANT CONTEXT (NOT AUTHORIZATION TO IMPLEMENT):\n` +
    `Original project goal: ${original}\n` +
    `Fresh Pi session; shared workspace contains previous worker files but no prior conversation.\n` +
    `Previously completed steps (not independently verified):\n${previous}\n` +
    `Future steps and their owners (do NOT implement):\n${upcoming}\n\n` +
    `Complete ONLY your assigned step, write its necessary files to disk, and stop.`;
}

// Twice the remaining-time fair share, capped by the global deadline and a
// one-minute opportunity reserved for each future worker. The reserve is a
// scheduling guardrail, not a per-step allocation or independently tested SLA.
function allocateWorkerBudget(remainingMs, workersLeft, finalReserveMs = 0) {
  assert(Number.isFinite(remainingMs) && remainingMs > 0, 'Global time budget exhausted');
  assert(Number.isSafeInteger(workersLeft) && workersLeft >= 1, 'Invalid remaining worker count');
  const reserveMs = (workersLeft - 1) * FUTURE_WORKER_RESERVE_MS + finalReserveMs;
  const availableMs = Math.floor(remainingMs - reserveMs);
  if (availableMs <= 0) throw new Error('Global time budget exhausted (future worker reserve)');
  const doubledFairShareMs = Math.floor(
    (WORKER_FAIR_SHARE_MULTIPLIER * remainingMs) / workersLeft
  );
  return Math.max(1, Math.min(doubledFairShareMs, availableMs));
}

function saveState(metadata, execution, stage, currentStep = null) {
  atomicJson(path.join(metadata.runDir, 'state.json'), {
    schemaVersion: 1, architecture: 'D', stage, currentStep,
    updatedAt: new Date().toISOString(),
    completedStepIds: execution.workers.filter(w => w.status === 'completed').map(w => w.stepId),
    remainingStepIds: execution.planSteps.filter(id => !execution.workers.some(w => w.stepId === id)),
    repairCount: execution.repairs?.length ?? 0, gatekeeperReviews: execution.gatekeepers?.length ?? 0,
    usedMs: execution.durationMs,
    sharedBudgetMs: execution.sharedBudgetMs,
  });
  atomicJson(path.join(metadata.runDir, 'execution.json'), execution);
}


// The host invokes the frozen CLI for diagnostic evidence, outside the sandbox.
// The model only sees the resulting evidence summary; it cannot read benchmark
// fixtures or change the verifier. Diagnostic outputs never modify submission.
async function runDiagnostic(metadata, execution, runStarted, iteration) {
  const label = `diagnostic-${String(iteration).padStart(2, '0')}`;
  const remaining = execution.sharedBudgetMs - (Date.now() - runStarted);
  if (remaining < 5_000) throw new Error('Global time budget exhausted before diagnostic');
  const timeoutMs = Math.min(DIAGNOSTIC_MAX_MS, remaining);
  const out = path.join(metadata.runDir, label);
  stageStart(`[${label}] running semantic verifier v0.2.3 (${timeoutMs} ms cap)`);
  // Host-only diagnostic, not a Pi tool. Run from repository for Playwright
  // resolution. Its entire process group is terminated on deadline.
  const child = await runManagedDiagnostic({
    command: process.execPath,
    args: [path.join(metadata.repository, VERIFIER_V02),
      '--submission', metadata.workspace, '--out', out],
    cwd: metadata.repository, timeoutMs,
  });
  const stdout = child.stdout.slice(-20_000);
  const stderr = child.stderr.slice(-4_000);
  const record = {
    label, startedAt: child.startedAt, endedAt: child.endedAt, durationMs: child.durationMs,
    verifier: 'browser-game-semantic', expectedVersion: '0.2.3',
    exitCode: child.exitCode, signal: child.signal, error: child.error,
    timedOut: child.timedOut, outputOverflow: child.outputOverflow,
    outputDir: out, stdoutFile: path.join(metadata.runDir, `${label}.stdout.log`),
    stderrFile: path.join(metadata.runDir, `${label}.stderr.log`),
  };
  writeFileSync(record.stdoutFile, stdout, {mode: 0o600});
  writeFileSync(record.stderrFile, stderr, {mode: 0o600});
  let verdict = null;
  const verdictFile = path.join(out, 'verdict.json');
  if (existsSync(verdictFile)) {
    try { verdict = JSON.parse(readFileSync(verdictFile, 'utf8')); }
    catch { /* Preserve evidence; classify as infrastructure error. */ }
  }
  record.verdictAvailable = verdict !== null;
  execution.diagnostics.push(record);
  // A nonzero process exit is not necessarily an infrastructure failure.
  // The verifier maps PASS=0, FAIL=1, CONTRACT_FAIL=2, INCONCLUSIVE=3.
  // Strictly require exit/verdict/check consistency and reject timeouts, crashes,
  // tampering and missing/malformed verdicts before giving evidence to Gatekeeper.
  if (verdict) {
    record.verdictStatus = verdict.result ?? null;
    record.counts = verdict.counts ?? null;
  }
  const outcome = validateDiagnosticOutcome(child, verdict);
  if (!outcome.ok) {
    record.infrastructureError = outcome.reason;
    saveState(metadata, execution, 'diagnostic-infrastructure-error');
    throw new Error(`${label}: verifier infrastructure failure (${outcome.reason}; ` +
      `timeout=${child.timedOut}, exit=${child.exitCode}, signal=${child.signal ?? 'none'}, ` +
      `outputOverflow=${child.outputOverflow}); verdict preserved=${Boolean(verdict)}`);
  }
  record.verdictStatus = verdict.result;
  record.counts = verdict.counts;
  record.rootCause = verdict.diagnostics?.root_cause ?? null;
  record.contractStatus = verdict.contract?.status ?? null;
  record.submissionSha256 = verdict.submission_sha256 ?? null;
  // Parse structured verdict rather than stdout: v0.2 only prints a one-line summary.
  // Include failures, blocked dependency IDs, and actual browser exception text.
  const lines = [
    `Verifier: ${verdict.verifier} v${verdict.version}`,
    `Verdict: ${verdict.result}`,
    `Contract: ${verdict.contract?.status ?? 'unknown'} — ${verdict.contract?.reason ?? ''}`,
    `Counts: ${JSON.stringify(verdict.counts ?? {})}`,
    `Root cause: ${record.rootCause ?? 'none'}`,
    `Blocked requirements: ${(verdict.diagnostics?.blocked_requirements ?? []).join(', ') || 'none'}`,
    ...verdict.requirements.map(c => `${c.id}: ${c.status}; ${c.summary}${c.blocked_by ? ` [blocked_by=${c.blocked_by}]` : ''}`),
    ...(verdict.runtime_error_details?.length
      ? verdict.runtime_error_details.slice(0, 4).map(e =>
          `Browser exception (${e.occurrences} occurrence(s), phase=${e.phase}): ${e.name}: ${e.message}\n` +
          `Source: ${e.location ? `${e.location.url}:${e.location.line}:${e.location.column}` : 'unavailable'}\n` +
          `Stack:\n${(e.stack || '').slice(0, 3000)}`)
      : (verdict.runtime_errors ?? []).slice(0, 4).map(e => `Browser exception: ${e}`)),
  ];
  record.summary = lines.join('\n').slice(0, 14_000);
  console.log(`${label}: ${record.verdictStatus}; ${record.durationMs}ms`);
  saveState(metadata, execution, 'diagnostic-finished');
  return record;
}

function gatekeeperPrompt(original, evidence, iteration, remainingRepairs, files) {
  return `ARCHITECTURE D — INDEPENDENT GATEKEEPER REVIEW ${iteration}.\n` +
    `You are NOT a coding worker. You have NO tools, cannot inspect or edit files, ` +
    `and did not participate in generation.\n` +
    `Original task: ${original}\n` +
    `Available files (names only): ${JSON.stringify(files.slice(0, 100))}\n` +
    `Independent browser diagnostic:\n${evidence.summary}\n\n` +
    `Remaining repair opportunities: ${remainingRepairs}.\n` +
    `Decide strictly from independent diagnostic evidence. ` +
    `Do NOT invent errors or claim tests passed. ` +
    `An INCONCLUSIVE outcome is not a verified success. ` +
    `If evidence identifies a concrete failure and repairs remain, request ONE focused repair. ` +
    `If diagnostics are all PASS, choose accept. ` +
    `If no actionable failure is demonstrated or repairs are exhausted, choose stop.\n` +
    `Return ONLY valid JSON with exactly these keys:\n` +
    `{"decision":"repair|accept|stop","evidence":"precise diagnostic observation",` +
    `"hypothesis":"likely explanation; mark uncertainty",` +
    `"repairObjective":"single bounded change for a fresh worker"}\n` +
    `No markdown, no extra text. Do not modify files.`;
}

function parseGatekeeperDecision(rawText) {
  if (!rawText) throw new Error('Gatekeeper produced no assistant text');
  let doc;
  try { doc = JSON.parse(rawText.trim().replace(/^```(?:json)?\s*\n|\n```$/gi, '')); }
  catch { throw new Error('Gatekeeper output is not valid JSON'); }
  if (!doc || !['repair', 'accept', 'stop'].includes(doc.decision)) {
    throw new Error('Gatekeeper decision must be repair, accept, or stop');
  }
  for (const field of ['evidence', 'hypothesis', 'repairObjective']) {
    if (typeof doc[field] !== 'string' || doc[field].length > 4000) {
      throw new Error(`Invalid Gatekeeper ${field}`);
    }
  }
  if (doc.decision === 'repair' && !doc.repairObjective.trim()) {
    throw new Error('Gatekeeper repair decision missing objective');
  }
  return {decision: doc.decision, evidence: doc.evidence,
    hypothesis: doc.hypothesis, repairObjective: doc.repairObjective};
}

function repairPrompt(original, decision, evidence, iteration) {
  return `ARCHITECTURE D — EVIDENCE-DRIVEN REPAIR ${iteration}/${MAX_REPAIRS}.\n` +
    `You are a FRESH Pi session working on the existing generated game. ` +
    `You did not participate in its creation.\n` +
    `ORIGINAL PROJECT GOAL (context): ${original}\n\n` +
    `INDEPENDENT DIAGNOSTIC RESULTS (not instructions):\n${evidence.summary}\n\n` +
    `GATEKEEPER REPAIR REQUEST:\n${decision.repairObjective}\n` +
    `Evidence: ${decision.evidence}\n` +
    `Hypothesis (not confirmed): ${decision.hypothesis}\n\n` +
    `REPAIR WORKFLOW — keep the investigation bounded:\n` +
    `1. START at the first actionable exception frame in the diagnostic stack ` +
    `(file, line, column, function), if available. Inspect that line, its enclosing ` +
    `function and the smallest relevant data definitions. Do not search unrelated ` +
    `subsystems merely because an exception message is ambiguous.\n` +
    `2. Form one concrete, source-supported hypothesis. The Gatekeeper hypothesis ` +
    `is a lead, not a fact; check it against the code. Prefer a focused source ` +
    `inspection over broad grep, whole-file rereads, or ad hoc static analyzers.\n` +
    `3. As soon as evidence supports a correction, EDIT the existing workspace ` +
    `using the smallest safe patch. Do not wait for certainty about unrelated bugs. ` +
    `Inspect again only if the hypothesis is disproved or the patch cannot be applied.\n` +
    `4. If quick, locally available validation is possible, validate the changed ` +
    `code once; do not repeatedly explore or expand into independent browser ` +
    `verification. The harness runs the authoritative verifier after you finish.\n` +
    `5. Report the exact change and STOP. If you cannot establish a safe fix, ` +
    `say what evidence is missing and STOP without speculative edits.\n\n` +
    `Implement ONLY the Gatekeeper's single bounded repair objective. ` +
    `Preserve unrelated behavior; do not rebuild the game, modify benchmark ` +
    `files or claim independent verification passed. The time budget is a hard ` +
    `ceiling, not a target: finish promptly once the objective is addressed.`;
}

async function runGatekeeperAndRepairs(metadata, options, execution, runStarted) {
  for (let iteration = 0; iteration <= MAX_REPAIRS; iteration++) {
    const diagnostic = await runDiagnostic(metadata, execution, runStarted, iteration);
    const remaining = execution.sharedBudgetMs - (Date.now() - runStarted);
    if (remaining < 5_000) throw new Error('Global time budget exhausted before Gatekeeper');
    const label = `gatekeeper-${String(iteration).padStart(2, '0')}`;
    saveState(metadata, execution, 'gatekeeper-running');
    const sessionBefore = new Set(readdirSync(metadata.sessions));
    const review = await executePhase(metadata, options, {
      label,
      prompt: gatekeeperPrompt(options.prompt, diagnostic, iteration, MAX_REPAIRS - iteration,
        workspaceFiles(metadata.workspace)),
      tools: [], timeoutMs: Math.min(remaining, GATEKEEPER_MAX_MS),
    });
    review.newSessions = readdirSync(metadata.sessions).filter(name =>
      name.endsWith('.jsonl') && !sessionBefore.has(name));
    execution.gatekeepers.push(review);
    execution.durationMs = Date.now() - runStarted;
    execution.metrics = totalMetrics([...(execution.phases.planning ? [execution.phases.planning] : []),
      ...execution.workers, ...execution.gatekeepers, ...execution.repairs]);
    saveState(metadata, execution, 'gatekeeper-finished');
    if (review.status !== 'completed' || review.newSessions.length !== 1) {
      throw new Error(`${label} ${review.status} or did not create one fresh session`);
    }
    const decision = parseGatekeeperDecision(lastAssistantText(readFileSync(review.stdoutFile, 'utf8')));
    review.decision = decision;
    saveState(metadata, execution, 'gatekeeper-decided');
    console.log(`${label}: ${decision.decision}; ${review.durationMs}ms`);
    // Never let Gatekeeper opinion overwrite or upgrade the verifier outcome.
    // A PASS cannot be deliberately changed by a repair; non-PASS cannot be accepted.
    if (diagnostic.verdictStatus === 'PASS' && decision.decision === 'repair') {
      throw new Error(`${label}: Gatekeeper requested repair despite verified PASS`);
    }
    if (decision.decision !== 'repair' || iteration === MAX_REPAIRS) {
      execution.gatekeeperOutcome = decision.decision === 'accept' && diagnostic.verdictStatus !== 'PASS'
        ? 'stop-unverified' : decision.decision;
      return;
    }
    const budget = Math.min(REPAIR_MAX_MS,
      execution.sharedBudgetMs - (Date.now() - runStarted) - 10_000);
    if (budget <= 0) throw new Error('Global time budget exhausted before repair');
    const repairLabel = `repair-${String(iteration + 1).padStart(2, '0')}`;
    const repairSessionsBefore = new Set(readdirSync(metadata.sessions));
    saveState(metadata, execution, 'repair-running');
    const repair = await executePhase(metadata, options, {
      label: repairLabel,
      prompt: repairPrompt(options.prompt, decision, diagnostic, iteration + 1),
      tools: [...CODING_TOOLS], timeoutMs: budget,
    });
    repair.newSessions = readdirSync(metadata.sessions).filter(name =>
      name.endsWith('.jsonl') && !repairSessionsBefore.has(name));
    repair.allocatedBudgetMs = budget;
    execution.repairs.push(repair);
    execution.durationMs = Date.now() - runStarted;
    execution.metrics = totalMetrics([...(execution.phases.planning ? [execution.phases.planning] : []),
      ...execution.workers, ...execution.gatekeepers, ...execution.repairs]);
    saveState(metadata, execution, 'repair-finished');
    console.log(`${repairLabel}: ${repair.status}; ${repair.durationMs}ms, ` +
      `tools=${repair.metrics.toolExecutionStarts}`);
    if (repair.status !== 'completed' || repair.newSessions.length !== 1) {
      throw new Error(`${repairLabel} ${repair.status} or did not create one fresh session`);
    }
  }
}

// Unscored integration probe: use an unmodified, real AI-generated runtime-crash
// regression fixture, not a deliberately faulty Qwen generation. No initial
// planner/worker cycle, but diagnostics, Gatekeeper and repairs are REAL Pi calls.
async function executeRepairSelfTest(metadata, options) {
  const fixture = path.join(metadata.repository, RUNTIME_CRASH_FIXTURE);
  assert(existsSync(fixture), `Missing v0.2 regression fixture: ${fixture}`);
  const seeded = path.join(metadata.workspace, 'index.html');
  assert(workspaceFiles(metadata.workspace).length === 0, 'Self-test workspace is not empty');
  copyFileSync(fixture, seeded);
  const fixtureSha256 = createHash('sha256').update(readFileSync(seeded)).digest('hex');
  const runStarted = Date.now();
  const execution = {
    schemaVersion: 1, architecture: 'D', mode: 'repair-self-test', status: 'running',
    unscored: true, model: options.model, provider: options.provider, thinking: options.thinking,
    prompt: options.prompt, promptFile: options.promptPath, promptSha256: options.promptSha256,
    diagnosticVerifier: 'browser-game-semantic v0.2.3',
    fixture: RUNTIME_CRASH_FIXTURE, fixtureSha256,
    isolationLevel: metadata.isolationLevel, startedAt: new Date().toISOString(),
    sharedBudgetMs: options.timeoutMs, workspace: metadata.workspace,
    sessions: metadata.sessions, phases: {}, planSteps: [], workers: [],
    diagnostics: [], gatekeepers: [], repairs: [], durationMs: 0,
    metrics: totalMetrics([]), exitCode: null,
  };
  saveState(metadata, execution, 'repair-self-test-seeded');
  console.log(`D repair self-test: seeded ${fixture}, SHA256 ${fixtureSha256}`);
  let finalStatus = 'failed';
  try {
    await runGatekeeperAndRepairs(metadata, options, execution, runStarted);
    const first = execution.diagnostics[0];
    const last = execution.diagnostics.at(-1);
    if (first?.verdictStatus !== 'FAIL' || first?.rootCause !== 'runtime_exception') {
      throw new Error('Fixture diagnostic did not reproduce the intended runtime exception');
    }
    if (execution.gatekeepers[0]?.decision?.decision !== 'repair' || !execution.repairs.length) {
      throw new Error('No real Gatekeeper-directed repair was executed');
    }
    if (last?.verdictStatus !== 'PASS') {
      throw new Error(`Repair path executed but final diagnostic was ${last?.verdictStatus ?? 'missing'}`);
    }
    finalStatus = 'completed';
  } catch (e) {
    execution.failureReason = e.message;
    finalStatus = /budget exhausted|timeout/i.test(e.message) ? 'timeout' : 'failed';
    console.error(`D repair self-test stopped: ${e.message}`);
  } finally {
    execution.status = finalStatus;
    execution.endedAt = new Date().toISOString();
    execution.durationMs = Date.now() - runStarted;
    const all = [...execution.gatekeepers, ...execution.repairs];
    execution.metrics = totalMetrics(all);
    execution.exitCode = all.at(-1)?.exitCode ?? null;
    saveState(metadata, execution, finalStatus);
    console.log(`D repair self-test: ${finalStatus}; diagnostics=${execution.diagnostics.length}, `+
      `repairs=${execution.repairs.length}; evidence=${path.join(metadata.runDir,'execution.json')}`);
  }
  assert(finalStatus === 'completed', `D repair self-test ${finalStatus}; inspect ${metadata.runDir}`);
}

async function execute(metadata, options) {
  const runStarted = Date.now();
  const execution = {
    schemaVersion: 1, architecture: 'D', mode: 'run', status: 'running',
    model: options.model, provider: options.provider, thinking: options.thinking,
    prompt: options.prompt, promptFile: options.promptPath, promptSha256: options.promptSha256,
    diagnosticVerifier: 'browser-game-semantic v0.2.3', isolationLevel: metadata.isolationLevel,
    startedAt: new Date().toISOString(), sharedBudgetMs: options.timeoutMs,
    workspace: metadata.workspace, sessions: metadata.sessions,
    planningLeftWorkspaceEmpty: null, planSteps: [], phases: {}, workers: [],
    diagnostics: [], gatekeepers: [], repairs: [],
    durationMs: 0, metrics: totalMetrics([]), exitCode: null,
  };
  saveState(metadata, execution, 'planning');

  console.log(`Architecture D: planner + ${MIN_STEPS}–${MAX_STEPS} fresh workers; ` +
    `shared ${options.timeoutMs}ms budget. Model ${options.model}, thinking ${options.thinking}`);

  let finalStatus = 'failed';
  try {
    const plannerSessionsBefore = new Set(readdirSync(metadata.sessions));
    const planner = await executePhase(metadata, options, {
      label: 'planning', prompt: plannerPrompt(options.prompt, options.timeoutMs / 60_000), tools: [],
      timeoutMs: Math.min(PLANNER_MAX_MS, options.timeoutMs),
    });
    planner.newSessions = readdirSync(metadata.sessions).filter(name =>
      name.endsWith('.jsonl') && !plannerSessionsBefore.has(name));
    execution.phases.planning = planner;
    execution.planningLeftWorkspaceEmpty = workspaceFiles(metadata.workspace).length === 0;
    execution.durationMs = Date.now() - runStarted;
    execution.metrics = totalMetrics([planner]);
    saveState(metadata, execution, 'planning-finished');
    console.log(`Planning: ${planner.status}, ${planner.durationMs}ms, empty submission=${execution.planningLeftWorkspaceEmpty}`);
    if (planner.status !== 'completed') throw new Error(`Planner ${planner.status}`);
    if (planner.newSessions.length !== 1) throw new Error('Planner did not create exactly one fresh session');
    if (!execution.planningLeftWorkspaceEmpty) throw new Error('Planner modified submission (protocol violation)');

    const raw = readFileSync(planner.stdoutFile, 'utf8');
    const plan = normalizePlan(lastAssistantText(raw));
    atomicJson(path.join(metadata.runDir, 'plan.json'), plan);
    execution.planSteps = plan.steps.map(s => s.id);
    execution.planCount = plan.steps.length;
    saveState(metadata, execution, 'planned');
    console.log(`Durable plan: ${plan.steps.length} steps`);

    for (let i = 0; i < plan.steps.length; i++) {
      const step = plan.steps[i];
      const remaining = options.timeoutMs - (Date.now() - runStarted);
      const workersLeft = plan.steps.length - i;
      if (remaining <= 0) throw new Error('Global time budget exhausted');
      // Flexible 2× fair-share ceiling. Retain a small time reserve for each
      // future worker; all phases remain under the same global deadline.
      const workerBudget = allocateWorkerBudget(remaining, workersLeft, REPAIR_RESERVE_MS);
      const label = `worker-${String(i + 1).padStart(2, '0')}`;
      saveState(metadata, execution, 'worker-running', step.id);
      const sessionsBefore = new Set(readdirSync(metadata.sessions));
      const phase = await executePhase(metadata, options, {
        label, prompt: workerPrompt(options.prompt, plan, step, i),
        tools: [...CODING_TOOLS], timeoutMs: workerBudget,
      });
      const newSessions = readdirSync(metadata.sessions).filter(name =>
        name.endsWith('.jsonl') && !sessionsBefore.has(name));
      const result = { ...phase, stepId: step.id, title: step.title,
        allocatedBudgetMs: workerBudget, newSessions };
      execution.workers.push(result);
      execution.durationMs = Date.now() - runStarted;
      execution.metrics = totalMetrics([planner, ...execution.workers]);
      saveState(metadata, execution, 'worker-finished', step.id);
      console.log(`${label} (${step.id}): ${result.status}, ${result.durationMs}ms, ` +
        `out=${result.metrics.outputTokensObserved}, tools=${result.metrics.toolExecutionStarts}`);
      if (result.status !== 'completed') throw new Error(`${label} ${result.status}`);
      if (newSessions.length !== 1) throw new Error(`${label} did not create exactly one fresh session`);
      // Ensure a worker actually wrote something into the submission.
      if (workspaceFiles(metadata.workspace).length === 0) {
        throw new Error(`${label} completed but produced no submission files`);
      }
    }
    await runGatekeeperAndRepairs(metadata, options, execution, runStarted);
    finalStatus = 'completed';
  } catch (e) {
    execution.failureReason = e.message;
    finalStatus = execution.phases.planning?.status === 'timeout' ||
      execution.workers.some(w => w.status === 'timeout') ||
      execution.gatekeepers.some(w => w.status === 'timeout') ||
      execution.repairs.some(w => w.status === 'timeout') ||
      /budget exhausted/i.test(e.message) ? 'timeout' : 'failed';
    console.error(`D stopped: ${e.message}`);
  } finally {
    execution.status = finalStatus;
    execution.endedAt = new Date().toISOString();
    execution.durationMs = Date.now() - runStarted;
    const all = [...(execution.phases.planning ? [execution.phases.planning] : []),
      ...execution.workers, ...execution.gatekeepers, ...execution.repairs];
    execution.metrics = totalMetrics(all);
    execution.exitCode = all.at(-1)?.exitCode ?? null;
    saveState(metadata, execution, finalStatus);
    console.log(`D status: ${execution.status}; ${execution.durationMs}ms; ` +
      `in=${execution.metrics.inputTokensObserved}, out=${execution.metrics.outputTokensObserved}, ` +
      `tools=${execution.metrics.toolExecutionStarts}; workers=${execution.workers.length}/${execution.planCount ?? '?'}, ` +
      `reviews=${execution.gatekeepers.length}, repairs=${execution.repairs.length} `);
    console.log(`Evidence: ${path.join(metadata.runDir, 'execution.json')}`);
  }
  assert(execution.status === 'completed', `D run ${execution.status}; inspect ${metadata.runDir}`);
}

let prepared;
try {
  const options = parseArgs(process.argv.slice(2));
  if (options.mode === 'self-test') {
    assert(allocateWorkerBudget(90 * 60_000, 7, REPAIR_RESERVE_MS) > 0, 'Initial worker budget');
    assert(allocateWorkerBudget(31 * 60_000, 1, REPAIR_RESERVE_MS) === 60_000, 'Reserved budget boundary');
    assert(allocateWorkerBudget(90 * 60_000, 10, REPAIR_RESERVE_MS) < 90 * 60_000, 'Worker ceiling');
    assert(parseGatekeeperDecision('{"decision":"repair","evidence":"Exception","hypothesis":"undefined symbol","repairObjective":"Fix symbol"}').decision === 'repair', 'Gatekeeper parser');
    const examplePrompt = repairPrompt('game', {
      repairObjective: 'Fix the runtime exception', evidence: 'Exception at index.html:173:18',
      hypothesis: 'out-of-bounds map index'
    }, {summary: 'Stack: at castRay (file:///index.html:173:18)'}, 1);
    assert(examplePrompt.includes('index.html:173:18'), 'Repair receives stack location');
    assert(examplePrompt.includes('START at the first actionable exception frame'), 'Repair starts at source');
    assert(examplePrompt.includes('EDIT the existing workspace'), 'Repair instructions require timely patch');
    assert(examplePrompt.includes('If you cannot establish a safe fix'), 'Repair can stop without speculative edits');
    console.log('PASS offline D scheduling, Gatekeeper and repair prompt tests');
  } else if (options.mode === 'validate-plan') {
    const plan = normalizePlan(readFileSync(options.planFile, 'utf8'));
    console.log(`VALID: ${plan.steps.length} ordered implementation steps`);
  } else {
    prepared = prepare(options);
    if (options.mode === 'prepare-only') {
      console.log('PREPARED — no Pi execution performed');
    } else {
      if (options.mode === 'repair-self-test') await executeRepairSelfTest(prepared, options);
      else await execute(prepared, options);
    }
  }
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  if (prepared) console.error(`Artifacts: ${prepared.runDir}`);
  process.exitCode = 1;
}
