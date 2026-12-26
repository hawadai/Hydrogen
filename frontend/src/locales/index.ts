import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { load } from '../utils/storage';
import { en } from './en';
import { ne } from './ne';
import { photoEn } from './photo.en';
import { photoNe } from './photo.ne';
import { plansEn } from './plans.en';
import { plansNe } from './plans.ne';
import { scamEn } from './scam.en';
import { scamNe } from './scam.ne';
import { siteEn } from './site.en';
import { siteNe } from './site.ne';

void i18n.use(initReactI18next).init({
  resources: { en: { translation: { ...en, photo: photoEn, plans: plansEn, scam: scamEn, site: siteEn } }, ne: { translation: { ...ne, photo: photoNe, plans: plansNe, scam: scamNe, site: siteNe } } },
  lng: load<string>('cs.lang', 'en'),
  fallbackLng: 'en',
  interpolation: { escapeValue: false }, // React escapes output itself
});

export default i18n;
