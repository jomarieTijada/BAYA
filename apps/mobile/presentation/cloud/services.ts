import { capacityMessage, credentialMessages } from '../../constants/accountPolicy';
import { createContext, useContext } from 'react';
import { pendingCloudServices, type CloudServices, type FailureCode } from '../../application/cloud/contracts';
export * from '../../application/cloud/contracts';

export const CloudServicesContext =
  createContext<CloudServices>(pendingCloudServices);
export const useCloudServices = () => useContext(CloudServicesContext);
export const failureMessage: Record<FailureCode, string> = {
  learner_auth_disabled: 'Joining is not ready yet. Ask your mentor for help. You can keep learning.',
  already_processed: 'This request has already been reviewed. Refresh to see its current status.',
  unavailable:
    'Online workspace services are not available yet. Please try again later.',
  offline: 'You’re offline. Connect to the internet and try again.',
  unauthorized:
    'Please log in again to continue. Your session may have expired.',
  credentials: 'The email or password is incorrect. Check your details, or create an account if you have not registered.',
  exists: 'This email already has an account. Log in or reset your password.',
  account_not_found: 'No account was found for this email. Create an account first.',
  invalid_capacity: capacityMessage,
  workspace_full: 'This workspace has reached its learner capacity. Increase the capacity or remove an active learner.',
  invalid_code: 'That code is not valid. Check it and try again.',
  expired_code: 'That code has expired. Request a new code.',
  not_found:
    'We couldn’t find that workspace. Check the code with your mentor.',
  inactive: 'This workspace is no longer active. Ask your mentor for help.',
  conflict: 'The workspace could not be created. Please try again.',
  rate_limited: 'Too many requests. Please wait a moment before trying again.',
  weak_password: credentialMessages.length,
  learner_required: 'Choose or create your learner profile before joining a workspace.',
  mentor_profile_missing: 'This account does not have an accessible mentor profile. Sign in with your mentor account. If this is your mentor account, ask the administrator to check its profile setup.',
  learner_login_required: 'We couldn’t verify this learner’s saved cloud identity. Ask your mentor for help. Your learning is still saved on this device.',
  account_mismatch: 'This device profile is linked to a different learner identity. Restore the original learner account to continue.',
  incompatible_progress: 'This progress could not be synchronized. Update the app or ask your mentor for help. Your learning is still saved on this device.',
  network: 'We couldn’t connect. Please try again.',
};
