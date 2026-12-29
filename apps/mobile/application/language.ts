export type Language = 'en' | 'tl';
export const DEFAULT_LANGUAGE: Language = 'en';
export const isLanguage = (value: unknown): value is Language => value === 'en' || value === 'tl';
