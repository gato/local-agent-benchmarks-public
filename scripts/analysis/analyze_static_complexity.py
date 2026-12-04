#!/usr/bin/env python3
"""Static AST metrics for frozen v023; never executes submitted JavaScript.
Requires Python 3.9+, Node and Acorn 8.x (pass --acorn an installed module path).
Output is aggregate only; architecture breakdown should stay unread until blind lock.
"""
import argparse, collections, hashlib, json, statistics, subprocess, zipfile
from html.parser import HTMLParser
from pathlib import Path
ROOT='marathon-v023/'
REV='4aa67587215c5d31f8136211a09a1a2d1030e3e3'
class HTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=False); self.scripts=[]; self.current=None
    def handle_starttag(self,tag,attrs):
        if tag=='script':
            a=dict(attrs); self.current=[] if not a.get('src') and a.get('type','').lower() in ('','text/javascript','application/javascript','module') else None
            self.module=a.get('type')=='module'
    def handle_data(self,data):
        if self.current is not None: self.current.append(data)
    def handle_endtag(self,tag):
        if tag=='script' and self.current is not None:
            self.scripts.append({'code':''.join(self.current),'module':self.module}); self.current=None
JS=r'''
const fs=require('fs'), acorn=require(process.argv[1]);
const rows=JSON.parse(fs.readFileSync(0,'utf8'));
const funcs=new Set(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression']);
const decisions=new Set(['IfStatement','ForStatement','ForInStatement','ForOfStatement','WhileStatement','DoWhileStatement','CatchClause','ConditionalExpression']);
function analyze(row){
 let m={scripts:row.scripts.length,js_bytes:0,js_nonblank_lines:0,ast_nodes:0,functions:0,decision_points:0,top_level_statements:0,top_level_variable_bindings:0,classes:0,try_statements:0,max_function_lines:0,max_function_decisions:0,functions_ge_10_decisions:0,max_control_nesting:0,parse_errors:0,lexical_tokens:0,comment_bytes:0,wrapper_functions:0,max_nonwrapper_function_lines:0,max_nonwrapper_function_decisions:0};
 for(const s of row.scripts){
  m.js_bytes+=Buffer.byteLength(s.code); m.js_nonblank_lines+=s.code.split(/\r?\n/).filter(x=>x.trim()).length;
  let ast;const comments=[],tokens=[];try{ast=acorn.parse(s.code,{ecmaVersion:'latest',sourceType:s.module?'module':'script',locations:true,onComment:comments,onToken:tokens});}catch(e){m.parse_errors++;continue;}
  m.lexical_tokens+=tokens.filter(t=>t.type.label!=='eof').length; m.comment_bytes+=comments.reduce((sum,c)=>sum+Buffer.byteLength(s.code.slice(c.start,c.end)),0);
  const wrappers=new Set(ast.body.filter(n=>n.type==='ExpressionStatement'&&n.expression.type==='CallExpression'&&funcs.has(n.expression.callee.type)).map(n=>n.expression.callee));
  m.wrapper_functions+=wrappers.size;
  m.top_level_statements+=ast.body.length;
  m.top_level_variable_bindings+=ast.body.filter(x=>x.type==='VariableDeclaration').reduce((n,x)=>n+x.declarations.length,0);
  function walk(n,f,depth){if(!n||typeof n.type!=='string')return;
   m.ast_nodes++;
   let own=funcs.has(n.type)?{d:0}:null;
   if(own){m.functions++;m.max_function_lines=Math.max(m.max_function_lines,n.loc.end.line-n.loc.start.line+1);f=own;depth=0;}
   let control=decisions.has(n.type)||n.type==='SwitchStatement';
   let d=decisions.has(n.type)||(n.type==='SwitchCase'&&n.test!==null)||(n.type==='LogicalExpression'&&['&&','||','??'].includes(n.operator));
   if(d){m.decision_points++;if(f)f.d++;}
   if(control){depth++;m.max_control_nesting=Math.max(m.max_control_nesting,depth);}
   if(n.type==='ClassDeclaration'||n.type==='ClassExpression')m.classes++;
   if(n.type==='TryStatement')m.try_statements++;
   for(const [k,v] of Object.entries(n)){if(k==='loc')continue;if(Array.isArray(v)){for(const x of v)walk(x,f,depth);}else if(v&&typeof v==='object')walk(v,f,depth);}
   if(own){if(!wrappers.has(n)){m.max_nonwrapper_function_lines=Math.max(m.max_nonwrapper_function_lines,n.loc.end.line-n.loc.start.line+1);m.max_nonwrapper_function_decisions=Math.max(m.max_nonwrapper_function_decisions,own.d);}m.max_function_decisions=Math.max(m.max_function_decisions,own.d);if(own.d>=10)m.functions_ge_10_decisions++;}
  }
  walk(ast,null,0);
 }
 return m;
}
process.stdout.write(JSON.stringify({parser:acorn.version,rows:rows.map(analyze)}));
'''
def sha(b):return hashlib.sha256(b).hexdigest()
def require(x,msg):
    if not x:raise ValueError(msg)
def summarize(rows):
    result={'n':len(rows)}
    for key in rows[0]:
        vals=[r[key] for r in rows];result[key]={'median':statistics.median(vals),'min':min(vals),'max':max(vals),'sum':sum(vals)}
    return result

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('archive',type=Path);p.add_argument('--acorn',default='acorn');p.add_argument('--output',type=Path,required=True);args=p.parse_args()
    payload=[]; arms=[]; statuses=[]; sizes=[]
    with zipfile.ZipFile(args.archive) as z:
        names=z.namelist();require(len(names)==len(set(names)),'Duplicate members')
        read=lambda n:json.loads(z.read(n))
        man=read(ROOT+'manifest.json');summary=read(ROOT+'summary.json');require(man['repo']['sha']==summary['frozenSha']==REV,'Revision mismatch');require(man['verifierVersion']=='0.2.3','Verifier mismatch')
        for path,digest in man['repo']['hashes'].items():require(sha(z.read('repository/'+path))==digest,'Source mismatch')
        slots={s['key']:s['architecture'] for s in man['order']};require(len(slots)==40 and collections.Counter(slots.values())==dict.fromkeys('ABCD',10),'Schedule mismatch')
        sr={f"{r['slot']:03d}-{r['arch']}":r for r in summary['rows']};require(set(sr)==set(slots),'Summary schedule mismatch')
        seen=set()
        for name in sorted(names):
            if not name.endswith('/final-evaluation/evaluation.json'):continue
            slot=name.split('/')[2];require(slot in slots and slot not in seen,'Evaluation identity');seen.add(slot);e=read(name);arm=slots[slot]
            require(e['architecture']==arm and e['gitRevision']==REV and e['submissionUnchanged'] is True and e['status']==sr[slot]['evaluationStatus'],'Evaluation mismatch')
            if e['status']=='NO_SUBMISSION':continue
            base=name.removesuffix('final-evaluation/evaluation.json');raw=z.read(base+'submission/index.html');v=read(base+'final-evaluation/verdict.json')
            require(e['submissionBefore']['files']==1 and e['submissionBefore']['bytes']==len(raw),'Layout mismatch');require(v['version']=='0.2.3' and v['result']==e['status']==e['verdict']['result'] and sha(b'index.html'+raw)==v['submission_sha256']==e['verdict']['submissionSha256'],'Verdict/hash mismatch')
            h=HTML();h.feed(raw.decode('utf-8'));h.close();require(h.scripts,'No inline scripts');payload.append({'scripts':h.scripts});arms.append(arm);statuses.append(e['status']);sizes.append(len(raw))
        require(seen==set(slots) and len(payload)==38 and statuses.count('PASS')==11,'Unexpected cohort')
    proc=subprocess.run(['node','-e',JS,args.acorn],input=json.dumps(payload),text=True,capture_output=True,check=True,timeout=60)
    data=json.loads(proc.stdout);require(len(data['rows'])==len(payload),'Parser row count mismatch')
    rows=data['rows'];require(all(r['parse_errors']==0 for r in rows),'Parse errors; do not aggregate partial ASTs')
    for r,size in zip(rows,sizes):
        r['html_bytes']=size;r['decisions_per_1000_ast_nodes']=round(1000*r['decision_points']/r['ast_nodes'],4);r['decisions_per_function_proxy']=round(r['decision_points']/max(r['functions'],1),4)
    result={'schema_version':1,'archive_sha256':sha(args.archive.read_bytes()),'frozen_revision':REV,'parser':data['parser'],'node_version':subprocess.check_output(['node','--version'],text=True).strip(),'verified_source_files':len(man['repo']['hashes']),'verified_submissions':len(rows),'missing_submissions':2,'pooled':summarize(rows),'by_architecture':{a:summarize([r for r,b in zip(rows,arms) if a==b]) for a in 'ABCD'},'by_verdict':{s:summarize([r for r,b in zip(rows,statuses) if (b=='PASS')==(s=='PASS')]) for s in ['PASS','non_PASS']}}
    args.output.write_text(json.dumps(result,indent=2,sort_keys=True)+'\n')
    print('Validated 40 evaluations, 38 submissions; aggregate metrics written. Do not inspect architecture breakdown before locking blind scores.')
if __name__=='__main__':main()
