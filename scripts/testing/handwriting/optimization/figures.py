"""Figures use counts and direct labels to avoid implying independent trials."""
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap
import numpy as np
import pandas as pd
from pathlib import Path

OUT = Path('docs/verification/handwriting-optimization')
COLORS = ['#16647a','#bd5227','#283752']


def table(name):
    return pd.read_csv(OUT/(name+'.csv'))


def draw():
    plt.rcParams.update({'font.size':10,'axes.spines.right':False,'axes.spines.top':False,
                         'axes.edgecolor':'#adb5c0','figure.facecolor':'white','text.color':'#152942'})
    fig,(a,b)=plt.subplots(1,2,figsize=(12,5),layout='constrained',width_ratios=[1.1,1])
    overview=table('overview').query("split=='external'")
    gates=['n','top1','ocr_gate','valid_gate','accepted']
    y=np.arange(len(gates))
    for i,(_,r) in enumerate(overview.iterrows()):
        bar=a.barh(y+i*.34, r[gates].astype(int),.32,color=COLORS[i],label=['Active 7.2 px','Trial 9 px'][i])
        a.bar_label(bar,padding=4)
    a.set_yticks(y+.17,['Originals','OCR match','Match at 80% or higher','Also passed validity','Accepted'])
    a.invert_yaxis()
    a.set(xlim=(0,680),xlabel='External prompts (count)')
    a.set_title('A   Where attempts stop',loc='left',fontweight='bold')
    a.legend(frameon=False,loc='lower right')
    fam=table('families').query("split=='external'").pivot(index='family',columns='profile',values='accepted_fraction')
    for i,k in enumerate(('desktop','trial')):
        bars=b.barh(y+i*.34,100*fam[k],.32,color=COLORS[i])
        b.bar_label(bars,fmt='%.1f%%',padding=4)
    b.set_yticks(y+.17,[k.title() for k in fam.index])
    b.invert_yaxis()
    b.set(xlim=(0,108),xlabel='Prompt acceptance (%)')
    b.set_title('B   Recognition by family',loc='left',fontweight='bold')
    fig.suptitle('External handwriting   /   590 unreviewed attempts from two archives',fontsize=15,fontweight='bold')
    fig.savefig(OUT/'gates.png',dpi=190,bbox_inches='tight')
    plt.close(fig)

    cap=table('capture').query("mode=='capture'")
    fig,(a,b)=plt.subplots(1,2,figsize=(12,6),layout='constrained')
    for i,split in enumerate(['frozen','replay','external']):
        d=cap[cap.split==split].set_index('variant')
        y=np.arange(len(d))
        a.scatter(d.accepted,y+(i-1)*.19,label=['Validation','Regression','External'][i],
                  marker=['o','s','^'][i],s=28,color=COLORS[i])
        c=table('calibration').query("profile=='desktop' and split==@split and n>0")
        b.plot(c.confidence,c.accuracy,marker=['o','s','^'][i],color=COLORS[i])
    a.set_yticks(y,d.index)
    a.set(xlim=(-1,61),xlabel='Accepted of 59')
    a.grid(axis='x',alpha=.22)
    a.legend(frameon=False,loc='lower center')
    a.set_title('A   One anchor per class per collection',loc='left',fontweight='bold')
    b.plot([0,1],[0,1],ls='--',color='#768390',lw=1)
    b.set(xlim=(0,1.02),ylim=(0,1.02),xlabel='Mean raw top probability',ylabel='Fraction matching the prompt')
    b.set_title('B   Active OCR reliability by confidence bin',loc='left',fontweight='bold')
    b.set_aspect('equal')
    fig.savefig(OUT/'capture.png',dpi=190,bbox_inches='tight')
    plt.close(fig)

    c=table('confusion').query("split=='external' and profile=='desktop'").set_index('target')
    labels=list(c.index)
    mat=c[labels].to_numpy()
    fig,ax=plt.subplots(figsize=(13,12),layout='constrained')
    ax.imshow(mat,cmap=ListedColormap(['white','#bddfe1','#54a3ac','#227384','#143958']),
              norm=plt.matplotlib.colors.BoundaryNorm([-.5,.5,1.5,3.5,6.5,127],5))
    ax.set_xticks(range(60),labels,rotation=90,fontsize=8)
    ax.tick_params(axis='x', pad=7)
    ax.set_yticks(range(60),labels,fontsize=8)
    for i,j in zip(*np.nonzero(mat)):
        ax.text(j,i,str(mat[i,j]),ha='center',va='center',fontsize=7,color='white' if mat[i,j]>=4 else '#11273e')
    ax.set(xlabel='Top prediction',ylabel='Prompt or synthetic control')
    ax.set_title('Active V6   /   External prompts (10 per class) and 126 synthetic No Class controls',
                 fontsize=13,fontweight='bold',loc='left',pad=12)
    fig.savefig(OUT/'confusion.png',dpi=180,bbox_inches='tight')
    plt.close(fig)


if __name__=='__main__':
    draw()
