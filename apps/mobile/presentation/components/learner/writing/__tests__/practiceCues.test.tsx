import React from 'react';
import { createHash } from 'node:crypto';
import { render, fireEvent, screen } from '@testing-library/react-native';
import { WritingCanvas } from '../WritingCanvas';
import { resolveWritingFeedback, presentTopPrediction, type RecognitionState } from '../recognitionPresentation';
import { translateText } from '../../../../localization/core';
import { matchedShape } from '../../../../../test-utils/v4Shape';
import { writingClassId } from '../../../../../content/writingMastery';
import { auditCheck } from '../../../../../application/characterActivities/writingAudit';
import { prepareBayaInputs } from '../../../../../ml/writingRecognition';
import { isV8 } from '../../../../../ml/bayaModelConfig';

const size = {width:320,height:200};
const paths = [[{x:.32,y:.45},{x:.5,y:.68},{x:.66,y:.41}], [{x:.5,y:.15}], [{x:.51,y:.99}]];
const hints = {extras:[{x:.5,y:.89,width:.04,height:.05}],tinyEdge:false};
function message(state: RecognitionState, targetClass='la', assessment=false) {
  const result=resolveWritingFeedback(state,{guided:true,assessment,targetClass});
  expect(result.prediction).toBeUndefined();
  expect(result.target).toBeUndefined();
  expect(translateText('tl',result.message)).not.toBe(translateText('en',result.message));
  return result.message;
}
it('prioritizes detached marks and never displays practice details in an assessment',()=>{
  const state={status:'rejected',reason:'wrong-character'} as const;
  const props={targetClass:'ba',guided:true,hints};
  const extra=resolveWritingFeedback(state,{...props,assessment:false});
  expect(extra.message).toContain('circled');
  expect(translateText('tl',extra.message)).toContain('bilog');
  expect(resolveWritingFeedback(state,{...props,assessment:true})).toEqual({message:message(state,'ba',true)});
  expect(message(state)).toContain('main shape');
  expect(message(state,'ga',true)).toBe(message(state,'ba',true));
});
it('gives actionable input and shape hints in both languages',()=>{
  for(const target of ['la','ba'])
    expect(message({status:'rejected',reason:'invalid-handwriting'},target)).toContain('width');
  expect(message({status:'too-small'})).toContain('malaki');
  expect(message({status:'rejected',reason:'validated-non-baybayin'})).toContain('whole');
  expect(message({status:'uncertain'})).toContain('Finish');
});
if(isV8) {
  it.each([['be_bi','above'],['bo_bu','below'],['b','bottom right']])('shows placement for %s only in practice',(label,where)=>{
    for (const outcome of ['missing modifier','incorrect modifier'] as const) {
      const prediction=presentTopPrediction({label,classIndex:writingClassId(label),probability:.999});
      const shapeReason={...matchedShape,passed:false,v8:{...matchedShape.v8!,markIssue:outcome,outcome}};
      const state={status:'success',accepted:false,shapeReason,prediction} as const;
      expect(message(state,label)).toContain(where);
      expect(message(state,label,true)).toBe('Check the marks and their positions.');
      const check=auditCheck('quiz',label,false,paths,size,'structure-retry',[{...prediction,shape:shapeReason}]);
      expect(JSON.parse(JSON.stringify(check))).toMatchObject({predicted:label,target:label,subtype:outcome,
        raw:.999,validity:expect.any(Number),similarity:expect.any(Number),geometry:expect.any(Number),
        bend:expect.any(Number),references:expect.arrayContaining([expect.objectContaining({fusion:expect.any(Number)})])});
    }
  });
  it('keeps every display layer out of direct vector inputs',()=>{
    const capture=()=>{
      const vector=prepareBayaInputs(paths,size);
      return [vector.ink,vector.imageData].map(v=>createHash('sha256').update(v).digest('hex'));
    };
    const before=capture();
    const check=auditCheck('practice','be_bi',true,paths,size,'low-confidence');
    expect(check?.hints?.extras).toHaveLength(1);
    expect(check?.hints?.tinyEdge).toBe(true);
    const props={compact:false,strokes:paths,onChange:jest.fn()};
    const view=render(<WritingCanvas {...props} practice={check?.hints}/>);
    fireEvent(screen.getByTestId('writing-canvas'),'layout',{nativeEvent:{layout:size}});
    expect(screen.queryByTestId('practice-placement')).toBeNull();
    expect(screen.queryByTestId('practice-proportion')).toBeNull();
    expect(screen.getByTestId('practice-extra')).toBeTruthy();
    expect(capture()).toEqual(before);
    view.rerender(<WritingCanvas {...props}/>);
    expect(screen.queryByTestId('practice-proportion')).toBeNull();
    expect(screen.queryByTestId('practice-extra')).toBeNull();
    expect(capture()).toEqual(before);
  });
}
