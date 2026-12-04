#!/usr/bin/env node
/**
 * Baseline A launcher — Stage 1 prepare-only, Stage 2 sandboxed Pi execution.
 *
 * node scripts/run-baseline-a.mjs --prepare-only
 * node scripts/run-baseline-a.mjs --smoke
 * node scripts/run-baseline-a.mjs --run --model 'YOUR_MODEL_ID' --prompt 'build a doom like game clone'
 *
 * Stage 2 deliberately does not invoke the independent verifier.
 * Isolation: targeted repository denial, NOT a full filesystem sandbox.
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  createWriteStream, existsSync, mkdirSync, realpathSync,
  readFileSync, writeFileSync, accessSync, constants, unlinkSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { finished } from 'node:stream/promises';

const DEFAULT_TASK = 'tasks/doom/greenfield/task.yaml';
const REFERENCE = 'tasks/doom/alpha-repair/fixtures/working-reference/doom.html';
const DEFAULT_SMOKE_MODEL = 'qwen3.8-27b-gguf';

function usage() {
  console.log(`Usage:
  node scripts/run-baseline-a.mjs --prepare-only [--out DIR]
  node scripts/run-baseline-a.mjs --smoke [--model ID] [--out DIR]
  node scripts/run-baseline-a.mjs --run --model ID --prompt TEXT [--out DIR] [--timeout-minutes N]

Options:
  --provider NAME     Default: unsloth
  --thinking LEVEL    Default: off
  --out DIR           Parent directory outside benchmark repo
  --timeout-minutes N Default: 5 (smoke), 60 (run)

--smoke makes a short model request with tools disabled.
--run enables Pi's standard coding tools but requires an explicit prompt and model.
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

    if (['--prepare-only', '--smoke', '--smoke-tools', '--run'].includes(a)) {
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

  if (o.mode === 'smoke' || o.mode === 'smoke-tools') {
    if (o.prompt) {
      throw new Error('--smoke has a fixed prompt; do not pass --prompt');
    }

    o.model ??= DEFAULT_SMOKE_MODEL;
  }

  if (o.mode === 'prepare-only' && (o.model || o.prompt)) {
    throw new Error('Prepare-only does not take model or prompt');
  }

  const timeout = o.timeout_minutes === undefined
    ? (['smoke', 'smoke-tools'].includes(o.mode) ? 5 : 60)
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
    options.out ?? path.join(os.tmpdir(), 'local-agent-baseline-a')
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

  const name = `baseline-a-${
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

async function execute(metadata, options) {
  const smoke = options.mode === 'smoke';

  const smokeTools = options.mode === 'smoke-tools';

  const prompt = smoke
    ? 'Reply with exactly: SANDBOX_OK'
    : smokeTools
      ? 'Use your write tool to create tool-smoke.txt in the current directory containing exactly TOOL_SMOKE_OK followed by a newline. Then reply DONE.'
      : options.prompt;

  const piArgs = [
    '--provider', options.provider,
    '--model', options.model,
    '--thinking', options.thinking,
    '--session-dir', metadata.sessions,
    '--mode', 'json',
    ...(smoke
      ? ['--no-tools']
      : smokeTools
        ? ['--tools', 'write']
        : ['--tools', 'read,bash,edit,write,grep,find,ls']),
    '-p', prompt,
  ];

  const stdoutFile = path.join(
    metadata.runDir,
    'pi-events.jsonl'
  );

  const stderrFile = path.join(
    metadata.runDir,
    'pi-stderr.log'
  );

  const start = Date.now();
  const startedAt = new Date(start).toISOString();

  const execution = {
    schemaVersion: 1,
    mode: options.mode,
    status: 'running',
    isolationLevel: metadata.isolationLevel,
    model: options.model,
    provider: options.provider,
    thinking: options.thinking,
    prompt,
    startedAt,
    timeoutMs: options.timeoutMs,
    workspace: metadata.workspace,
    sessions: metadata.sessions,
    stdoutFile,
    stderrFile,
    exitCode: null,
    signal: null,
  };

  const executionFile = path.join(
    metadata.runDir,
    'execution.json'
  );

  persistJson(executionFile, execution);

  console.log(
    `Launching Pi (${options.provider}/${options.model}, ` +
    `thinking=${options.thinking})`
  );

  console.log(
    smoke
      ? 'SMOKE: tools disabled; no game generation.'
      : 'RUN: coding tools enabled; this is an experimental run.'
  );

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
  }, options.timeoutMs);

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

  Object.assign(execution, {
    status: launchError
      ? 'infrastructure_error'
      : timedOut
        ? 'timeout'
        : code === 0
          ? 'completed'
          : 'failed',

    endedAt: new Date().toISOString(),
    durationMs: Date.now() - start,
    exitCode: code,
    signal,
    launchError,
    timedOut,

    metrics: {
      parsedJsonEvents: jsonEvents,
      toolExecutionStarts: toolCalls,
      assistantMessages,
      agentEndEvents: endEvents,
      inputTokensObserved: totalInput,
      outputTokensObserved: totalOutput,
    },
  });

  if (smoke) {
    execution.smokeResponseObserved =
      raw.includes('SANDBOX_OK');

    if (
      !execution.smokeResponseObserved ||
      execution.status !== 'completed'
    ) {
      execution.status = 'failed';
    }
  }

  if (smokeTools) {
    const probe = path.join(metadata.workspace, 'tool-smoke.txt');

    const validFile =
      existsSync(probe) &&
      readFileSync(probe, 'utf8') === 'TOOL_SMOKE_OK\n';

    execution.toolSmoke = {
      file: probe,
      validFile,
      toolCallsObserved: toolCalls,
    };

    if (!validFile || toolCalls < 1 || execution.status !== 'completed') {
      execution.status = 'failed';
    }
  }

  persistJson(executionFile, execution);

  console.log(
    `Pi status: ${execution.status} | ` +
    `exit=${code} | ${execution.durationMs} ms`
  );

  console.log(
    `Events: ${stdoutFile}\n` +
    `Stderr: ${stderrFile}\n` +
    `Execution: ${executionFile}`
  );

  if (smoke) {
    console.log(
      `Smoke marker: ${
        execution.smokeResponseObserved
          ? 'FOUND'
          : 'NOT FOUND'
      }`
    );
  }

  if (smokeTools) {
    console.log(
      `Tool smoke: ${
        execution.toolSmoke.validFile && toolCalls > 0
          ? 'PASS'
          : 'FAIL'
      } (tool calls: ${toolCalls})`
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
