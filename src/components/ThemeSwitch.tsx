import { useTranslation } from "react-i18next";
import { useTheme, type ThemeMode } from "../lib/theme";

const OPTIONS: { id: ThemeMode; icon: string; labelKey: string }[] = [
  { id: "light", icon: "☀️", labelKey: "theme.light" },
  { id: "dark", icon: "🌙", labelKey: "theme.dark" },
  { id: "system", icon: "🖥️", labelKey: "theme.system" },
];

/**
 * V0.3.9 — Sélecteur de thème segmenté (pilule `role="radiogroup"`) :
 * `Clair | Sombre | Système` sur fond ardoise arrondi. L'option active se
 * détache en blanc surélevé et bascule instantanément (choix en localStorage
 * via `ThemeProvider`). Utilisé dans la barre supérieure figée et sur l'écran
 * de connexion.
 */
export default function ThemeSwitch() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label={t("theme.label")}
      className="flex items-center gap-1 rounded-xl border border-border bg-slate-100/90 p-1 dark:bg-slate-800/90"
    >
      {OPTIONS.map((o) => {
        const active = theme === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={t(o.labelKey)}
            onClick={() => setTheme(o.id)}
            className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold leading-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62a6a7] ${active ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white" : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"}`}
          >
            <span aria-hidden>{o.icon}</span>
            <span>{t(o.labelKey)}</span>
          </button>
        );
      })}
    </div>
  );
}
