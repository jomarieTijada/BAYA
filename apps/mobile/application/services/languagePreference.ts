import { appState } from '../../data/database/repositories/appStateRepository';
import { getReadyDatabase } from './localDatabase';
import type { DatabaseConnection } from '../../data/database/types';
import { DEFAULT_LANGUAGE, isLanguage, type Language } from '../language';
export const LANGUAGE_PREFERENCE_KEY = 'interface_language';
export interface LanguageStorage { load(): Promise<Language>; save(language: Language): Promise<void> }
export function createLanguageStorage(database = getReadyDatabase): LanguageStorage {
  return {
    async load() {
      const db: DatabaseConnection = await database();
      const language = await appState.read(db, LANGUAGE_PREFERENCE_KEY);
      return isLanguage(language) ? language : DEFAULT_LANGUAGE;
    },
    async save(language) {
      const db = await database();
      await appState.save(db, LANGUAGE_PREFERENCE_KEY, language);
    },
  };
}
export const languageStorage = createLanguageStorage();
