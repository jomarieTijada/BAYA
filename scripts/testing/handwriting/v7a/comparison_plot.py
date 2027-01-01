"""Summarize measured original handwriting outcomes without identifiable data."""
import json
from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.ticker import PercentFormatter

dest=Path("docs/verification/v7a-standard")
keys=['v6-final','v6-final-topology','v7a-standard']
data=[json.loads((dest/(k+'.json')).read_bytes()) for k in keys]
fig,axes=plt.subplots(1,2,figsize=(10,3.6),sharey=True)
fig.subplots_adjust(left=.17, right=.94, bottom=.19, top=.73, wspace=.24)
fig.text(.04,.91,'Recognition on the same original handwriting',fontsize=16,weight='bold',color='#122D3A')
fig.text(.04,.835,'Top-1 identifies the prompted label. Acceptance also requires all grading checks.',fontsize=10,color='#294758')
for ax,split in zip(axes,['diagnostic','external']):
    stats=[r[split]['original'] for r in data]
    ax.set_title(('Reused diagnostics' if split=='diagnostic' else 'Screened external')+'   n = '+str(stats[0]['n']),loc='left',fontsize=11)
    for off,key,color,name in [(.17,'top1_correct','#476A93','Top-1'),(-.17,'accepted','#13735D','Accepted')]:
        x=[r[key]/r['n'] for r in stats]
        rectangles=ax.barh([2+off,1+off,off],x,height=.27,color=color,label=name)
        ax.bar_label(rectangles,labels=[f'{v:.1%}' for v in x],padding=3,fontsize=9)
    ax.set_xlim(0,1.21)
    ax.set_yticks([2,1,0],['V6 spatial','V6 topology','V7A Standard'])
    ax.set_xticks([0,.5,1])
    ax.xaxis.set_major_formatter(PercentFormatter(1))
    ax.set_axisbelow(True)
    ax.grid(axis='x',color='#D9E4E7')
    ax.tick_params(length=0,labelsize=9)
    ax.spines[:].set_visible(False)
axes[0].legend(loc='lower left',bbox_to_anchor=(-.03,-.41),frameon=False,ncol=2)
fig.text(.52,.046,'Provisional labels. Writer independence unverified.',fontsize=9,color='#405568')
fig.savefig(dest/'comparison.png',dpi=160,facecolor='white')
