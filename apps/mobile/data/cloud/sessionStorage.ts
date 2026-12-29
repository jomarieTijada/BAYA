import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export const storage = {
  getItem: (key: string) => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        return window.localStorage.getItem(key);
      } else {
        return null;
      }
    } else {
      return SecureStore.getItemAsync(key);
    }
  },
  setItem: (key: string, value: string) => {
    if (Platform.OS === 'web') {
      return window.localStorage.setItem(key, value);
    } else {
      return SecureStore.setItemAsync(key, value);
    }
  },
  removeItem: (key: string) => {
    if (Platform.OS === 'web') {
      return window.localStorage.removeItem(key);
    } else {
      return SecureStore.deleteItemAsync(key);
    }
  },
};

export async function savedOwner(key: string): Promise<string | null> {
  const raw = await storage.getItem(key);
  if (!raw) return null;
  const session = JSON.parse(raw);
  return session?.refresh_token && typeof session.user?.id === 'string' ? session.user.id : null;
}
