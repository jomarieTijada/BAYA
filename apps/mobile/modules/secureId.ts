import { uuid } from 'expo-modules-core';

/** Web Crypto in the PWA; Expo's platform UUID generator on native. */
export function secureId():string {
  return globalThis.crypto?.randomUUID?.() ?? uuid.v4();
}
