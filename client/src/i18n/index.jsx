import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import bn from './bn.js';
import en from './en.js';
import hi from './hi.js';
import { fill, LANGUAGES } from './languages.js';
import ml from './ml.js';

const texts = { en, ml, hi, bn };
const STORAGE_KEY = 'ayal-language';
const LanguageContext = createContext(null);

function firstLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (texts[saved]) return saved;
  } catch {
    // Storage can be blocked. The browser language is used instead.
  }
  const wanted = navigator.languages?.map((tag) => tag.slice(0, 2)).find((code) => texts[code]);
  return wanted ?? 'en';
}

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(firstLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Nothing to do: the choice just will not be remembered.
    }
  }, [language]);

  const t = useCallback((key, values) => fill(texts[language][key] ?? en[key] ?? key, values), [language]);

  const value = useMemo(() => {
    const { locale, voice } = LANGUAGES.find((item) => item.code === language);
    const format = (options) => new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Kolkata', ...options });
    return {
      language, setLanguage, t, voice,
      time: (date) => format({ hour: 'numeric', minute: '2-digit' }).format(new Date(date)),
      clock: (text) => format({ hour: 'numeric', minute: '2-digit' }).format(new Date(`2026-01-01T${text}:00+05:30`)),
      day: (date) => format({ weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(date)),
      ago: (date) => {
        const minutes = Math.round((new Date(date) - Date.now()) / 60000);
        const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
        if (minutes >= 0) return relative.format(0, 'second');
        if (minutes > -60) return relative.format(minutes, 'minute');
        if (minutes > -60 * 24) return relative.format(Math.round(minutes / 60), 'hour');
        return relative.format(Math.round(minutes / 1440), 'day');
      },
    };
  }, [language, t]);

  return <LanguageContext value={value}>{children}</LanguageContext>;
}

export const useLanguage = () => useContext(LanguageContext);
