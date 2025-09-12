'use client';

import React, { createContext, useState, useEffect, ReactNode } from 'react';
import en from '@/locales/en.json';
import de from '@/locales/de.json';

// In a real app, you might load these dynamically
const translations: { [key: string]: any } = {
  en,
  de,
};

interface LanguageContextType {
  language: string;
  setLanguage: (language: string) => void;
  t: (key: string, replacements?: { [key: string]: string | number }) => string;
}

export const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const [language, setLanguage] = useState('en');
  
  useEffect(() => {
    const browserLang = navigator.language.split('-')[0];
    if (translations[browserLang]) {
      setLanguage(browserLang);
    }
  }, []);

  const t = (key: string, replacements?: { [key: string]: string | number }): string => {
    const langFile = translations[language] || translations['en'];
    let text = key.split('.').reduce((obj, k) => (obj && obj[k] !== 'undefined') ? obj[k] : null, langFile);

    if (text === null) {
      console.warn(`Translation key not found: ${key}`);
      return key;
    }

    if (replacements) {
        Object.keys(replacements).forEach(rKey => {
            text = text.replace(`{{${rKey}}}`, String(replacements[rKey]));
        });
    }

    return text;
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};
