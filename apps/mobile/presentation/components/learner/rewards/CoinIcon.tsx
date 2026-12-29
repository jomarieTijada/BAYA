import React from 'react';
import {Image} from 'react-native';

export function CoinIcon({size=18}:{size?:number}) {
  return <Image accessible={false} source={require('../../../../assets/icons/coin-gold.png')}
    style={{width:size,height:size}} resizeMode="contain" />;
}
