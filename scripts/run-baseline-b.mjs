#!/usr/bin/env node
/**
 * Baseline B launcher — Architecture B (explicit planning).
 *
 * Phase 1 (planning):       Pi produces an implementation plan, --no-tools.
 * Phase 2 (implementation): Pi implements the task with the same coding
 *                           tools as Architecture A, resuming the SAME
 *                           persistent session file from phase 1.
 *
 * node scripts/run-baseline-b.mjs --prepare-only
 * node scripts/run-baseline-b.mjs --smoke
 * node scripts/run-baseline-b.mjs --run --model 'YOUR_MODEL_ID' --prompt 'build a doom like game clone'
 *
 * Both phases share one wall-clock budget (default 60 minutes for --run,
 * 5 minutes for --smoke). No retries. No human intervention.
 * Neither phase invokes the independent verifier.
 * Isolation: targeted repository denial, identical to Architecture A.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  createWriteStream, existsSync, mkdirSync, readdirSync, realpathSync,
  readFileSync, writeFileSync, accessSync, constants, unlinkSync, statSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { finished } from 'node:stream/promises';

const DEFAULT_TASK = 'tasks/doom/greenfield/task.yaml';
const REFERENCE = 'tasks/doom/alpha-repair/fixtures/working-reference/doom.html';
const DEFAULT_SMOKE_MODEL = 'unsloth/Qwen3.6-35B-A3B-GGUF';
const CODING_TOOLS = ['read', 'bash', 'edit', 'write', 'grep', 'find', 'ls'];
const SMOKE_MARKER = 'PLANNING_CONTEXT_7429';

function usage() {
  console.log(`Usage:
  node scripts/run-baseline-b.mjs --prepare-only [--out DIR]
  node scripts/run-baseline-b.mjs --smoke [--model ID] [--out DIR]
  node scripts/run-baseline-b.mjs --run --model ID --prompt TEXT [--out DIR] [--timeout-minutes N]

Options:
  --provider NAME     Default: unsloth
  --thinking LEVEL    Default: off
  --out DIR           Parent directory outside benchmark repo
  --timeout-minutes N Shared budget for BOTH phases. Default: 5 (smoke), 60 (run)

Architecture B protocol:
  Phase 1: planning with --no-tools (must not touch the submission directory).
  Phase 2: implementation with ${CODING_TOOLS.join(',')} (identical to A),
           resuming phase 1's session file so it receives the full plan.
--smoke is a non-scored session-continuation test: phase 1 stores a marker,
phase 2 must recall it from the resumed conversation.
No mode runs verification automatically. No mode runs without sandbox checks.`);
}

function parseArgs(argv) {
  const o = { provider: 'unsloth', thinking: 'off' };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];

    if (a === '--help' || a === '-h') {
      usage();
      process.exit(0);
    }

    if (['--prepare-only', '--smoke', '--run'].includes(a)) {
      if (o.mode) throw new Error('Choose exactly one mode');
      o.mode = a.slice(2);
    } else if ([
      '--out', '--model', '--provider', '--thinking',
      '--prompt', '--timeout-minutes',
    ].includes(a)) {
      const val = argv[++i];

      if (!val || val.startsWith('--')) {
        throw new Error(`Missing value for ${a}`);
      }

      o[a.slice(2).replaceAll('-', '_')] = val;
    } else {
      throw new Error(`Unknown option: ${a}`);
    }
  }

  if (!o.mode) {
    throw new Error('Specify --prepare-only, --smoke or --run');
  }

  if (o.mode === 'run' && (!o.model || !o.prompt)) {
    throw new Error('--run requires --model and --prompt');
  }

  if (o.mode === 'smoke') {
    if (o.prompt) {
      throw new Error('--smoke has a fixed prompt; do not pass --prompt');
    }

    o.model ??= DEFAULT_SMOKE_MODEL;
  }

  if (o.mode === 'prepare-only' && (o.model || o.prompt)) {
    throw new Error('Prepare-only does not take model or prompt');
  }

  const timeout = o.timeout_minutes === undefined
    ? (o.mode === 'smoke' ? 5 : 60)
    : Number(o.timeout_minutes);

  if (!Number.isFinite(timeout) || timeout <= 0 || timeout > 240) {
    throw new Error('Invalid --timeout-minutes (0–240)');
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

  const name = `baseline-b-${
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
    architecture: 'B',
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
 * `sessionArg` is [] for phase 1 and ['--session', path] for phase 2,
 * which resumes phase 1's persistent session file.
 */
async function executePhase(metadata, options, spec) {
  const { label, prompt, tools, timeoutMs, sessionArg } = spec;

  const piArgs = [
    '--provider', options.provider,
    '--model', options.model,
    '--thinking', options.thinking,
    '--session-dir', metadata.sessions,
    ...sessionArg,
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

/**
 * Locate the session file created by phase 1 in the run's session dir.
 * Pi stores flat `<timestamp>_<id>.jsonl` files under --session-dir.
 */
function findSessionFile(sessionsDir) {
  const files = readdirSync(sessionsDir)
    .filter(f => f.endsWith('.jsonl'))
    .map(f => {
      const file = path.join(sessionsDir, f);

      return { file, mtimeMs: statSync(file).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  if (!files.length) return null;

  const header = readFileSync(files[0].file, 'utf8')
    .split(/\r?\n/)
    .find(l => l.trim());

  let sessionId = null;

  try {
    sessionId = JSON.parse(header)?.id ?? null;
  } catch {
    // Unreadable header; path is still usable.
  }

  return { file: files[0].file, sessionId };
}

/**
 * Phase orchestration for Architecture B.
 * One shared wall-clock budget across both phases, no retries.
 */
async function execute(metadata, options) {
  const smoke = options.mode === 'smoke';

  let planningPrompt;
  let implementationPrompt;
  let planningTools;
  let implementationTools;

  if (smoke) {
    planningPrompt =
      `Remember this exact marker: ${SMOKE_MARKER}. ` +
      'Reply exactly: OK';
    implementationPrompt =
      'What exact marker did I ask you to remember? ' +
      'Reply with only the marker.';
    // Smoke exercises session continuation only; no tools in either phase.
    planningTools = [];
    implementationTools = [];
  } else {
    planningPrompt =
      `${options.prompt}\n\n` +
      'ARCHITECTURE B — PHASE 1 OF 2 (PLANNING ONLY).\n' +
      'Produce a concrete implementation plan for the task above.\n' +
      'Cover: file layout, core systems, rendering approach, controls, and a step-by-step build order.\n' +
      'You have no tools in this phase. Do not write, create or modify any files.\n' +
      'End your reply with a numbered list of implementation steps.';
    implementationPrompt =
      'ARCHITECTURE B — PHASE 2 OF 2 (IMPLEMENTATION).\n' +
      'The conversation above contains the original task and your Phase 1 plan.\n' +
      'Implement the task now in this workspace, following the plan where it is sound.\n' +
      'Write a complete, self-contained submission into files in this directory.\n' +
      'Do not stop until the implementation is fully written to disk.';
    planningTools = [];
    // Identical coding tool permissions to Architecture A.
    implementationTools = [...CODING_TOOLS];
  }

  const executionFile = path.join(
    metadata.runDir,
    'execution.json'
  );

  const budgetStart = Date.now();
  const startedAt = new Date(budgetStart).toISOString();

  const execution = {
    schemaVersion: 1,
    architecture: 'B',
    mode: options.mode,
    status: 'running',
    isolationLevel: metadata.isolationLevel,
    model: options.model,
    provider: options.provider,
    thinking: options.thinking,
    prompt: smoke ? null : options.prompt,
    startedAt,
    sharedBudgetMs: options.timeoutMs,
    workspace: metadata.workspace,
    sessions: metadata.sessions,
    sessionFile: null,
    sessionId: null,
    exitCode: null,
    signal: null,
    phases: {},
  };

  persistJson(executionFile, execution);

  console.log(
    `Launching Pi (${options.provider}/${options.model}, ` +
    `thinking=${options.thinking}) — Architecture B`
  );

  console.log(
    smoke
      ? 'SMOKE: non-scored session-continuation test; no tools, no game generation.'
      : 'RUN: planning phase (no tools), then implementation with coding tools. Experimental run.'
  );

  // ---- Phase 1: planning -------------------------------------------------
  const planning = await executePhase(metadata, options, {
    label: 'planning',
    prompt: planningPrompt,
    tools: planningTools,
    timeoutMs: options.timeoutMs,
    sessionArg: [],
  });

  execution.phases.planning = planning;

  // Planning must not write or modify submission files.
  const workspaceEntries = readdirSync(metadata.workspace);

  execution.planningLeftWorkspaceEmpty = workspaceEntries.length === 0;

  if (!execution.planningLeftWorkspaceEmpty) {
    execution.planningWorkspaceEntries = workspaceEntries;
  }

  console.log(
    `Planning: ${planning.status} | exit=${planning.exitCode} | ` +
    `${planning.durationMs} ms | workspace empty: ` +
    `${execution.planningLeftWorkspaceEmpty}`
  );

  // ---- Phase 2: implementation (resumes phase 1's session) ---------------
  let implementation = null;
  let budgetExhaustedBeforePhase2 = false;

  if (planning.status === 'completed' && execution.planningLeftWorkspaceEmpty) {
    const remaining = options.timeoutMs - (Date.now() - budgetStart);

    if (remaining <= 0) {
      budgetExhaustedBeforePhase2 = true;
    } else {
      const session = findSessionFile(metadata.sessions);

      if (!session) {
        execution.status = 'infrastructure_error';
        execution.launchError =
          'No phase-1 session file found in session directory';
      } else {
        execution.sessionFile = session.file;
        execution.sessionId = session.sessionId;

        implementation = await executePhase(metadata, options, {
          label: 'implementation',
          prompt: implementationPrompt,
          tools: implementationTools,
          timeoutMs: remaining,
          sessionArg: ['--session', session.file],
        });

        execution.phases.implementation = implementation;

        console.log(
          `Implementation: ${implementation.status} | ` +
          `exit=${implementation.exitCode} | ${implementation.durationMs} ms`
        );
      }
    }
  } else {
    budgetExhaustedBeforePhase2 = false;
  }

  if (budgetExhaustedBeforePhase2) {
    console.log('Shared budget exhausted before phase 2 started.');
  }

  // ---- Combined result ----------------------------------------------------
  const phases = [planning, implementation].filter(Boolean);
  const sums = phases.reduce(
    (acc, p) => ({
      parsedJsonEvents: acc.parsedJsonEvents + p.metrics.parsedJsonEvents,
      toolExecutionStarts:
        acc.toolExecutionStarts + p.metrics.toolExecutionStarts,
      assistantMessages:
        acc.assistantMessages + p.metrics.assistantMessages,
      agentEndEvents: acc.agentEndEvents + p.metrics.agentEndEvents,
      inputTokensObserved:
        acc.inputTokensObserved + p.metrics.inputTokensObserved,
      outputTokensObserved:
        acc.outputTokensObserved + p.metrics.outputTokensObserved,
    }),
    {
      parsedJsonEvents: 0,
      toolExecutionStarts: 0,
      assistantMessages: 0,
      agentEndEvents: 0,
      inputTokensObserved: 0,
      outputTokensObserved: 0,
    }
  );

  const lastPhase = implementation ?? planning;

  Object.assign(execution, {
    status: execution.status === 'infrastructure_error'
      ? 'infrastructure_error'
      : phases.some(p => p.timedOut)
        ? 'timeout'
        : lastPhase.status,
    endedAt: new Date().toISOString(),
    durationMs: Date.now() - budgetStart,
    exitCode: lastPhase.exitCode,
    signal: lastPhase.signal,
    launchError: phases.find(p => p.launchError)?.launchError ?? null,
    timedOut: phases.some(p => p.timedOut),
    metrics: sums,
  });

  if (smoke) {
    const raw = implementation
      ? readFileSync(implementation.stdoutFile, 'utf8')
      : '';

    execution.smokeContextRetained =
      lastAssistantText(raw) === SMOKE_MARKER;

    if (!execution.smokeContextRetained || execution.status !== 'completed') {
      execution.status = 'failed';
    }
  }

  if (!smoke && !implementation) {
    // Phase 2 never ran (planning failure, exhausted budget, or a
    // protocol violation). A run without an implementation phase is
    // not a completed Architecture B run.
    if (execution.status === 'completed') execution.status = 'failed';
  }

  if (
    !smoke &&
    implementation?.status === 'completed' &&
    !execution.planningLeftWorkspaceEmpty
  ) {
    // Protocol violation: planning touched the submission directory.
    execution.status = 'failed';
  }

  persistJson(executionFile, execution);

  console.log(
    `B status: ${execution.status} | exit=${execution.exitCode} | ` +
    `${execution.durationMs} ms (shared budget ${options.timeoutMs} ms)`
  );

  for (const p of phases) {
    const m = p.metrics;

    console.log(
      `  ${p.phase}: ${p.status}, ${p.durationMs} ms, ` +
      `in=${m.inputTokensObserved} out=${m.outputTokensObserved}, ` +
      `tools=${m.toolExecutionStarts}`
    );
  }

  const m = execution.metrics;

  console.log(
    `Combined: in=${m.inputTokensObserved} out=${m.outputTokensObserved}, ` +
    `toolCalls=${m.toolExecutionStarts}`
  );

  console.log(
    `Events: ${path.join(metadata.runDir, 'pi-events-planning.jsonl')}\n` +
    (implementation
      ? `Events: ${implementation.stdoutFile}\n`
      : '') +
    `Stderr: ${planning.stderrFile}${
      implementation ? `, ${implementation.stderrFile}` : ''
    }\n` +
    `Execution: ${executionFile}`
  );

  if (smoke) {
    console.log(
      `Smoke marker retained across resumed session: ${
        execution.smokeContextRetained ? 'YES' : 'NO'
      }`
    );
  }

  assert(
    execution.status === 'completed',
    `Pi execution unsuccessful; inspect ${executionFile}`
  );
}

let prepared;

try {
  const options = parseArgs(
    process.argv.slice(2)
  );

  prepared = prepare(options);

  if (options.mode === 'prepare-only') {
    console.log(
      '\nPREPARED — no Pi session or game generation started.'
    );
  } else {
    await execute(prepared, options);
  }
} catch (error) {
  console.error(`FAILED: ${error.message}`);

  if (prepared) {
    console.error(`Artifacts: ${prepared.runDir}`);
  }

  process.exitCode = 1;
}
