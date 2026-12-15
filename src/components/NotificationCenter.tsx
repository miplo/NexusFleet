import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { FleetNotification, NotificationKind } from "../lib/notifications";

const KIND_BADGE: Record<NotificationKind, string> = {
  critical: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  upcoming: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  conflict: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
  alert: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
};

const KIND_DOT: Record<NotificationKind, string> = {
  critical: "bg-red-500",
  upcoming: "bg-amber-500",
  conflict: "bg-orange-500",
  alert: "bg-sky-500",
};

/** Cloche 🔔 ronde dans la barre supérieure (juste avant « ? ») + popover z-50 des alertes temps réel. */
export default function NotificationCenter({
  notifications,
  seenIds,
  onMarkAllRead,
  onNavigate,
  onRefresh,
}: {
  notifications: FleetNotification[];
  seenIds: Set<string>;
  onMarkAllRead: () => void;
  onNavigate: (view: string) => void;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const unread = notifications.filter((n) => !seenIds.has(n.id));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const go = (view: string) => {
    setOpen(false);
    onNavigate(view);
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t("notifications.open")}
        aria-expanded={open}
        aria-haspopup="true"
        title={t("notifications.open")}
        className="relative flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-base text-white shadow-sm transition hover:bg-white/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
          <path d="M12 3a5.5 5.5 0 0 0-5.5 5.5c0 3.5-.8 4.9-1.6 6a1 1 0 0 0 .8 1.5h12.6a1 1 0 0 0 .8-1.5c-.8-1.1-1.6-2.5-1.6-6A5.5 5.5 0 0 0 12 3Z" fill="#fde047" stroke="#854d0e" strokeWidth="0.6" />
          <path d="M10 18.5a2.2 2.2 0 0 0 4 0" fill="none" stroke="#854d0e" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="12" cy="3.2" r="1.1" fill="#b45309" />
        </svg>
        {unread.length > 0 && (
          <span
            aria-label={t("notifications.unreadCount", { n: unread.length })}
            className="absolute -right-1 -top-1 flex min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-[18px] text-white shadow"
          >
            {unread.length > 99 ? "99+" : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t("notifications.title")}
          className="absolute right-0 top-10 z-50 w-[22rem] max-w-[90vw] overflow-hidden rounded-2xl border border-border bg-card text-fg shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold">{t("notifications.title")}</h2>
            <div className="flex gap-1.5">
              <button type="button" className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface disabled:opacity-50" disabled={unread.length === 0} onClick={onMarkAllRead}>
                {t("notifications.markAllRead")}
              </button>
              <button type="button" className="rounded-lg border border-border px-2 py-1 text-xs hover:bg-surface" onClick={onRefresh}>
                {t("notifications.refresh")}
              </button>
            </div>
          </div>
          <ul className="max-h-96 divide-y divide-border overflow-y-auto">
            {notifications.length === 0 && (
              <li className="px-4 py-6 text-center text-sm text-muted">{t("notifications.empty")}</li>
            )}
            {notifications.map((n) => (
              <li key={n.id}>
                <button type="button" className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent" onClick={() => go(n.view)}>
                  <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${KIND_DOT[n.kind]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{n.title}</span>
                    <span className="block text-xs text-muted">{n.detail}</span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${KIND_BADGE[n.kind]}`}>
                    {t(`notifications.kind.${n.kind}`)}
                  </span>
                  {!seenIds.has(n.id) && <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-500" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
