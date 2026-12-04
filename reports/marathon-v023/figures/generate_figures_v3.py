from pathlib import Path
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import FancyBboxPatch
P=Path(__file__).parent/'assets'; P.mkdir(exist_ok=True)
ink='#172c3c'; muted='#53697b'; blue='#4076a3'; teal='#248578'; gold='#d3a049'; light='#e9eef2'
plt.rcParams.update({'font.family':'DejaVu Sans','font.size':11,'text.color':ink,'axes.labelcolor':ink,'xtick.color':muted,'ytick.color':muted,'axes.spines.top':False,'axes.spines.right':False,'axes.spines.left':False,'axes.spines.bottom':False,'figure.facecolor':'white','axes.facecolor':'white','savefig.facecolor':'white'})
def save(fig,name):
    fig.savefig(P/name,dpi=180,bbox_inches='tight',pad_inches=.2); plt.close(fig)
def heading(fig,t,sub):
    fig.text(.055,.95,t,fontsize=18,fontweight='bold',va='top'); fig.text(.055,.875,sub,fontsize=10,color=muted,va='top')
fig=plt.figure(figsize=(9,3.8)); ax=fig.add_axes([.04,.05,.92,.72]); ax.set_axis_off(); heading(fig,'The investigation at a glance','Fixed model and hardware · four execution policies · nine retrospective investigations')
for i,(v,l) in enumerate([('40','Autonomous attempts'),('4','Execution policies'),('14.9 h','Aggregate execution'),('2.05M','Observed output tokens'),('1,976','Recorded tool calls'),('9','Forensic investigations')]):
    x=(i%3)*.333; y=.68-(i//3)*.49
    ax.text(x+.025,y,v,fontsize=27,fontweight='bold',color=teal,va='center'); ax.text(x+.025,y-.18,l,fontsize=10,color=muted,va='center')
save(fig,'research-scope.png')
fig=plt.figure(figsize=(9,4.2)); heading(fig,'Four execution policies','A and B retain their implementation session; C and D use fresh sequential workers.'); ax=fig.add_axes([.045,.06,.91,.72]); ax.set_xlim(0,10); ax.set_ylim(0,4); ax.axis('off')
rows=[('A','Continuous',['Implement']),('B','Plan + implement',['Plan','Implement']),('C','Fresh workers',['Plan','Worker 1','Worker 2 … n']),('D','Workers + repair',['Plan','Worker 1 … n','Diagnose / review','Repair ≤ 2'])]
for j,(letter,label,steps) in enumerate(rows):
    y=3.45-j*.94; ax.text(.05,y,letter,fontweight='bold',fontsize=14,va='center'); ax.text(.46,y,label,fontsize=10,va='center'); x=2.65; widths=[min(2.2,max(1.05,len(s)*.09+.38)) for s in steps]
    if len(steps)==4: widths=[1.0,1.65,1.95,1.4]
    for i,(s,w) in enumerate(zip(steps,widths)):
        c=teal if 'Implement' in s or 'Worker' in s else blue if 'Plan' in s else muted
        ax.add_patch(FancyBboxPatch((x,y-.25),w,.5,boxstyle='round,pad=.035,rounding_size=.07',facecolor=c,edgecolor='none')); ax.text(x+w/2,y,s,color='white',ha='center',va='center',fontsize=9); x+=w
        if i<len(steps)-1: ax.annotate('',xy=(x+.28,y),xytext=(x+.05,y),arrowprops={'arrowstyle':'->','color':muted,'lw':1.2}); x+=.34
save(fig,'architectures.png')
fig,ax=plt.subplots(figsize=(8.8,4.5)); fig.subplots_adjust(left=.1,right=.96,bottom=.15,top=.75); heading(fig,'Effectiveness by execution policy','Ten attempts per policy · human playability and strict PASS are separate outcome measures'); x=np.arange(4); bars=[ax.bar(x-.18,[7,4,6,8],.34,color=teal,label='Human-rated playable'),ax.bar(x+.18,[4,2,3,2],.34,color=blue,label='Strict automated PASS')]; ax.set_xticks(x,['A · Continuous','B · Plan + implement','C · Fresh workers','D · Workers + repair'],fontsize=9); ax.set_ylim(0,10.6); ax.set_yticks(range(0,11,2)); ax.grid(axis='y',color=light); ax.set_axisbelow(True); ax.legend(loc='upper center',bbox_to_anchor=(.5,1.11),ncol=2,frameon=False,fontsize=10); [ax.bar_label(b,padding=3,fontsize=11,fontweight='bold') for b in bars]; save(fig,'outcomes.png')
fig,ax=plt.subplots(figsize=(8.8,4.8)); fig.subplots_adjust(left=.28,right=.93,bottom=.13,top=.75); heading(fig,'Execution efficiency','Aggregate minutes per successful outcome · includes unsuccessful attempts · lower is better'); y=np.arange(4); b1=ax.barh(y-.18,[10.53,24.90,60.24,44.60],.32,color=teal,label='Per playable application'); b2=ax.barh(y+.18,[18.44,49.80,120.49,178.39],.32,color=blue,label='Per strict PASS'); ax.set_yticks(y,['A · Continuous','B · Plan + implement','C · Fresh workers','D · Workers + repair']); ax.invert_yaxis(); ax.set_xlim(0,204); ax.set_xticks([0,40,80,120,160,200]); ax.grid(axis='x',color=light); ax.set_axisbelow(True); ax.legend(loc='upper center',bbox_to_anchor=(.47,1.14),ncol=2,frameon=False,fontsize=9); ax.bar_label(b1,fmt='%.1f',padding=4,fontsize=10); ax.bar_label(b2,fmt='%.1f',padding=4,fontsize=10); save(fig,'efficiency.png')
fig=plt.figure(figsize=(8.8,4.2)); heading(fig,'Preserving code is not preserving knowledge','Measured source retention and direct HTML read volume describe different properties.'); ax=fig.add_axes([.055,.16,.34,.57]); ax.axis('off'); ax.text(0,.84,'98.65%',fontsize=33,fontweight='bold',color=teal); ax.text(0,.63,'Incoming source lines retained',fontsize=11); ax.text(0,.48,'107 reconstructed later-worker\nboundaries in C and D',color=muted,fontsize=10,va='top'); ax.barh([.15],[1],height=.09,color=light); ax.barh([.15],[.9865],height=.09,color=teal); ax.set_xlim(0,1); ax.set_ylim(0,1); bx=fig.add_axes([.53,.17,.4,.55]); r=np.array([46226,110823,2259774,2262977])/46226; b=bx.barh(np.arange(4),r,color=blue); bx.set_yticks(np.arange(4),['A','B','C','D']); bx.invert_yaxis(); bx.set_xlim(0,60); bx.set_xticks([0,20,40,60]); bx.set_xlabel('Direct HTML read volume relative to A',fontsize=9); bx.grid(axis='x',color=light); bx.set_axisbelow(True); bx.bar_label(b,fmt='%.1f×',padding=3,fontsize=10); save(fig,'context.png')
fig=plt.figure(figsize=(8.8,3.6)); heading(fig,'Where repair effort went','44m 10s of total repair-worker elapsed time · ten invocations'); ax=fig.add_axes([.055,.32,.89,.38]); ax.axis('off'); total=2649.776; vals=[221.383,818.491,1609.902]; colors=[teal,blue,gold]; labels=['Two PASS conversions','Other repair work','Visual-only targets']; start=0
for v,c in zip(vals,colors):
    p=v/total*100; ax.barh([0],p,left=start,height=.4,color=c); ax.text(start+p/2,0,f'{p:.1f}%',ha='center',va='center',fontweight='bold',color='white' if c!=gold else ink,fontsize=11); start+=p
ax.set_xlim(0,100); ax.set_ylim(-.5,.5)
for i,(v,c,l) in enumerate(zip(vals,colors,labels)):
    fig.text(.055+i*.31,.22,'●',color=c,fontsize=14); fig.text(.079+i*.31,.223,l,fontsize=9.5); fig.text(.079+i*.31,.155,f'{int(round(v))//60}m {int(round(v))%60:02d}s',fontsize=11,fontweight='bold')
fig.text(.055,.035,'Visual-only targets showed no net check-count improvement; pre-repair playability was not assessed.',fontsize=9,color=muted); save(fig,'repair-cost.png')
