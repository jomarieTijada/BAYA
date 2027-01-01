"""Read physical FlatBuffer indices, distinct from LiteRT JavaScript output slots."""
from pathlib import Path
import json
import tflite

bundle=Path("apps/mobile/model-bundles/v7a-standard")
contract=json.loads((bundle/'model_contract.json').read_bytes())
model=tflite.Model.GetRootAsModel((bundle/'modelv7.tflite').read_bytes(),0)
assert model.SubgraphsLength()==1
graph=model.Subgraphs(0)
def tensor(i):
    t=graph.Tensors(i)
    assert t.Type()==tflite.TensorType.FLOAT32
    return dict(name=t.Name().decode(),index=int(i),dtype='float32',shape=t.ShapeAsNumpy().tolist())
inputs=[tensor(i) for i in graph.InputsAsNumpy()]
outputs=[tensor(i) for i in graph.OutputsAsNumpy()]
assert inputs==[contract['input']] and outputs==contract['outputs']
print(inputs,outputs)
