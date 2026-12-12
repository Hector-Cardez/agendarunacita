import { createContext, useContext, useState } from "react";
import en from "../locales/en.json";
import esMX from "../locales/es-MX.json";

const catalogs = {
  "es-MX": esMX,
  en,
};

const LocaleContext = createContext(null);

export function LocaleProvider({ children }) {
  const [locale, setLocale] = useState("es-MX");
  const copy = catalogs[locale];

  function switchLocale() {
    const next = locale === "es-MX" ? "en" : "es-MX";
    setLocale(next);
    document.documentElement.lang = next === "en" ? "en" : "es-MX";
    document.title = catalogs[next].documentTitle;
  }

  return (
    <LocaleContext.Provider value={{ locale, copy, switchLocale }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("Locale is missing");
  return value;
}
