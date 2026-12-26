import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { load } from '../utils/storage';
import { en } from './en';
import { ne } from './ne';
import { scamEn } from './scam.en';
import { scamNe } from './scam.ne';

void i18n.use(initReactI18next).init({
  resources: { en: { translation: { ...en, scam: scamEn } }, ne: { translation: { ...ne, scam: scamNe } } },
  lng: load<string>('cs.lang', 'en'),
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React escapes output itself
});

export default i18n;
