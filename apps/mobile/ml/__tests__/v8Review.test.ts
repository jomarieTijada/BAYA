import { createHash } from 'node:crypto';
import { matchedShape, perfectPair } from '../../test-utils/v4Shape';
import { auditCheck, verificationDetail } from '../../application/characterActivities/writingAudit';
import { isValidWritingResult, writingClassId } from '../../content/writingMastery';
import { BAYA_CLASS_LABELS } from '../bayaClassLabels';
import { v8 } from '../bayaBundle';
import { isV8Review } from '../bayaModelConfig';
import { preprocessBayaImageWithTransform } from '../bayaPreprocessing';
import { v8Policy as rule } from '../bayaQuizHistory.json';
import { decide, fusion, validV8, type Evidence } from '../v8/decision';

const strong = { raw: .99, validity: .95 };
const borderline = { ...perfectPair, snn: .05, ssim: .05 };
function nearMiss(): Evidence {
  return {
    geometry: 2, bend: 2, markIssue: null,
    graphDeltas: Array.from({length: 4}, () => [0,0,0,0,0]),
    pairs: Array.from({length: 4}, () => ({ ...borderline })),
  };
}

it('requires two strong heads, unchanged structure on the same pair, and all original gates', () => {
  const e = nearMiss();
  expect(fusion(borderline,rule)).toBeCloseTo(.715);
  expect(decide(e,rule).index).toBe(-1);
  expect(decide(e,rule,strong).index).toBe(0);
  for (const scores of [{raw:.989,validity:1},{raw:1,validity:.949},{raw:NaN,validity:1}])
    expect(decide(e,rule,scores).index).toBe(-1);
  for (const change of [{graphDeltas:undefined},{geometry:9.01},{bend:9.01},{markIssue:'missing modifier' as const}])
    expect(decide({...e,...change},rule,strong).index).toBe(-1);
  for (let k=0;k<5;k++) {
    const changed=nearMiss();
    for (const row of changed.graphDeltas!) row[k]=1;
    expect(decide(changed,rule,strong).index).toBe(-1);
  }
  e.graphDeltas![0][2]=1;
  for (const p of e.pairs.slice(1)) p.local=0;
  expect(decide(e,rule,strong).index).toBe(-1);
  e.pairs[3]=perfectPair;
  e.graphDeltas![0][2]=0;
  expect(decide(e,rule,strong).index).toBe(3);
});

if (v8) {
  it.each(BAYA_CLASS_LABELS)('preserves frozen quiz scoring and rechecks review evidence for %s', label => {
    const shape = {...matchedShape, v8:{...nearMiss(),outcome:'accepted' as const},
      snn:borderline.snn,foregroundSSIM:2*borderline.ssim-1,fusion:fusion(borderline,rule)};
    const top = {label,classIndex:writingClassId(label),probability:.999,shape};
    expect(validV8(shape,rule)).toBe(false);
    expect(validV8(shape,rule,top.probability)).toBe(true);
    expect(isValidWritingResult(label,[top])).toBe(isV8Review);
    expect(isValidWritingResult(label,[{...top,probability:.98}])).toBe(false);
  });

  it('records failed stages without guessing the defect or storing quiz ink by default',()=>{
    const shape={...matchedShape,passed:false,v8:{...nearMiss(),outcome:'uncertain drawing' as const}};
    const top={label:'a',classIndex:0,probability:.995,shape};
    expect(verificationDetail(top).subtype).toBe('fusion');
    shape.v8.bend=10;
    expect(verificationDetail(top).subtype).toBe('curvature-profile');
    const strokes=[[{x:.1,y:.1},{x:.3,y:.2},{x:.6,y:.5}]];
    const check=auditCheck('quiz','a',false,strokes,{width:320,height:200},'validated-non-baybayin',
      [{label:'no_class',classIndex:59,probability:.91}]);
    expect(check).toMatchObject({predicted:'no_class',points:3,extent:160,guided:false});
    expect(check).not.toHaveProperty('paths');
  });

  // SHA-256 of reference_runtime.render and tensor_for on transparent L + detached dot.
  it.each([
    [16,1,'c36737596eea0b516123212ae71c6275665d36214739a2a9d81dc3c7396f88f7','e2b2341181e7fda55f08af7b3be1cf2432bd339c502e071eee28b05cf7153ac7'],
    [40,3,'e0570ec19367dcdd7676086c08e6036c83cd529c19fb11ede0eeeead1e284f89','05601f8754a28e949b237700ca1fa7fb3dddc78f73eabd6d8128ee28f2998678'],
    [80,5,'caf6543deeabbb0ef0aa6fb1a3665578fd8d987cc1559ca77b365a51568d3e65','ab4574e3f5a15e195da2774a814feb3dee2c1eb61c1f3945e6f79b783028fd2d']
  ] as const)('matches frozen raster bounds and thickness at span %i', (s,w,mask,tensor)=>{
    const data=new Uint8Array(144*160*4);
    function box(x:number,y:number,width:number,height:number) {
      for(let i=x;i<x+width;i++) for(let j=y;j<y+height;j++) data[4*(j*160+i)+3]=255;
    }
    box(18,34,w,s);
    box(18,34+s-w,s,w);
    box(24,16,w+2,w+2);
    const result=preprocessBayaImageWithTransform({data,width:160,height:144});
    expect(createHash('sha256').update(result.ink).digest('hex')).toBe(mask);
    expect(createHash('sha256').update(result.imageData).digest('hex')).toBe(tensor);
  });
}
