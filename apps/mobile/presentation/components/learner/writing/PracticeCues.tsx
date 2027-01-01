import React from 'react';
import { View, StyleSheet } from 'react-native';
import type { PracticeInk } from '../../../../application/characterActivities/practiceInk';

// Only submitted extra marks get a retry hint. There is no drawing zone.
export function PracticeCues({ hints }: { hints: PracticeInk }) {
  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
    {hints.extras.map((p,i) => <View key={i} testID="practice-extra" style={{
      position:'absolute', left:`${p.x*100}%`, top:`${p.y*100}%`,
      width:`${p.width*100}%`, height:`${p.height*100}%`,
    }}>
      <View style={styles.extra}/>
    </View>)}
  </View>;
}
const styles = StyleSheet.create({
  extra:{position:'absolute',left:-5,right:-5,top:-5,bottom:-5,borderStyle:'dashed',
    borderWidth:2,borderRadius:60,borderColor:'#B66004',backgroundColor:'rgba(255,174,35,0.17)'},
});
