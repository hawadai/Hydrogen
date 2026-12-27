import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { Lang } from '../types/api';
import { load } from '../utils/storage';

/** Visitors download only the language they read. TypeScript makes sure neither misses a sentence. */
const PACKS = { en: () => import('./pack.en'), ne: () => import('./pack.ne') };

/** Resolves once the visitor's language is ready. Nothing is drawn before that. */
export async function startLanguage() {
  const lng: Lang = load<string>('cs.lang', 'en') === 'ne' ? 'ne' : 'en';
  const pack = await PACKS[lng]();
  await i18n.use(initReactI18next).init({
    resources: { [lng]: { translation: pack.default } },
    lng,
    fallbackLng: false,
    interpolation: { escapeValue: false }, // React escapes output itself
  });
}

/** Downloads a language so that switching to it is instant. */
export async function fetchLanguage(lng: Lang) {
  if (!i18n.hasResourceBundle(lng, 'translation')) i18n.addResourceBundle(lng, 'translation', (await PACKS[lng]()).default);
}

export default i18n;
