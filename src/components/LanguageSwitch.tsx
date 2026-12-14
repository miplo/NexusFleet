import { useTranslation } from "react-i18next";
import { setLanguage } from "../lib/i18n";

/** Interrupteur segmenté FR | EN (pilule compacte) : bascule instantanée via
 *  i18n.changeLanguage et sauvegarde du choix dans localStorage (setLanguage). */
export default function LanguageSwitch() {
  const { t, i18n } = useTranslation();
  const current = i18n.language?.toLowerCase().startsWith("en") ? "en" : "fr";
  const opts = [
    { id: "fr", label: "FR" },
    { id: "en", label: "EN" },
  ] as const;
  return (
    <div
      role="group"
      aria-label={t("lang.label")}
      className="flex items-center rounded-full bg-slate-900/25 p-0.5 shadow-inner"
    >
      {opts.map((o) => {
        const active = current === o.id;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => setLanguage(o.id)}
            className={`rounded-full px-2.5 py-1 text-xs font-bold leading-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${active ? "bg-white text-[#0e2f44] shadow" : "text-white/85 hover:bg-white/20 hover:text-white"}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
