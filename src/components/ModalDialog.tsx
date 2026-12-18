import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { btnGhost } from "./ui";

/**
 * V0.4.3 — correction de la perte de focus à la frappe dans toutes les modales.
 *
 * Cause racine (bug V0.4.2) : l'effet ci-dessous dépendait de `[onClose]`, alors que
 * tous les appelants passent un `onClose` inline (nouvelle identité à chaque rendu,
 * ex. Administration « + Nouvel utilisateur »). Chaque frappe relançait l'effet, dont
 * le `querySelector("input,select,textarea,button")` désignait le bouton ✕ de l'en-tête
 * (premier élément du DOM) : le focus était volé à chaque caractère.
 *
 * Correctif :
 * - `onClose` lu via un ref toujours à jour : l'écouteur Échap est abonné une seule
 *   fois au montage, jamais relancé (quelle que soit l'identité de `onClose`).
 * - Auto-focus uniquement au montage, sur le premier champ du **corps** de la modale
 *   (`input,select,textarea`, hors boutons et champs désactivés) ; à défaut, sur le
 *   conteneur (`tabIndex={-1}`). Plus aucun focus forcé sur ✕ ni à chaque frappe.
 */
export default function ModalDialog({ title, onClose, children, wide }: {
  title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
      else if (e.key === "Enter") {
        const target = e.target as HTMLElement;
        const tagName = target.tagName.toLowerCase();
        if (tagName === "textarea") return;
        if (tagName === "select") return;
        if (target.className && target.className.includes("btnGhost") && (target.textContent?.includes("Annuler") || target.textContent?.includes("Close") || target.textContent?.includes("Cancel"))) return;
        const form = target.closest("form");
        if (form) form.requestSubmit?.();
      }
    };
    document.addEventListener("keydown", onKey);
    const firstField = bodyRef.current?.querySelector<HTMLElement>("input:not([disabled]),select:not([disabled]),textarea:not([disabled])");
    (firstField ?? ref.current)?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md"
      role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} tabIndex={-1} className={`flex max-h-[92vh] w-full outline-none ${wide ? "max-w-5xl" : "max-w-3xl"} flex-col overflow-hidden rounded-2xl bg-card text-fg shadow-2xl`}>
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button type="button" className={`${btnGhost} shrink-0 px-2 py-1`} onClick={onClose} aria-label={t("common.close")}>✕</button>
        </div>
        <div ref={bodyRef} className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
