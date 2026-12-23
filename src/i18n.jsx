import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import uzTranslation from "./localization/uz.json";
import enTranslation from "./localization/en.json";
import ruTranslation from "./localization/ru.json";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // Kalit topilmasa o'zbekcha (asosiy til); "en-US" kabi kodlar "en" ga tushadi.
    // Barcha kalitlar uchala tilda borligini `npm run i18n:check` tekshiradi.
    fallbackLng: "uz",
    supportedLngs: ["uz", "ru", "en"],
    nonExplicitSupportedLngs: true,
    load: "languageOnly",
    debug: false,
    resources: {
      uz: { translation: uzTranslation },
      en: { translation: enTranslation },
      ru: { translation: ruTranslation },
    },
    interpolation: {
      escapeValue: false, // React o‘zi xavfsizlikni ta’minlaydi
    },
    detection: {
      // ?lng=uz — landing kabinetga o'tganda tanlangan tilni shu orqali uzatadi
      order: ["querystring", "localStorage", "navigator"],
      lookupQuerystring: "lng",
      caches: ["localStorage"],
      // Brauzer "en-US"/"ru-RU" beradi: qisqa kodga keltiramiz, aks holda navbar va
      // backend prefiksi "en-US" ni tanimay, o'zbekcha bayroq bilan inglizcha matn chiqadi.
      convertDetectedLanguage: (lng) => (lng || "").slice(0, 2).toLowerCase(),
    },
  });

export default i18n;