import torch
from torch import nn
import torch.nn.functional as F

class CBAM(nn.Module):
    def __init__(self,c):
        super().__init__()
        self.channel=nn.Sequential(nn.Conv2d(c,c//16,1),nn.ReLU(),nn.Conv2d(c//16,c,1))
        self.spatial=nn.Conv2d(2,1,7,padding=3,bias=False)

    def forward(self,x):
        a=self.channel(x.mean((2,3),keepdim=True))
        b=self.channel(x.amax((2,3),keepdim=True))
        x=x*torch.sigmoid(a+b)
        descriptor=torch.cat((x.mean(1,keepdim=True),x.amax(1,keepdim=True)),1)
        return x*torch.sigmoid(self.spatial(descriptor))


class Pyramid(nn.Module):
    # 160 / 32 = 5. Overlapping windows cover every cell even when 5 is indivisible.
    windows=((5,5),(3,2),(2,1))
    def __init__(self):
        super().__init__()
        self.reduce=nn.Conv2d(512,64,1)
        self.project=nn.Linear(64*(1+4+16),512)

    def forward(self,x):
        x=F.relu(self.reduce(x))
        # Level, row, column, channel order also used by the LiteRT graph.
        parts=[F.avg_pool2d(x,k,s).permute(0,2,3,1).flatten(1) for k,s in self.windows]
        return F.relu(self.project(torch.cat(parts,1)))


def add_enhancements(net):
    for i in globals().get('ATTENTION_STAGES',(2,3)):
        if i not in (1,2,3,4):
            raise ValueError('Unsupported placement')
        net.after[str(i)]=CBAM(64*2**(i-1))
    if globals().get('USE_PYRAMID',True):
        net.pool=Pyramid()
