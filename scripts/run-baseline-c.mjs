#!/usr/bin/env node
/**
 * Baseline C launcher — durable model-selected plan and fresh sequential Pi workers.
 *
 * Planner: no tools; produces 3–10 ordered work packets stored outside submission.
 * Workers: one completely fresh Pi session per packet; common workspace.
 * No retries, autonomous verification, gatekeeper, or feedback-driven repair.
 *
 * node scripts/run-baseline-c.mjs --prepare-only
 * node scripts/run-baseline-c.mjs --validate-plan FILE
 * node scripts/run-baseline-c.mjs --run --model 'YOUR_MODEL_ID' --prompt-file verifier-v02/tasks/doom/greenfield/marathon-prompt-v02.txt
 *
 * All phases share a 90-minute budget. Planner hard cap: 5 minutes;
 * remaining time is distributed dynamically among workers. No retries.
 * No phase invokes the independent verifier.
 * Isolation: targeted repository denial, identical to Architecture A.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  createWriteStream, existsSync, mkdirSync, readdirSync, realpathSync,
  readFileSync, writeFileSync, accessSync, constants, unlinkSync, renameSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { finished } from 'node:stream/promises';

const DEFAULT_TASK = 'tasks/doom/greenfield/task.yaml';
const REFERENCE = 'tasks/doom/alpha-repair/fixtures/working-reference/doom.html';
const EXPECTED_MODEL = 'unsloth/Qwen3.6-35B-A3B-GGUF';
const MARATHON_PROMPT = 'verifier-v02/tasks/doom/greenfield/marathon-prompt-v02.txt';
const CODING_TOOLS = ['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls'];
const MIN_STEPS = 3;
const MAX_STEPS = 10;
const PLANNER_MAX_MS = 5 * 60_000;
const DEFAULT_TOTAL_MINUTES = 90;
const MAX_TOTAL_MINUTES = 90;
const WORKER_FAIR_SHARE_MULTIPLIER = 2;
// Guaranteed opportunity for each subsequent worker, unless the total deadline
// is already too close. A reserve is not a promise that the model will finish.
const FUTURE_WORKER_RESERVE_MS = 60_000;

function usage() {
  console.log(`Usage:
  node scripts/run-baseline-c.mjs --prepare-only [--out DIR]
  node scripts/run-baseline-c.mjs --validate-plan FILE
  node scripts/run-baseline-c.mjs --run --model '${EXPECTED_MODEL}'
    --thinking off [--prompt-file ${MARATHON_PROMPT}] --timeout-minutes 90
    --out "$HOME/local-agent-runs"

Options:
  --prompt-file FILE    Default: frozen marathon prompt; --prompt TEXT also accepted if identical
  --provider NAME      Default unsloth
  --thinking LEVEL     Default off
  --out DIR            Outside the benchmark repository
  --timeout-minutes N  Shared planner + worker deadline; default/max 90 for scored runs

C protocol: no tools for planner; ${MIN_STEPS}–${MAX_STEPS} model-selected sequential work
packets; entirely fresh Pi process/session per worker, shared submission; no retries
or intermediate independent verification. Frozen verifier runs separately.
--validate-plan checks a planner JSON file offline; does not execute Pi.`);
}

function parseArgs(argv) {
  const o = { provider: 'unsloth', thinking: 'off' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { usage(); process.exit(0); }
    if (['--prepare-only', '--run'].includes(a)) {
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
  if (!o.mode) throw new Error('Specify --prepare-only, --validate-plan or --run');
  if (o.mode === 'run') {
    if (!o.model) throw new Error('--run requires --model');
    if (o.model !== EXPECTED_MODEL || o.provider !== 'unsloth' || o.thinking !== 'off') {
      throw new Error('Scored C configuration requires the same Qwen3.6 model, unsloth provider and thinking off as A/B');
    }
    if (o.prompt && o.prompt_file) throw new Error('Choose either --prompt or --prompt-file, not both');
    // C must receive exactly the frozen task that A/B/D receive. Mirror D's
    // trailing-whitespace normalization and record its identity for audit.
    const frozenPath = path.resolve(MARATHON_PROMPT);
    if (!existsSync(frozenPath)) throw new Error(`Missing frozen marathon prompt: ${frozenPath}`);
    const frozenPrompt = readFileSync(frozenPath, 'utf8').trim();
    if (!frozenPrompt) throw new Error('Frozen marathon prompt is empty');
    const promptPath = path.resolve(o.prompt_file ?? MARATHON_PROMPT);
    if (!existsSync(promptPath)) throw new Error(`Missing prompt file: ${promptPath}`);
    const supplied = (o.prompt !== undefined ? o.prompt : readFileSync(promptPath, 'utf8')).trim();
    if (supplied !== frozenPrompt) {
      throw new Error('Scored C prompt differs from the frozen marathon prompt');
    }
    o.prompt = frozenPrompt;
    o.promptPath = o.prompt_file ? promptPath : frozenPath;
    o.promptSha256 = createHash('sha256').update(o.prompt).digest('hex');
  } else if (o.model || o.prompt || o.prompt_file) {
    throw new Error('Non-run mode does not take model or prompt');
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
    options.out ?? path.join(os.tmpdir(), 'local-agent-baseline-b')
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

  const name = `baseline-c-${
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
    architecture: 'C',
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

  console.log(`[${label}] launching (${timeoutMs} ms budget)`);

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
  return { schemaVersion: 1, architecture: 'C', goal: typeof doc.goal === 'string' ? doc.goal.slice(0, 2000) : '', steps };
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
    `ARCHITECTURE C: PLANNING ONLY. You have no tools and must not write any files.\n` +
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
  return `ARCHITECTURE C — BOUNDED FRESH WORKER ${index + 1}/${plan.steps.length}.\n` +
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
function allocateWorkerBudget(remainingMs, workersLeft) {
  assert(Number.isFinite(remainingMs) && remainingMs > 0, 'Global time budget exhausted');
  assert(Number.isSafeInteger(workersLeft) && workersLeft >= 1, 'Invalid remaining worker count');
  const reserveMs = (workersLeft - 1) * FUTURE_WORKER_RESERVE_MS;
  const availableMs = Math.floor(remainingMs - reserveMs);
  if (availableMs <= 0) throw new Error('Global time budget exhausted (future worker reserve)');
  const doubledFairShareMs = Math.floor(
    (WORKER_FAIR_SHARE_MULTIPLIER * remainingMs) / workersLeft
  );
  return Math.max(1, Math.min(doubledFairShareMs, availableMs));
}

function saveState(metadata, execution, stage, currentStep = null) {
  atomicJson(path.join(metadata.runDir, 'state.json'), {
    schemaVersion: 1, architecture: 'C', stage, currentStep,
    updatedAt: new Date().toISOString(),
    completedStepIds: execution.workers.filter(w => w.status === 'completed').map(w => w.stepId),
    remainingStepIds: execution.planSteps.filter(id => !execution.workers.some(w => w.stepId === id)),
    usedMs: execution.durationMs,
    sharedBudgetMs: execution.sharedBudgetMs,
  });
  atomicJson(path.join(metadata.runDir, 'execution.json'), execution);
}

async function execute(metadata, options) {
  const runStarted = Date.now();
  const execution = {
    schemaVersion: 1, architecture: 'C', mode: 'run', status: 'running',
    model: options.model, provider: options.provider, thinking: options.thinking,
    prompt: options.prompt, promptFile: options.promptPath, promptSha256: options.promptSha256,
    isolationLevel: metadata.isolationLevel,
    startedAt: new Date().toISOString(), sharedBudgetMs: options.timeoutMs,
    workspace: metadata.workspace, sessions: metadata.sessions,
    planningLeftWorkspaceEmpty: null, planSteps: [], phases: {}, workers: [],
    durationMs: 0, metrics: totalMetrics([]), exitCode: null,
  };
  saveState(metadata, execution, 'planning');

  console.log(`Architecture C: planner + ${MIN_STEPS}–${MAX_STEPS} fresh workers; ` +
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
      const workerBudget = allocateWorkerBudget(remaining, workersLeft);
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
    finalStatus = 'completed';
  } catch (e) {
    execution.failureReason = e.message;
    finalStatus = execution.phases.planning?.status === 'timeout' ||
      execution.workers.some(w => w.status === 'timeout') ||
      /budget exhausted/i.test(e.message) ? 'timeout' : 'failed';
    console.error(`C stopped: ${e.message}`);
  } finally {
    execution.status = finalStatus;
    execution.endedAt = new Date().toISOString();
    execution.durationMs = Date.now() - runStarted;
    const all = [...(execution.phases.planning ? [execution.phases.planning] : []), ...execution.workers];
    execution.metrics = totalMetrics(all);
    execution.exitCode = all.at(-1)?.exitCode ?? null;
    saveState(metadata, execution, finalStatus);
    console.log(`C status: ${execution.status}; ${execution.durationMs}ms; ` +
      `in=${execution.metrics.inputTokensObserved}, out=${execution.metrics.outputTokensObserved}, ` +
      `tools=${execution.metrics.toolExecutionStarts}; workers=${execution.workers.length}/${execution.planCount ?? '?'} `);
    console.log(`Evidence: ${path.join(metadata.runDir, 'execution.json')}`);
  }
  assert(execution.status === 'completed', `C run ${execution.status}; inspect ${metadata.runDir}`);
}

let prepared;
try {
  const options = parseArgs(process.argv.slice(2));
  if (options.mode === 'validate-plan') {
    const plan = normalizePlan(readFileSync(options.planFile, 'utf8'));
    console.log(`VALID: ${plan.steps.length} ordered implementation steps`);
  } else {
    prepared = prepare(options);
    if (options.mode === 'prepare-only') {
      console.log('PREPARED — no Pi execution performed');
    } else {
      await execute(prepared, options);
    }
  }
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  if (prepared) console.error(`Artifacts: ${prepared.runDir}`);
  process.exitCode = 1;
}
