import { useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { btnGhost } from "./ui";

export default function ModalDialog({ title, onClose, children, wide }: {
  title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input,select,textarea,button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-md"
      role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} className={`flex max-h-[92vh] w-full ${wide ? "max-w-5xl" : "max-w-3xl"} flex-col overflow-hidden rounded-2xl bg-card text-fg shadow-2xl`}>
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button type="button" className={`${btnGhost} shrink-0 px-2 py-1`} onClick={onClose} aria-label={t("common.close")}>✕</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
