/* eslint-disable react-refresh/only-export-components */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

export const PAGE_SIZES = [25, 50, 100, 200] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

const storageKeyFor = (key: string) => `nexus-fleet-page-size:${key}`;

export function loadPageSize(key: string): PageSize {
  try {
    const raw = Number(localStorage.getItem(storageKeyFor(key)) ?? '');
    if (PAGE_SIZES.includes(raw as PageSize)) return raw as PageSize;
  } catch {
    /* empty */
  }
  return 25;
}

export default function TablePagination({
  storageKey, total, page, pageSize, onPageChange, onPageSizeChange,
}: {
  storageKey: string;
  total: number;
  page: number;
  pageSize: PageSize;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: PageSize) => void;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    try { localStorage.setItem(storageKeyFor(storageKey), String(pageSize)); } catch { return; }
  }, [storageKey, pageSize]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const start = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const end = Math.min(current * pageSize, total);
  const firstDisabled = current <= 1;
  const lastDisabled = current >= pages;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm">
      <div className="flex items-center gap-2">
        <label className="text-muted" htmlFor={`page-size-${storageKeyFor(storageKey)}`}>{t("pagination.pageSize")}</label>
        <select
          id={`page-size-${storageKeyFor(storageKey)}`}
          className="rounded-lg border border-border bg-card px-2 py-1"
          value={pageSize}
          onChange={(e) => onPageSizeChange?.(Number(e.target.value) as PageSize)}
        >
          {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
        </select>
        <span className="text-muted" role="status">{t("pagination.range", { start, end, total })}</span>
      </div>
      <div className="flex items-center gap-1">
        <button type="button" className="rounded-lg border border-border px-2 py-1 disabled:opacity-40" disabled={firstDisabled} onClick={() => onPageChange(1)}>{t("pagination.first")}</button>
        <button type="button" className="rounded-lg border border-border px-2 py-1 disabled:opacity-40" disabled={firstDisabled} onClick={() => onPageChange(current - 1)}>{t("pagination.previous")}</button>
        <button type="button" className="rounded-lg border border-border px-2 py-1 disabled:opacity-40" disabled={lastDisabled} onClick={() => onPageChange(current + 1)}>{t("pagination.next")}</button>
        <button type="button" className="rounded-lg border border-border px-2 py-1 disabled:opacity-40" disabled={lastDisabled} onClick={() => onPageChange(pages)}>{t("pagination.last")}</button>
        <span className="px-2 font-medium" role="status">{t("pagination.page", { page: current, totalPages: pages })}</span>
      </div>
    </div>
  );
}
