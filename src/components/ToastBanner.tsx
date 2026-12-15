import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

/** Bandeau de message temporaire (succès) : bouton × explicite + auto-fermeture 6 s mise en pause au survol.
 *  Le bouton « Afficher dans le dossier » reste disponible lorsqu'un chemin de fichier est fourni. */
export default function ToastBanner({
  message,
  filePath,
  onClose,
  onReveal,
}: {
  message: string;
  filePath?: string | null;
  onClose: () => void;
  onReveal?: (path: string) => void;
}) {
  const { t } = useTranslation();
  const [paused, setPaused] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (paused) return;
    timer.current = window.setTimeout(onClose, 6000);
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, [paused, onClose]);

  return (
    <div
      className="mb-4 flex items-center gap-3 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="min-w-0 flex-1 break-all">{message}</span>
      {filePath && onReveal && (
        <button
          type="button"
          className="shrink-0 rounded-lg border border-emerald-300 bg-white/70 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-100"
          onClick={() => onReveal(filePath)}
        >
          {t("toast.openFolder")}
        </button>
      )}
      <button
        type="button"
        aria-label={t("toast.close")}
        title={t("toast.close")}
        onClick={onClose}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-lg font-bold leading-none text-emerald-800 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-emerald-100 dark:hover:bg-emerald-900"
      >
        ×
      </button>
    </div>
  );
}
