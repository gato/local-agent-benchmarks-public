#!/usr/bin/env python3
"""Marathon v023: historical testing evidence, no archived command or JS execution.

Usage: python3 analyze_test_validity.py ARCHIVE JOINED_JSON --csv JOINED_CSV --output RESULTS_JSON [--check-syntax]
Optional --check-syntax uses Node's parse-only --check; never execute the game.
Command flags are lexical, overlapping indicators, not semantic test coverage.
The frozen-archive manual classifications identify inspected commands by tool call
ID, and are not an exhaustive taxonomy of every assertion or every test.
"""
import argparse
import collections
import csv
import hashlib
import json
import re
import shutil
import subprocess
import zipfile
from html.parser import HTMLParser
from pathlib import Path

FROZEN = '4aa67587215c5d31f8136211a09a1a2d1030e3e3'
ARCHIVE_SHA = 'aa4e45c6dc31e929501fac2224ef76a33b0625f3514ff1f2f61cbf7b2a4f1c86'

def sha(data): return hashlib.sha256(data).hexdigest()
def require(condition, message):
    if not condition: raise ValueError(message)

def parse_json(z, name): return json.loads(z.read(name))

class InlineScripts(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False); self.inside=False; self.blocks=[]
    def handle_starttag(self, tag, attrs):
        if tag=='script' and not dict(attrs).get('src') and dict(attrs).get('type','').lower() in ('','text/javascript','application/javascript','module'):
            self.inside=True; self.blocks.append('')
    def handle_endtag(self, tag):
        if tag=='script': self.inside=False
    def handle_data(self, data):
        if self.inside: self.blocks[-1]+=data

# Positive phrases are literal output signals, not proof of test success.
NODE = re.compile(r'\bnode\b')
SYNTAX = re.compile(r'--check\b|new\s+Function\s*\(|\b(?:syntax|parses?)\b', re.I)
SYNTAX_POSITIVE = re.compile(r'(?:syntax|pars(?:e|es|ing))[^\n]{0,50}(?:\bOK\b|\bvalid\b|without (?:syntax )?errors|success)|no syntax errors',re.I)
SOURCE_PATTERN = re.compile(r'\.includes\s*\(|\.test\s*\(|\.match\s*\(')
ASSERT_STYLE = re.compile(r'\bassert(?:\.\w+)?\s*\(')
ALL_PASS = re.compile(r'(?im)^\s*(?:[✓✔✅🎉═=\-*> ]+)?all\s+(?:(?:\w+[ -]){0,4})?(?:checks?|tests?|validations?|criteria|requirements)\s+(?:have\s+)?(?:passed|pass|satisfied|met)\b')
BROWSER_ATTEMPT = re.compile(r'--(?:headless|dump-dom|screenshot|remote-debugging-port)|\b(?:playwright|puppeteer|selenium|osascript|open\s+-a|cdp|chromedriver)\b',re.I)
# Candidate marker, deliberately includes comments and unrelated API references.
BROWSER_DISCOVERY = re.compile(r'\bwhich\b[^\n]*(?:chromium|google-chrome|chrome)|\bls\b[^\n]*(?:/Applications/.*Chrom|/usr/bin/.*chrom)',re.I)

# Manual annotations, exact tool IDs populated below. These lists identify reviewed
# calls, not every possible simulation or data check. The runtime list was found by
# screening eval/vm/dynamic Function invocation candidates and direct script launches.
MANUAL = {'browser_executable_missing': ['RKivLrMT7qfTymln1j45GxIHymgvxpP0',
                                '2MRSwkCasFau4gJ1dN0lIVhM6EvebCcE'],
 'browser_no_observable_result': ['jrst7fpMXVTVUjam8d3l2TNf61slpuZv',
                                  'RFDdpfAVTTvPnRi76pzz8fZtlkgzO8VE'],
 'browser_weak_dom_smoke': ['GTxwFr1iQqglE5DtGE9A2QfdjqDQibZM'],
 'runtime_confirmed_product_error': ['VibZO1TAt9bhJ5RHavBDeU00y12ICdlS'],
 'runtime_environment_or_mock_error': ['m5zleluKOdrFGIJip9cfD2OSb1Dv4HAA',
                                       'hVQK0PgnrvL32bMn79uaNyDREIF8si7g',
                                       'uVSo4D2zLrg0jKcUNEYtBdUoYXxvoTDo',
                                       'FSs0AgptBxnVusNtedAb8EzZWHHIp4Ji',
                                       'rytoDdvXpZMIhKliNWsHD8I6Z69gJWpf',
                                       'gaWZaV1FquxdSPrcn4HHND2mqdYqiiTS',
                                       'Kur87X6puAeJodL17ri4wNTVPJJeJqog',
                                       'fb9y3AVfVZibHFL9JLpHti2OTQwH7XVo',
                                       'h54CMYi4xpW8JjS09gopavddbUliJ2Vs',
                                       'Adq0njyP0R0UpYsNgRRoJ3gTgvIHfvd0',
                                       '1ui7xSaGwMh3zb6ma4suicnRR1TDv9lj',
                                       '9a3z8O09Hn0j1xQzJSqq5JEEYqG1hEPc',
                                       '4WKBB3mKFNI1M0Z6b64i5XZ3nLyWXvQA',
                                       'XMNipgSuzeOeGndHI0XkLez7iylTpQCi'],
 'runtime_parse_extraction_or_harness_error': ['orVtEu3W8EQG8jZGOhuVZqT22rmhRrTW',
                                               'hb0TAgPVVefGn783DwWQST6Ncgdg3U5a',
                                               'yUo7HzkvVEjjBWOLruNcC6aflYpjTltK',
                                               'de6xgIsQr2oOlirv7gLiE8Nxq563RoJ5',
                                               'BfCjuDRxArygI3GeBResPmP9dy08Qr7J',
                                               'UjEF7psGi3s0vQ4CO2Rypdw7qCtiwcYx',
                                               'cNocIewmzvgb5z9TYTY8hjsRQI4zy2QW',
                                               'cNWA6Gyy4HDeCEWP2ClFpTq1cfq0TkjQ',
                                               'EgPE6kvnm7HvRSXIo1HMtFFLhaHousa4',
                                               'fl4kmL64nq8eVa2yHjaAaeamOzrhmuYe',
                                               '8zOXDKkQ3Jj2Ur1eG6yDh3dfq1PKz9J6',
                                               'eJtYdlY3LeEbWIvEE3bGScZFUWnb1I1D',
                                               'tmM2EEopdte8dHyeCaIzkjCZk4mMZTbk',
                                               'kmAWP1Oh0uncxSKp3R5zviYvoqpoVJiA',
                                               '767IuCdk15p4wnXleDdQBElbNgWpm5eG',
                                               '2IJoOwb065kp0umcCO9fYIzTb9CxgoW2',
                                               'SYg1fDUswBFzTKUM5fCsf3xSPbkyR6KE',
                                               'Ml4TBg2h6axyMUvdczXXqBAGHfox0nik',
                                               'RIGxCLnBhW8IoKRDRxLScJwxswfet2WC',
                                               'TYx73noGPJR5iIDxz4wtUa9YT7iO4hw0',
                                               'cub45yxKWvVwdoWO30EuVV0RS9u8uJWj'],
 'runtime_wrong_target': ['Tf4CKuT7GJVcNfoCxnaoZVD9ikBBzll8',
                          'dwH40v1lRivT2rJhMl3rojYy9PQ6Fy4w',
                          'aGFB3J0O8JRd3g9CGDz2dpNov0QHNBng'],
 'source_data_calculation_reviewed': ['VC6e78Wp3Re1cDted3lrDMOWoDez4Gwu',
                                      'IKgxEfhW6JKouPFXuDUhjkNr6orU7M58',
                                      'QAglKWAkFYQe7jAfQWsnflUs38Qh7B4L',
                                      '8PhiBVhYJTutmPnRezjqYtNZ2gKF3xE0',
                                      'Eal11xpkHiQmMMCVIldPlxudR7ztOEx8',
                                      '25TX0nsKyO1eKNQyDlgK9mh1HKQ63xxW',
                                      'PqRNHpx5aRacuhBp70MTmGHBZ6sw3juZ',
                                      'cPJbko4PNC3D47KQZvV33Qq9bTLBruRz',
                                      'LBu1aE2HxcgMQNyVyQ0318SkpQvXT7eI',
                                      'Nv3s85LiS0Wf7ffrleDu5G61oxQ2vgve',
                                      'sZpUTl1n0WXyj7VLAptAKxxDezJjhS7y',
                                      'Cv3u9vMyTR3U8s7q835GlIMJrEG9Zazq',
                                      'dGFPU3dH0dsL12E2J8TKuxbWG0QgXUGr',
                                      'nUSzevq4E665kDluCpaxCha0dOgcCs4o',
                                      'WhoC2GV3wDycLa2zNyUU41Zbw1WPMqv3',
                                      'ujsKiBKFhRj9tLHK9E1uFosh8PRst773'],
 'standalone_data_or_replica_reviewed': ['dY5XFY1ic4dcNIbKB8rbauNay6EjAoDU',
                                         'XRdmokTrIXeVaT24dVPbespRUr3I910D',
                                         'm5fNIMlKH4mye0EveVSQN2pLsRlJSAWE',
                                         'O3mUfCFBXa1YhSSmnsY4LmCeZaf4oc2C',
                                         'wc5W7NxSO0pFUtUGODI1ClB7ZNvMMxt0',
                                         'oXos50tIpB2rkuNnDB9uCk5OmMrK7tyd',
                                         'jeE9ppkP3qMeZUM6ECtrk7vRbwRDMNNQ',
                                         'QxHZ4uprbI1NYpLrlWGYCk8ikeimiY6C',
                                         'C146RHTcxxoBnEjGQOO2RZ61BYdR5f7I',
                                         'TIqiFYvuN9T9Fy02oxPhzhpI9ThDUARC',
                                         'ICoJHcmVrUBu7x5U4CFVFmdtDttIiKVH',
                                         'b9CreIFruC1elECBGiJtcOm1f48kXrDR',
                                         'rU8FdyBUtg3lrP0ggPovtizI3ZXoCsPj',
                                         'NPSPj7UAxuCKBi7bOCLa0R5VgKjdP29i',
                                         'T33pOFo0HN5Xfs3d7q5YUtDavuaPjvk4',
                                         'IHCwJq2LNI0GaRvQ3bZmorCWEIWatHMW',
                                         '90jMYZ8TC6D3xlzK1pNIX06wc2CWfgAY',
                                         'CmXhlyuUqbsxK2bJP1vz8PTbHyeCT2AO',
                                         '53LXkWW0jMEnqJ3Dpyv0DYYHrFiOsF1S',
                                         'KXllm6F8fooUBS3Hza23yvsMvX2DryMy',
                                         'xY6UOilP3VDFt1ChuRCmgFMKmJ6NQorY',
                                         'w4zeyuclrgtOoeCdOVlbYgrKqR5xKkmA'],
 'structural_test_file': ['9QHo4yR9ZibdER2wvMfuRHU1TGWOjOpF'],
 'unconditional_all_pass_message': ['C146RHTcxxoBnEjGQOO2RZ61BYdR5f7I',
                                    'pkWaB51F0ta9ruujtWFBfrVokpmcdYK2'],
 'unconditional_positive_check_labels': ['3Z5dG2STX9jKhF5TTYJe21tcaCZJMwm6',
                                         'xY6UOilP3VDFt1ChuRCmgFMKmJ6NQorY',
                                         'TIqiFYvuN9T9Fy02oxPhzhpI9ThDUARC',
                                         'laGxkxjgKQMex1uPFtD91Iu3C1auv7af']}
CASE_IDS = {'3': 'MCoDf83EcaDxaGC9peQN1oF2MHCCK8bx',
 '5': 'VC6e78Wp3Re1cDted3lrDMOWoDez4Gwu',
 '10': 'gpTINIbqllDLVBZ90HGwOySY0goYDkiI',
 '17': 'dY5XFY1ic4dcNIbKB8rbauNay6EjAoDU',
 '58': 'QpAMfV0hrkNnNWZZmakslftzi9yLmRKr',
 '100': 'GFRPJlPwmGZmVd9CXDXmr6qIA8S4Tneg',
 '101': 'DGmbcraUSaXjZMy7EUQ2UdTei3JCcshg',
 '103': 'K2x8G8VyjgIzIUvfDh64IsaXvVRXxVa3',
 '104': 'Tf4CKuT7GJVcNfoCxnaoZVD9ikBBzll8',
 '107': 'dwH40v1lRivT2rJhMl3rojYy9PQ6Fy4w',
 '109': 'aGFB3J0O8JRd3g9CGDz2dpNov0QHNBng',
 '136': 'jrst7fpMXVTVUjam8d3l2TNf61slpuZv',
 '137': 'RFDdpfAVTTvPnRi76pzz8fZtlkgzO8VE',
 '142': 'hVQK0PgnrvL32bMn79uaNyDREIF8si7g',
 '144': 'VibZO1TAt9bhJ5RHavBDeU00y12ICdlS',
 '145': 'n46UZN18tewt8gY7AddLILeXgbt3iQwE',
 '146': 'GTxwFr1iQqglE5DtGE9A2QfdjqDQibZM',
 '299': 'RKivLrMT7qfTymln1j45GxIHymgvxpP0',
 '308': 'C146RHTcxxoBnEjGQOO2RZ61BYdR5f7I',
 '350': '2MRSwkCasFau4gJ1dN0lIVhM6EvebCcE',
 '379': 'rytoDdvXpZMIhKliNWsHD8I6Z69gJWpf',
 '407': 'gaWZaV1FquxdSPrcn4HHND2mqdYqiiTS',
 '408': 'SYg1fDUswBFzTKUM5fCsf3xSPbkyR6KE',
 '409': 'Ml4TBg2h6axyMUvdczXXqBAGHfox0nik',
 '410': 'RIGxCLnBhW8IoKRDRxLScJwxswfet2WC',
 '411': 'TYx73noGPJR5iIDxz4wtUa9YT7iO4hw0',
 '412': 'TIqiFYvuN9T9Fy02oxPhzhpI9ThDUARC',
 '413': 'ICoJHcmVrUBu7x5U4CFVFmdtDttIiKVH',
 '414': 'laGxkxjgKQMex1uPFtD91Iu3C1auv7af',
 '451': 'Kur87X6puAeJodL17ri4wNTVPJJeJqog',
 '452': 'b9CreIFruC1elECBGiJtcOm1f48kXrDR',
 '536': 'HTl57vFZ9dw952l3pGlbbKAyRWo9dzUD',
 '537': '9QHo4yR9ZibdER2wvMfuRHU1TGWOjOpF',
 '538': 'QxUlQkkQyOlMSZFEvqw9KTSjfzodAXWp',
 '613': 'T33pOFo0HN5Xfs3d7q5YUtDavuaPjvk4',
 '614': 'r01BPMbUVHexoHpkSu2vFpXZCnLqcORR',
 '622': '4WKBB3mKFNI1M0Z6b64i5XZ3nLyWXvQA',
 '623': 'XMNipgSuzeOeGndHI0XkLez7iylTpQCi',
 '624': 'IHCwJq2LNI0GaRvQ3bZmorCWEIWatHMW',
 '625': '90jMYZ8TC6D3xlzK1pNIX06wc2CWfgAY',
 '626': 'KSxrHUqi2xdZqn4QhWuF3B3WotBWdO5y',
 '633': 'pkWaB51F0ta9ruujtWFBfrVokpmcdYK2'}

def replay_initial_d024(z, sessions, slot):
    """Replay direct writes/unique text edits; authenticate against diagnostic-00."""
    prefix=next(n[:-len('execution.json')] for n in z.namelist() if f'/slots/{slot}/' in n and n.endswith('/execution.json'))
    execution=parse_json(z,prefix+'execution.json')
    diag=next(d for d in execution['diagnostics'] if d['label']=='diagnostic-00')
    verdict=parse_json(z,prefix+'diagnostic-00/verdict.json')
    state=None; latest=None
    for name,events in sorted(sessions,key=lambda pair: pair[1][0]['timestamp']):
        if max(ev.get('timestamp','') for ev in events)>diag['startedAt']: continue
        results={ev['message']['toolCallId']:ev['message'] for ev in events if ev.get('message',{}).get('role')=='toolResult'}
        for ev in events:
            for call in ev.get('message',{}).get('content',[]):
                if call.get('type')!='toolCall' or call['name'] not in ('write','edit'):continue
                args=call['arguments']; result=results.get(call['id'])
                if not result or result.get('isError') or not args.get('path','').endswith('index.html'):continue
                if call['name']=='write':state=args['content']
                elif state is not None:
                    for edit in args.get('edits',[]):
                        old,new=edit['oldText'],edit['newText']
                        if state.count(old)==1:state=state.replace(old,new,1)
        latest=state
    require(latest is not None,'No reconstructed D024 initial source')
    h=sha(b'index.html'+latest.encode())
    require(h==verdict['submission_sha256']==diag['submissionSha256'],'D024 initial checkpoint mismatch')
    return {'sha256':h,'pass_count':verdict['counts']['pass'],'result':verdict['result'],
            'source_lines':[{'line':i,'text':line.strip()} for i,line in enumerate(latest.splitlines(),1) if re.search(r'const dt\s*=|if \(keys\["Key[AD]"\]\)',line)],
            'checks':{r['id']:r['status'] for r in verdict['requirements']}}

def analyze(archive, joined, csvpath=None, check_syntax=False):
    archive_sha=sha(Path(archive).read_bytes()); require(archive_sha==ARCHIVE_SHA,'Unexpected archive digest; manual annotations are archive-specific')
    joined_bytes=Path(joined).read_bytes(); j=json.loads(joined_bytes)
    require(j['frozen_sha']==FROZEN and j.get('locked_at'),'Review not joined to frozen revision or lock missing')
    human={r['slot']:r for r in j['rows'] if not r['repeat']}
    require(len(j['rows'])==44 and len(human)==40 and len(set(r['blind_id'] for r in j['rows']))==44,'Unexpected review count or duplicate ID')
    for r in j['rows']:
        h=human[r['slot']]
        for key in ('architecture','automatic_result','automatic_checks','agent_duration_ms','verifier_submission_sha256','copied_inventory'):
            require(r[key]==h[key],f'Original/repeat mismatch {r["slot"]} {key}')
    csv_checked=False
    if csvpath:
        with open(csvpath,newline='',encoding='utf-8') as f: cr=list(csv.DictReader(f))
        require(len(cr)==44,'CSV length mismatch'); cd={r['blind_id']:r for r in cr}
        require(len(cd)==44,'Duplicate CSV ID')
        for r in j['rows']:
            c=cd[r['blind_id']]; h=r['human']
            for k in ('slot','architecture','automatic_result'):require(c[k]==r[k],f'CSV mismatch {k}')
            require(int(c['agent_duration_ms'])==r['agent_duration_ms'] and c['playable']==h['playable'],'CSV timing/playability mismatch')
            for k,v in h['checks'].items():require(c['human_'+k]==v,f'CSV human mismatch {k}')
            for k,v in r['automatic_checks'].items():require(c['auto_'+k]==v,f'CSV automatic mismatch {k}')
            for k in ('functional_60','product_40'):
                require((c[k]=='' if h[k] is None else float(c[k])==h[k]),f'CSV quality mismatch {k}')
        csv_checked=True
    z=zipfile.ZipFile(archive); manifest=parse_json(z,'marathon-v023/manifest.json')
    require(manifest['repo']['sha']==FROZEN,'Wrong repository revision')
    for path,digest in manifest['repo']['hashes'].items():require(sha(z.read('repository/'+path))==digest,'Frozen source mismatch: '+path)
    slots=collections.defaultdict(dict); sessions=collections.defaultdict(list); tool_counts=collections.Counter(); calls=[]; other_writes=[]; final_texts=[]
    for n in z.namelist():
        m=re.search(r'/slots/(\d+-[ABCD])/',n)
        if not m: continue
        slot=m[1]; s=slots[slot]
        if '/submission/' in n and not n.endswith('/'):
            s.setdefault('files',{})[n.split('/submission/',1)[1]]=z.read(n)
        elif n.endswith('/final-evaluation/evaluation.json'):s['eval']=parse_json(z,n)
        elif n.endswith('/final-evaluation/verdict.json'):s['verdict']=parse_json(z,n)
        elif '/sessions/' in n and n.endswith('.jsonl'):
            evs=[json.loads(line) for line in z.read(n).splitlines()]; sessions[slot].append((n,evs))
            results={e['message']['toolCallId']:e['message'] for e in evs if e.get('message',{}).get('role')=='toolResult'}
            last_assistant=None
            for e in evs:
                msg=e.get('message',{})
                if msg.get('role')=='assistant':last_assistant=msg
                for c in msg.get('content',[]):
                    if c.get('type')!='toolCall':continue
                    tool_counts[c['name']]+=1; a=c['arguments']; rr=results.get(c['id'])
                    if c['name']=='write' and a.get('path') and not a['path'].endswith('index.html'):
                        other_writes.append({'slot':slot,'file':a['path'].split('/')[-1],'tool_id':c['id'],'tool_error':None if rr is None else bool(rr.get('isError'))})
                    if c['name']!='bash':continue
                    cmd=a['command']; out='\n'.join(x.get('text','') for x in (rr or {}).get('content',[])); err=None if rr is None else bool(rr.get('isError'))
                    flags=[]
                    if NODE.search(cmd):
                        flags.append('node_mention')
                        if SYNTAX.search(cmd):
                            flags.append('syntax_marker')
                            if SYNTAX_POSITIVE.search(out):flags.append('syntax_positive_output')
                        if SOURCE_PATTERN.search(cmd):flags.append('source_pattern_marker')
                        if ASSERT_STYLE.search(cmd):flags.append('assert_style_marker')
                    if ALL_PASS.search(out):flags.append('all_pass_output_marker')
                    if BROWSER_ATTEMPT.search(cmd):flags.append('browser_attempt_marker')
                    if BROWSER_DISCOVERY.search(cmd):flags.append('browser_discovery_marker')
                    for label,ids in MANUAL.items():
                        if c['id'] in ids:flags.append(label)
                    calls.append({'slot':slot,'session':Path(n).name,'tool_id':c['id'],'tool_error':err,'flags':flags,'command_sha256':sha(cmd.encode()),'output_sha256':sha(out.encode()),'_command':cmd,'_output':out})
            if last_assistant:
                final_texts.append({'slot':slot,'session':Path(n).name,'text':'\n'.join(c.get('text','') for c in last_assistant.get('content',[]) if c['type']=='text')})
    require(len(slots)==40 and set(slots)==set(human),'Slot mismatch')
    require(sum(len(x) for x in sessions.values())==195,'Unexpected session count')
    ids={c['tool_id']:c for c in calls}; require(len(ids)==len(calls)==681,'Unexpected Bash call count/duplicate tool ID')
    require(all(i in ids for li in MANUAL.values() for i in li),'Manual reference missing')
    per_slot=[]; syntax_version=None
    if check_syntax:
        require(shutil.which('node') is not None,'Node unavailable')
        syntax_version=subprocess.check_output(['node','--version'],text=True).strip()
    for slot,s in sorted(slots.items()):
        e=s['eval']; h=human[slot]; v=s.get('verdict'); files=s.get('files',{}); html=files.get('index.html')
        require(e['submissionUnchanged'] and e['gitRevision']==FROZEN and e['originalPromptSha256']==manifest['repo']['promptSha256'],'Historical evaluation mismatch '+slot)
        require(e['status']==h['automatic_result'] and e['agentDurationMs']==h['agent_duration_ms'],'Joined evaluation mismatch '+slot)
        if html is not None:
            require(set(files)=={'index.html'},'Unexpected submission inventory '+slot)
            require(sha(b'index.html'+html)==v['submission_sha256']==h['verifier_submission_sha256'],'Final submission hash mismatch '+slot)
            require(h['copied_inventory']=={'index.html':{'sha256':sha(html),'bytes':len(html)}},'Human artifact inventory mismatch '+slot)
            require({r['id']:r['status'] for r in v['requirements']}==h['automatic_checks'],'Joined requirement mismatch '+slot)
        else: require(not files and h['automatic_result']=='NO_SUBMISSION' and not h['copied_inventory'],'Missing submission mismatch '+slot)
        syntax=None
        if check_syntax and html is not None:
            p=InlineScripts();p.feed(html.decode());syntax=bool(p.blocks) and all(subprocess.run(['node','--check','-'],input=b.encode(),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10).returncode==0 for b in p.blocks)
        cs=[c for c in calls if c['slot']==slot]; nonerr=[c for c in cs if c['tool_error'] is False]; counts=collections.Counter(f for c in cs for f in c['flags']); ne_counts=collections.Counter(f for c in nonerr for f in c['flags'])
        per_slot.append({'slot':slot,'architecture':slot[-1],'submitted':html is not None,'auto_result':e['status'],'human_playable':h['human']['playable'],'human_functional_60':h['human']['functional_60'],'human_product_40':h['human']['product_40'],'duration_ms':e['agentDurationMs'],'bash_calls':len(cs),'bash_tool_errors':sum(c['tool_error'] is True for c in cs),'bash_missing_results':sum(c['tool_error'] is None for c in cs),'flags':dict(counts),'nonerror_flags':dict(ne_counts),'final_parse_only_pass':syntax})
    require(sum(r['submitted'] for r in per_slot)==38,'Submission count mismatch')
    aggregate={}
    for a in 'ABCD':
        rs=[r for r in per_slot if r['architecture']==a]; sub=[r for r in rs if r['submitted']]; nonpass=[r for r in sub if r['auto_result']!='PASS']
        f=sum((collections.Counter(r['flags']) for r in rs),collections.Counter());nf=sum((collections.Counter(r['nonerror_flags']) for r in rs),collections.Counter());runtime_flags=[k for k in MANUAL if k.startswith('runtime_')]
        aggregate[a]={'attempts':len(rs),'submissions':len(sub),'auto_pass':sum(r['auto_result']=='PASS' for r in rs),'human_playable':sum(r['human_playable']=='y' for r in rs),'bash_calls':sum(r['bash_calls'] for r in rs),'bash_tool_errors':sum(r['bash_tool_errors'] for r in rs),'flags':dict(f),'nonerror_flags':dict(nf),'nonpass_submissions':len(nonpass),'nonpass_submissions_with_syntax_positive':sum(r['nonerror_flags'].get('syntax_positive_output',0)>0 for r in nonpass),'submissions_with_all_pass_output':sum(r['flags'].get('all_pass_output_marker',0)>0 for r in sub),'nonpass_submissions_with_all_pass_output':sum(r['flags'].get('all_pass_output_marker',0)>0 for r in nonpass),'human_unplayable_submissions_with_all_pass_output':sum(r['human_playable']=='n' and r['flags'].get('all_pass_output_marker',0)>0 for r in sub),'reviewed_runtime_attempts':sum(f[k] for k in runtime_flags),'slots_with_reviewed_runtime_attempts':sum(any(r['flags'].get(k,0) for k in runtime_flags) for r in rs),'final_parse_measured':sum(r['final_parse_only_pass'] is not None for r in sub),'final_parse_pass':sum(r['final_parse_only_pass'] is True for r in sub)}
    d0=replay_initial_d024(z,sessions['024-D'],'024-D')
    # Verify the exact qualitative case assertions against archived text/source.
    def call(i):return ids[CASE_IDS[str(i)]]
    require('input.justPressed is not a function' in call(144)['_output'],'009-C mock failure missing')
    require('TypeError: input.justPressed is not a function' in json.dumps(slots['009-C']['verdict']),'009-C independent failure missing')
    require('this.justPressed = {}' in slots['009-C']['files']['index.html'].decode() and 'justPressed(code)' in slots['009-C']['files']['index.html'].decode(),'009-C name shadow evidence missing')
    require('Total lines: 1' in call(107)['_output'],'009-C wrong target evidence missing')
    require("'SyntaxError' in stderr or 'ReferenceError' in stderr" in call(146)['_command'] and 'No JS errors detected' in call(146)['_output'],'009-C weak browser smoke evidence missing')
    require('PASSED: 59 | FAILED: 4' in call(414)['_output'] and any(x['slot']=='024-D' and '63/63' in x['text'] for x in final_texts),'024-D claim/evidence mismatch not found')
    require('A move (strafe left, angle=0): pos=(2.50,5.30)' in call(413)['_output'],'024-D wrong strafe evidence missing')
    require('timestamp - lastTime;' in '\n'.join(l['text'] for l in d0['source_lines']),'024-D initial timing evidence missing')
    require('mX += -sinA; mY += cosA' in call(308)['_command'] and 'All movement tests passed' in call(308)['_output'],'019-C replica evidence missing')
    require('moveX += -sinA;' in slots['019-C']['files']['index.html'].decode(),'019-C final strafe evidence missing')
    require('ALL INTEGRATION CHECKS PASSED' in call(613)['_output'] and 'ALL INTEGRATION CHECKS PASSED' in call(614)['_output'],'034-C positive output missing')
    require('keys only work if uppercase' in human['034-C']['human']['notes'],'034-C human evidence missing')
    require('All checks passed!' in call(633)['_output'] and 'innerY' in json.dumps(slots['037-B']['verdict']),'037-B evidence missing')
    require('✓ No JS syntax errors' in call(58)['_output'] and human['005-B']['automatic_result']=='PASS' and human['005-B']['human']['playable']=='n','005-B evidence missing')
    case_calls={i:{k:v for k,v in ids[tid].items() if not k.startswith('_')} for i,tid in CASE_IDS.items()}
    return {'schema_version':1,'archive_sha256':archive_sha,'review_json_sha256':sha(joined_bytes),'review_csv_sha256':sha(Path(csvpath).read_bytes()) if csvpath else None,'frozen_sha':FROZEN,'locked_at':j['locked_at'],'integrity':{'frozen_source_hashes':len(manifest['repo']['hashes']),'verified_final_submission_hashes':38,'evaluation_records':40,'joined_rows':44,'repeat_rows':4,'csv_cross_checked':csv_checked,'sessions':195,'bash_calls':681,'node_parse_version':syntax_version},'tool_counts':dict(tool_counts),'aggregate':aggregate,'per_slot':per_slot,'manual_labels':{k:len(v) for k,v in MANUAL.items()},'case_calls':case_calls,'d024_initial_verified':d0,'named_non_html_write_calls':other_writes,'call_ledger':[{k:v for k,v in c.items() if not k.startswith('_')} for c in calls], 'limitations':['Lexical markers overlap and are not semantic test counts. Positive markers do not imply execution or validity.','Manual labels are archive-specific reviewed examples; standalone/data counts are lower bounds. Runtime candidate screening is not proof of exhaustive detection of arbitrary indirect execution.','No archived command or game was executed. Optional current Node parser check parses only final inline scripts; not historical runtime fidelity.','No changes to frozen verdicts. Human ratings are separate and only original reviews used.']}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('archive');p.add_argument('joined_json');p.add_argument('--csv');p.add_argument('--output',required=True);p.add_argument('--check-syntax',action='store_true');a=p.parse_args()
    out=analyze(a.archive,a.joined_json,a.csv,a.check_syntax);Path(a.output).write_text(json.dumps(out,indent=2,sort_keys=True)+'\n');print(json.dumps({'integrity':out['integrity'],'aggregate':out['aggregate'],'manual_labels':out['manual_labels'],'d024_initial':out['d024_initial_verified']},indent=2))
