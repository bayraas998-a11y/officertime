import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import mn from '../locales/mn.json';
import en from '../locales/en.json';

const resources = {
  en: en,
  mn: mn,
};

i18next
  .use(initReactI18next)
  .init({
    resources,
    // App is Mongolian-first; keep UI consistent regardless of browser language.
    lng: 'mn',
    fallbackLng: 'mn',
    defaultNS: 'common',
    ns: ['common', 'auth', 'dashboard', 'attendance', 'tasks', 'meetings', 'reports', 'admin', 'errors'],
    interpolation: {
      escapeValue: false,
    },
  });

export default i18next;
