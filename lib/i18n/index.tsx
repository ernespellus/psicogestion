'use client';

import { createContext, useContext } from 'react';

import { CATALOGO_ES } from './catalogos/es';

type Catalogo = Record<string, string>;

type I18nContextType = {
  t: (clave: string, vars?: Record<string, string | number>) => string;
  locale: 'es';
};

const I18nContext = createContext<I18nContextType | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const t = (clave: string, vars?: Record<string, string | number>): string => {
    let texto = (CATALOGO_ES as Catalogo)[clave] ?? clave;
    if (vars) {
      Object.entries(vars).forEach(([k, v]) => {
        texto = texto.replace(`{${k}}`, String(v));
      });
    }
    return texto;
  };

  return <I18nContext.Provider value={{ t, locale: 'es' }}>{children}</I18nContext.Provider>;
}

export function useTranslations() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useTranslations necesita I18nProvider');
  return ctx;
}
