import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import fr from "../locales/fr.json";
import en from "../locales/en.json";

void i18n.use(initReactI18next).init({
  resources: { fr: { translation: fr }, en: { translation: en } },
  lng: localStorage.getItem("nexus-fleet-lang") ?? "fr",
  fallbackLng: "fr",
  interpolation: { escapeValue: false },
  returnNull: false,
});

export const setLanguage = (lng: string) => {
  localStorage.setItem("nexus-fleet-lang", lng);
  void i18n.changeLanguage(lng);
};

export default i18n;
