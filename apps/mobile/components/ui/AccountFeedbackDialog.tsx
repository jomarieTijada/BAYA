import React from 'react';
import { failureMessage, type FailureCode } from '../../modules/cloud/services';
import { BayaDialog } from './BayaDialog';

export function AccountFeedbackDialog({code, learner, onSwitch, onDismiss}: {
  code: FailureCode;
  learner: boolean;
  onSwitch: (toLogin: boolean) => void;
  onDismiss: () => void;
}) {
  const exists = code === 'exists';
  const missing = code === 'account_not_found';
  const credentials = code === 'credentials';
  let title = 'Account access';
  let description = failureMessage[code];
  if (learner && (code === 'offline' || code === 'network' || code === 'unavailable')) {
    description = 'Connect to the internet to sign in or finish creating your account.';
  } else if (exists) {
    title = 'Account already exists';
    if (learner) description = 'That username is taken. Choose another.';
  } else if (missing) {
    title = 'Account not found';
    if (learner) description = 'Create a learner account with this username first.';
  } else if (credentials) {
    title = 'Unable to log in';
    if (learner) description = 'Check your username and password. If you haven’t registered yet, create an account.';
  }
  const close = {label: 'Close', onPress: onDismiss};
  const changeForm = exists || missing || credentials;
  return <BayaDialog visible variant="information" title={title} description={description}
    primaryAction={changeForm ? {label: exists ? 'Log in' : 'Create Account', onPress: () => onSwitch(exists)} : close}
    secondaryAction={changeForm ? close : undefined} onDismiss={onDismiss} />;
}
