import React from 'react';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import type { Target } from '../../../../content/wordLevel';

// Original, local picture cues. The words and context remain usable without an image.
export function WordCue({ target }: { target: Target }) {
  let art;
  switch (target) {
    case 'BATA':
      art = (
        <>
          <Circle cx={50} cy={36} r={30} fill="#E8AF79" />
          <Path d="M20 32 Q16 2 52 3 Q86 3 80 34 Q64 32 60 18 Q47 34 20 32Z" fill="#60341F" />
          <Circle cx={40} cy={39} r={3} fill="#402312" />
          <Circle cx={60} cy={39} r={3} fill="#402312" />
          <Path d="M41 49 Q50 58 59 49" fill="none" stroke="#803E29" strokeWidth={3} />
        </>
      );
      break;
    case 'MATA':
      art = (
        <>
          <Path d="M8 38 Q50 -7 92 38 Q50 83 8 38Z" fill="white" stroke="#644028" strokeWidth={4} />
          <Circle cx={50} cy={38} r={19} fill="#419995" />
          <Circle cx={50} cy={38} r={11} fill="#32251D" />
          <Circle cx={55} cy={32} r={4} fill="white" />
        </>
      );
      break;
    case 'HALAMAN':
      art = (
        <>
          <Path d="M50 49 Q48 12 17 13 Q18 42 50 42 M50 33 Q50 4 83 6 Q80 32 50 33" fill="#42914A" />
          <Path d="M50 51 L50 25" stroke="#376B32" strokeWidth={4} />
          <Path d="M27 44 H73 L66 73 H34Z" fill="#BD5621" />
          <Path d="M24 42 H76 V51 H24Z" fill="#F58A3C" />
        </>
      );
      break;
    case 'WATAWAT':
      art = (
        <>
          <Path d="M25 9 V73" stroke="#60462C" strokeWidth={5} />
          <Path d="M27 12 C45 0 64 27 88 12 V48 C64 63 45 36 27 48Z" fill="#D94E36" />
          <Circle cx={25} cy={8} r={6} fill="#EA9E1B" />
        </>
      );
      break;
    case 'IBON':
      art = (
        <>
          <Path d="M21 42 L6 27 L10 59 L35 54" fill="#216D96" />
          <Ellipse cx={46} cy={44} rx={30} ry={24} fill="#44A7CB" />
          <Circle cx={66} cy={27} r={20} fill="#44A7CB" />
          <Circle cx={72} cy={23} r={4} fill="#242727" />
          <Path d="M84 25 L98 31 L84 36Z" fill="#D7780D" />
          <Path d="M22 44 Q43 70 60 40 Q47 30 22 44" fill="#196F9D" />
        </>
      );
      break;
    case 'ASO':
      art = (
        <>
          <Path d="M30 14Q4 6 6 46Q8 64 26 43 M70 14Q96 6 94 46Q92 64 74 43" fill="#814323" />
          <Ellipse cx={50} cy={37} rx={32} ry={31} fill="#EEAB60" />
          <Circle cx={37} cy={32} r={4} fill="#392722" />
          <Circle cx={63} cy={32} r={4} fill="#392722" />
          <Ellipse cx={50} cy={61} rx={8} ry={13} fill="#E36860" />
          <Ellipse cx={50} cy={50} rx={20} ry={12} fill="#FFF2D6" />
          <Ellipse cx={50} cy={45} rx={9} ry={6} fill="#392722" />
        </>
      );
      break;
    default:
      return null;
  }
  return (
    <Svg width={82} height={64} viewBox="0 0 100 78" accessible={false}>
      {art}
    </Svg>
  );
}
