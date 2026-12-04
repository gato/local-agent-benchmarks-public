/**
 * Bounded host-side verifier execution. macOS/Linux: detached process group,
 * SIGTERM at deadline and SIGKILL 5 seconds later. Never treats a written
 * verdict as proof that the verifier process exited successfully.
 */
import { spawn } from 'node:child_process';

export async function runManagedDiagnostic({ command, args = [], cwd, timeoutMs,
  maxOutputBytes = 4 * 1024 * 1024, killGraceMs = 5000 }) {
  if (!command || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('runManagedDiagnostic needs a command and positive timeoutMs');
  }
  const startedAt = new Date().toISOString();
  const started = Date.now();
  let child;
  try {
    child = spawn(command, args, {
      cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    return { exitCode: null, signal: null, error: e.message, timedOut: false,
      startedAt, endedAt: new Date().toISOString(), durationMs: Date.now() - started,
      stdout: '', stderr: '' };
  }

  let stdout = Buffer.alloc(0);
  let stderr = Buffer.alloc(0);
  let outputOverflow = false;
  const append = (previous, chunk) => {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    const combined = Buffer.concat([previous, bytes]);
    if (combined.length > maxOutputBytes) {
      outputOverflow = true;
      return combined.subarray(combined.length - maxOutputBytes);
    }
    return combined;
  };
  child.stdout.on('data', chunk => { stdout = append(stdout, chunk); });
  child.stderr.on('data', chunk => { stderr = append(stderr, chunk); });

  let timedOut = false;
  let launchError = null;
  let termTimer;
  let killTimer;
  const signalGroup = signal => {
    if (!child.pid) return;
    try { process.kill(-child.pid, signal); }
    catch (e) { if (e.code !== 'ESRCH') launchError ??= `Signal ${signal}: ${e.message}`; }
  };

  // Unlike a child-only timeout, the escalation targets the verifier plus its
  // browser descendants. Keep the escalation pending until process pipes close.
  const finished = new Promise(resolve => {
    child.once('error', error => { launchError = error.message; });
    child.once('close', (code, signal) => resolve({ code, signal }));
  });
  termTimer = setTimeout(() => {
    timedOut = true;
    signalGroup('SIGTERM');
    killTimer = setTimeout(() => signalGroup('SIGKILL'), killGraceMs);
  }, timeoutMs);
  try {
    const { code, signal } = await finished;
    return {
      exitCode: code, signal, error: launchError, timedOut, outputOverflow,
      startedAt, endedAt: new Date().toISOString(), durationMs: Date.now() - started,
      stdout: stdout.toString('utf8'), stderr: stderr.toString('utf8'),
    };
  } finally {
    clearTimeout(termTimer);
    if (killTimer) clearTimeout(killTimer);
  }
}
