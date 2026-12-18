export const PAGE_SIZES = [25, 50, 100, 200] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export const storageKeyFor = (key: string) => `nexus-fleet-page-size:${key}`;

export function loadPageSize(key: string): PageSize {
  try {
    const raw = Number(localStorage.getItem(storageKeyFor(key)));
    if (PAGE_SIZES.some((size) => size === raw)) return raw as PageSize;
  } catch {
    return 25;
  }
  return 25;
}
