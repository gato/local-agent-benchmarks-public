/**
 * Host-side verifier process/semantic outcome boundary for Architecture D.
 * The browser verifier deliberately uses nonzero exit codes for genuine game verdicts.
 * Never treat a process timeout, signal, malformed verdict or mismatched exit as a game failure.
 */
export const EXIT_BY_VERDICT = Object.freeze({
  PASS: 0,
  FAIL: 1,
  CONTRACT_FAIL: 2,
  INCONCLUSIVE: 3,
});
export const REQUIRED_CHECKS = Object.freeze([
  'browser_loads','runtime_clean','interactive_game_starts','visible_3d_scene',
  'move_forward','move_backward','strafe_left','strafe_right','turn_left','turn_right',
  'weapon_fires','enemy_takes_damage','enemy_can_be_defeated','hud_unobstructed',
]);

export function validateDiagnosticOutcome(child, verdict) {
  const fail = (reason) => ({ok:false,reason});
  if (child.timedOut) return fail('verifier process timed out');
  if (child.signal !== null && child.signal !== undefined) return fail(`verifier process signal ${child.signal}`);
  if (child.error) return fail(`verifier process error: ${child.error}`);
  if (child.outputOverflow) return fail('verifier process output overflow');
  if (!verdict || typeof verdict !== 'object' || Array.isArray(verdict)) return fail('missing or invalid verdict.json');
  if (verdict.verifier !== 'browser-game-semantic' || verdict.version !== '0.2.3')
    return fail('wrong verifier identity/version');
  if (!Object.hasOwn(EXIT_BY_VERDICT, verdict.result)) return fail('unknown verifier verdict');
  if (child.exitCode !== EXIT_BY_VERDICT[verdict.result])
    return fail(`verifier exit ${child.exitCode} disagrees with ${verdict.result} (expected ${EXIT_BY_VERDICT[verdict.result]})`);
  if (!Array.isArray(verdict.requirements) || verdict.requirements.length !== REQUIRED_CHECKS.length)
    return fail('verifier requirements array has wrong length');
  const byId = new Map(verdict.requirements.map(r=>[r?.id,r]));
  if (byId.size !== REQUIRED_CHECKS.length || REQUIRED_CHECKS.some(id=>!byId.has(id)))
    return fail('verifier requirements set missing or duplicated');
  const allowed = new Set(['PASS','FAIL','INCONCLUSIVE']);
  if (verdict.requirements.some(r=>!allowed.has(r.status)))
    return fail('unknown check status');
  const count = kind=>verdict.requirements.filter(r=>r.status===kind).length;
  const expected = verdict.contract?.status === 'FAIL' ? 'CONTRACT_FAIL'
    : count('PASS')===REQUIRED_CHECKS.length ? 'PASS'
    : count('FAIL')>0 ? 'FAIL' : 'INCONCLUSIVE';
  if (verdict.result!==expected) return fail(`verdict result ${verdict.result} disagrees with checks (${expected})`);
  if (!verdict.counts || verdict.counts.pass!==count('PASS') ||
      verdict.counts.fail!==count('FAIL') || verdict.counts.inconclusive!==count('INCONCLUSIVE'))
    return fail('verdict counts disagree with requirements');
  return {ok:true,reason:null,verdictStatus:verdict.result};
}
