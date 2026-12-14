import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { getLocales } from 'expo-localization';
import ptBR from './pt-BR';
import enUS from './en-US';
import type { AppLocale } from '../lib/time';

export function deviceLocale(): AppLocale {
  const tag = getLocales()[0]?.languageTag ?? 'pt-BR';
  return tag.toLowerCase().startsWith('en') ? 'en-US' : 'pt-BR';
}

i18n.use(initReactI18next).init({
  resources: { 'pt-BR': { translation: ptBR }, 'en-US': { translation: enUS } },
  lng: deviceLocale(),
  fallbackLng: 'pt-BR',
  interpolation: { escapeValue: false }, // React já escapa
  returnNull: false,
});

export function setAppLocale(locale: AppLocale) {
  if (i18n.language !== locale) void i18n.changeLanguage(locale);
}

export function currentLocale(): AppLocale {
  return i18n.language === 'en-US' ? 'en-US' : 'pt-BR';
}

export default i18n;
