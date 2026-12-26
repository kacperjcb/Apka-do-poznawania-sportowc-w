import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { english } from './translations';

export type Language = 'pl' | 'en';
type Values = Record<string, string | number>;
type Translate = (phrase: string, values?: Values) => string;

const dictionary: Record<string, string> = english;
const storageKey = 'wspolne-tempo-language';

export function translate(language: Language, phrase: string, values?: Values) {
  const text = language === 'en' ? dictionary[phrase] ?? phrase : phrase;
  return values ? text.replace(/\{(\w+)\}/g, (token, key: string) => String(values[key] ?? token)) : text;
}

const I18n = createContext<{
  language: Language; setLanguage: (language: Language) => void; t: Translate;
}>({ language: 'pl', setLanguage: () => {}, t: phrase => phrase });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => localStorage.getItem(storageKey) === 'en' ? 'en' : 'pl');
  useEffect(() => {
    localStorage.setItem(storageKey, language);
    document.documentElement.lang = language;
    document.title = translate(language, 'Wspólne Tempo — randki i znajomości dla aktywnych');
  }, [language]);

  return <I18n.Provider value={{ language, setLanguage, t: (phrase, values) => translate(language, phrase, values) }}>
    {children}
  </I18n.Provider>;
}

export const useI18n = () => useContext(I18n);

export function LanguageSwitch() {
  const { language, setLanguage, t } = useI18n();
  return <select className="language-switch" aria-label={t('Język aplikacji')}
    value={language} onChange={event => setLanguage(event.target.value === 'en' ? 'en' : 'pl')}>
    <option value="pl" lang="pl">Polski</option>
    <option value="en" lang="en">English</option>
  </select>;
}
