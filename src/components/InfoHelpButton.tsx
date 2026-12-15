import { useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

/**
 * V1.0.1 — Aide contextuelle « ? » : pastille ronde discrète (16×16 px, bordure fine,
 * survol #62a6a7) ouvrant une petite modale pédagogique centrée (fond flouté
 * backdrop-blur-sm), fermable au clic extérieur, via « Fermer »/✕ ou Échap.
 * Le titre, l'explication et l'exemple viennent de `helpTopics.<helpKey>` des
 * locales FR/EN — jamais de texte en dur, la modale suit la langue sélectionnée.
 * `stopPropagation` (et `preventDefault` au mousedown) : le clic n'active ni
 * le tri de colonne, ni la soumission/ouverture d'un parent (ligne cliquable,
 * <label>, carte), et Échap est intercepté en capture pour ne fermer que
 * cette modale (pas la modale parente qui la contient).
 */
export default function InfoHelpButton({ helpKey, className }: { helpKey: string; className?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const topic = `helpTopics.${helpKey}`;
  const title = t(`${topic}.title`);
  const label = `${t("helpTopics.openFor", { defaultValue: "Aide" })} : ${title}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    closeRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  const openHelp = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setOpen(true);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={openHelp}
        onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); }}
        className={`inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full border border-current text-[10px] font-bold leading-none opacity-60 transition hover:border-[#62a6a7] hover:text-[#62a6a7] hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62a6a7] ${className ?? ""}`}
      >
        ?
      </button>
      {open && createPortal(
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onMouseDown={(e) => { if (e.target === e.currentTarget) { setOpen(false); buttonRef.current?.focus(); } }}
        >
          <div className="w-full max-w-md rounded-2xl bg-card p-5 text-fg shadow-2xl">
            <div className="mb-2 flex items-start justify-between gap-3">
              <h3 className="text-base font-semibold">{title}</h3>
              <button
                ref={closeRef}
                type="button"
                aria-label={t("common.close")}
                title={t("common.close")}
                onClick={() => { setOpen(false); buttonRef.current?.focus(); }}
                className="shrink-0 rounded-full border border-current px-1.5 text-sm font-bold leading-tight opacity-70 transition hover:border-[#62a6a7] hover:text-[#62a6a7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#62a6a7]"
              >
                ✕
              </button>
            </div>
            <p className="text-sm leading-relaxed">{t(`${topic}.body`)}</p>
            <p className="mt-3 rounded-lg bg-surface px-3 py-2 text-sm leading-relaxed">
              <span className="font-semibold">{t("helpTopics.exampleLabel")}</span>
              {t(`${topic}.example`)}
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => { setOpen(false); buttonRef.current?.focus(); }}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {t("common.close")}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
