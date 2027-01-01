import torch
from torch import nn
import torch.nn.functional as F
from torchvision.models import resnet18,ResNet18_Weights

class Candidate(nn.Module):
    def __init__(self,pretrained):
        super().__init__()
        try:
            self.encoder=resnet18(weights=ResNet18_Weights.IMAGENET1K_V1 if pretrained else None)
        except Exception as exc:
            raise RuntimeError("ImageNet initialization unavailable. Restore the torchvision cache or explicitly disable PRETRAINED for BOTH runs.") from exc
        self.encoder.fc=nn.Identity()
        self.class_dropout=nn.Dropout(globals().get('DROPOUT',.2))
        self.embedding_dropout=nn.Dropout(globals().get('DROPOUT',.2))
        self.classifier=nn.Linear(512,NUM_CLASSES)
        self.embedding=nn.Linear(512,EMBED_DIM)
        self.validity=nn.Linear(512,1)
        self.pool=nn.Sequential(nn.AdaptiveAvgPool2d(1),nn.Flatten())
        self.after=nn.ModuleDict()
        if VARIANT=='B':
            add_enhancements(self)

    def forward(self,x):
        e=self.encoder
        x=e.maxpool(e.relu(e.bn1(e.conv1(x))))
        for i,block in enumerate((e.layer1,e.layer2,e.layer3,e.layer4),1):
            x=block(x)
            if str(i) in self.after:
                x=self.after[str(i)](x)
        h=self.pool(x)
        return (self.classifier(self.class_dropout(h)),
                F.normalize(self.embedding(self.embedding_dropout(h)),dim=1),self.validity(h))
