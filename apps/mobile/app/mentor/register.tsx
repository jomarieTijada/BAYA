import React from 'react';
import { AuthScreen, MentorAuthEntry } from '../../presentation/components/mentor/AuthScreen';

export default function MentorAuthRoute() {
  return <MentorAuthEntry><AuthScreen mode="register" /></MentorAuthEntry>;
}
