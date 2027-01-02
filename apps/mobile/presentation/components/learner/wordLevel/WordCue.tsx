import { Image } from 'expo-image';
import React from 'react';
import { exampleArtwork } from '../../../../content/exampleArtwork';

export function WordCue({ target, small, fill }: { target: string; small?: boolean; fill?: boolean }) {
  const source = exampleArtwork(target);
  if (source === undefined) return null;
  return (
    <Image
      testID={`word-cue-${target.toUpperCase()}`}
      accessible={false}
      source={source}
      contentFit="contain"
      style={fill ? { width: '100%', height: '100%' } : small ? { width: 36, height: 36 } : { width: 72, height: 72 }}
    />
  );
}
