import type { Language } from '../../application/language';
import { educationalMessages } from './education';
import { messages } from './messages';
import { en, type MessageKey } from './en';
import { tl } from './tl';
export { DEFAULT_LANGUAGE, isLanguage, type Language } from '../../application/language';
export const languageNames: Record<Language, string> = { en: 'English', tl: 'Tagalog' };
export const localeFor = (language: Language) => language === 'tl' ? 'fil-PH' : 'en-PH';
export type Variables = Readonly<Record<string, string | number>>;
const resources = { en, tl }; //dictionaries
const education = new Map<string, { en: string; tl: string }>(educationalMessages.map(message => [message.source, message]));
const uppercaseSources = new Map([...Object.keys(en), ...educationalMessages.map(message => message.source)].map(key => [key.toLocaleUpperCase(), key]));
const templates = messages.map(message => {
  const names: string[] = [];
  const parts = message.source.trim().split(/(\{\w+\})/g).map(part => {
    if (/^\{\w+\}$/.test(part)) { names.push(part.slice(1, -1)); return '(.*?)'; }
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  });
  return { message, names, pattern: new RegExp('^' + parts.join('') + '$', 's') };
});

//key-based lookup translation (dictionary lookup)
// en default
export function translate(language: Language, key: MessageKey, values: Variables = {}): string {
  const message = resources[language][key] ?? en[key];
  if (typeof message !== 'string') return language === 'tl' ? 'Hindi available ang teksto.' : 'Text unavailable.';
  return interpolate(message, values);
}
export function interpolate(message: string, values: Variables): string {
  return message.replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name] ?? ''));
}

export function translateText(language: Language, source: string): string {
  const normalized = source.replace(/\s+/g, ' ').trim();
  const lesson = education.get(normalized);
  if (lesson) return lesson[language];
  if (!Object.prototype.hasOwnProperty.call(en, normalized)) {
    for (const { message, names, pattern } of templates) {
      const match = pattern.exec(source.trim());
      if (match) return interpolate(message[language], Object.fromEntries(names.map((name, index) => [name, match[index + 1]])));
    }
    const canonical = uppercaseSources.get(normalized);
    if (canonical && canonical !== normalized) return translateText(language, canonical).toLocaleUpperCase(localeFor(language));
    return source;
  }
  const translated = resources[language][normalized as MessageKey];
  return (source.match(/^\s*/)?.[0] ?? '') + translated + (source.match(/\s*$/)?.[0] ?? '');
}
export function formatNumber(language: Language, value: number, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(localeFor(language), options).format(value);
}
export function formatDate(language: Language, value: Date | string, options?: Intl.DateTimeFormatOptions) {
  const date = typeof value === 'string' ? new Date(value) : value;
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(localeFor(language), options).format(date) : '';
}
export function learnerCount(language: Language, count: number) {
  const number = formatNumber(language, count);
  return language === 'tl' ? `${number} mag-aaral` : `${number} ${count === 1 ? 'learner' : 'learners'}`;
}
