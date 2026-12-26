import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { load } from '../utils/storage';
import { en } from './en';
import { ne } from './ne';

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ne: { translation: ne } },
  lng: load<string>('cs.lang', 'en'),
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React escapes output itself
});

export default i18n;
