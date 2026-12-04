#!/usr/bin/env python3
"""Aggregate-only coverage audit of the frozen v023 deep-forensics archive.

No archived application code is executed; no original artifact is modified.
The output intentionally omits slot IDs, paths and source excerpts.
Source-text markers are not evidence of functional implementation.
The full source-level enemy counts in the companion report were manually audited;
this script reproduces the independently recorded combat counts, not that manual audit.
"""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import re
import statistics
import zipfile

ROOT = 'marathon-v023/'
REVISION = '4aa67587215c5d31f8136211a09a1a2d1030e3e3'
VERSION = '0.2.3'
IDS = {'browser_loads', 'runtime_clean', 'interactive_game_starts', 'visible_3d_scene',
       'move_forward', 'move_backward', 'strafe_left', 'strafe_right', 'turn_left',
       'turn_right', 'weapon_fires', 'enemy_takes_damage', 'enemy_can_be_defeated',
       'hud_unobstructed'}
MARKERS = ('victory', 'defeat', 'restart', 'health', 'ammo', 'collision', 'cooldown', 'getSnapshot')
PLAN_MARKERS = ('at least one enemy', 'collision', 'defeat', 'restart')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def analyze(archive):
    with zipfile.ZipFile(archive) as z:
        names = z.namelist()
        require(len(names) == len(set(names)), 'Duplicate ZIP members')
        def read(name):
            return json.loads(z.read(name))
        manifest = read(ROOT+'manifest.json')
        summary = read(ROOT+'summary.json')
        require(manifest['repo']['sha'] == summary['frozenSha'] == REVISION, 'Frozen revision mismatch')
        require(manifest['verifierVersion'] == VERSION, 'Verifier version mismatch')
        for path, digest in manifest['repo']['hashes'].items():
            require(sha(z.read('repository/'+path)) == digest, 'Frozen source mismatch: '+path)
        slots = {s['key']: s['architecture'] for s in manifest['order']}
        require(len(slots) == 40 and collections.Counter(slots.values()) == dict.fromkeys('ABCD',10), 'Unexpected schedule')
        summary_rows = {f"{r['slot']:03d}-{r['arch']}":r for r in summary['rows']}
        require(set(summary_rows) == set(slots), 'Summary schedule mismatch')
        data = {a: collections.Counter() for a in 'ABCD'}
        enemies = {a: collections.Counter() for a in 'ABCD'}
        shots = {a: collections.Counter() for a in 'ABCD'}
        markers = {a: collections.Counter() for a in 'ABCD'}
        plan_markers = {a: collections.Counter() for a in 'ABCD'}
        observed = set()
        for name in sorted(names):
            if not name.endswith('/final-evaluation/evaluation.json'):
                continue
            slot = name.split('/')[2]
            require(slot in slots and slot not in observed, 'Unexpected/duplicate evaluation')
            observed.add(slot)
            arm = slots[slot]
            c = data[arm]
            e = read(name)
            c['attempts'] += 1
            require(e['architecture']==arm and e['gitRevision']==REVISION, 'Evaluation identity mismatch')
            require(e['status']==summary_rows[slot]['evaluationStatus'], 'Evaluation status mismatch')
            require(e['submissionUnchanged'] is True, 'Submission immutability not established')
            c['verified_pass'] += e['status']=='PASS'
            if e['status']=='NO_SUBMISSION':
                c['missing_submission'] += 1
                continue
            base = name.removesuffix('final-evaluation/evaluation.json')
            raw = z.read(base+'submission/index.html')
            require(e['submissionBefore']['files']==1 and e['submissionBefore']['bytes']==len(raw), 'Unexpected submission layout')
            v = read(base+'final-evaluation/verdict.json')
            require(v['version']==VERSION and v['verifier']=='browser-game-semantic', 'Verdict identity mismatch')
            require(v['result']==e['status']==e['verdict']['result'], 'Verdict outcome mismatch')
            require(sha(b'index.html'+raw)==v['submission_sha256']==e['verdict']['submissionSha256'], 'Submission hash mismatch')
            require(len(v['requirements'])==14 and {r['id'] for r in v['requirements']}==IDS, 'Unexpected check IDs')
            c['delivered'] += 1
            r = {x['id']:x for x in v['requirements']}
            m = r['enemy_can_be_defeated']['metrics']
            killed = r['enemy_can_be_defeated']['status']=='PASS'
            c['enemy_defeated'] += killed
            c['combat_probe_with_before_after'] += 'before' in m and 'after' in m
            if 'before' in m and 'after' in m:
                before,after = m['before'],m['after']
                enemies[arm][before['enemiesAlive']] += 1
                shots[arm][after['shotsFired']-before['shotsFired']] += 1
                c['ammo_shot_delta_mismatch'] += before['ammo']-after['ammo'] != after['shotsFired']-before['shotsFired']
                c['victory_with_survivors'] += m.get('state')=='victory' and after['enemiesAlive']>0
            c['victory_after_probe'] += m.get('state')=='victory'
            c['playing_after_confirmed_kill'] += killed and m.get('state')=='playing'
            c['pass_victory'] += v['result']=='PASS' and m.get('state')=='victory'
            c['pass_playing'] += v['result']=='PASS' and m.get('state')=='playing'
            h=r['hud_unobstructed']
            c['hud_pass'] += h['status']=='PASS'
            c['hud_pass_zero_area'] += h['status']=='PASS' and h['metrics'].get('combined')==0
            c['hud_pass_runtime_fail'] += h['status']=='PASS' and r['runtime_clean']['status']=='FAIL'
            for k in ('move_forward','move_backward','strafe_left','strafe_right'):
                x=r[k]
                c['translation_pass_with_rotation_ge_0_12'] += x['status']=='PASS' and abs(x['metrics'].get('deltaAngle',0))>=0.12
            js='\n'.join(re.findall(r'<script\b[^>]*>(.*?)</script>',raw.decode('utf-8'),re.S|re.I))
            for marker in MARKERS:
                markers[arm][marker]+=bool(re.search(re.escape(marker),js,re.I))
        require(observed==set(slots), 'Missing evaluations')
        for name in sorted(names):
            if not name.endswith('/plan.json'):
                continue
            p=read(name)
            arm=slots[name.split('/')[2]]
            require(arm in 'CD' and p['architecture']==arm, 'Unexpected plan identity')
            data[arm]['valid_archived_plans'] += 1
            text=' '.join(s['objective']+' '+s['doneWhen'] for s in p['steps']).lower()
            for marker in PLAN_MARKERS:
                plan_markers[arm][marker] += marker in text
        require(sum(c['verified_pass'] for c in data.values())==summary['summary']['verified_pass']==11, 'PASS count mismatch')
        require(sum(c['delivered'] for c in data.values())==38, 'Submission count mismatch')
        return {
            'scope': 'Exploratory aggregate audit; original verdicts unchanged; no game code executed',
            'archive_sha256':sha(Path(archive).read_bytes()),
            'frozen_revision':REVISION,
            'verifier_version':VERSION,
            'frozen_source_hashes_verified':len(manifest['repo']['hashes']),
            'final_submission_hashes_verified':38,
            'by_architecture':{a:{**dict(data[a]),'combat_start_enemy_count_distribution':dict(sorted(enemies[a].items())),
                                  'combat_probe_shots_delta_distribution':dict(sorted(shots[a].items())),
                                  'source_text_indicators':dict(markers[a]),'plan_text_indicators':dict(plan_markers[a])} for a in 'ABCD'},
            'limitations':['Combat counters and state are application-reported telemetry, not independent source semantics.',
                           'Source and plan markers include comments and identifiers; no claim of working functionality.',
                           'Missing and blocked probes are not failures of untested requirements.',
                           'Full source-level enemy-count classification in companion report is a manual audit.',
                           'No per-game identities included. Aggregate patterns may nonetheless weaken reviewer blinding.']
        }

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive',type=Path)
    p.add_argument('--output',type=Path)
    args=p.parse_args()
    result=json.dumps(analyze(args.archive),indent=2)+'\n'
    if args.output:
        with args.output.open('x') as f: f.write(result)
    else: print(result,end='')
