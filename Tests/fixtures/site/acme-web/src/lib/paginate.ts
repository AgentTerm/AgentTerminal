export interface Page<T> {
  items: T[];
  page: number;
  pages: number;
  total: number;
}

/** Slice `rows` into one page. Pages are numbered from 1. */
export function paginate<T>(rows: readonly T[], page: number, size = 20): Page<T> {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.max(1, Math.floor(page));
  const start = (current - 1) * size;
  return { items: rows.slice(start, start + size), page: current, pages, total: rows.length };
}
