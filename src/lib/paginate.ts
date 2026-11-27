export const PAGE_SIZE = 50;

export type SP = Record<string, string | string[] | undefined>;

export type PageInfo = {
  page: number;
  pages: number;
  total: number;
  skip: number;
  take: number;
  first: number;
  last: number;
};

export function pageOf(sp: SP, key = "page"): number {
  const raw = Array.isArray(sp[key]) ? sp[key]![0] : sp[key];
  const n = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

export function pageInfo(total: number, sp: SP, key = "page"): PageInfo {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(pageOf(sp, key), pages);
  const skip = (page - 1) * PAGE_SIZE;
  const first = total === 0 ? 0 : skip + 1;
  const last = Math.min(skip + PAGE_SIZE, total);
  return { page, pages, total, skip, take: PAGE_SIZE, first, last };
}

export function paginate<T>(rows: T[], sp: SP, key = "page"): { rows: T[]; info: PageInfo } {
  const info = pageInfo(rows.length, sp, key);
  return { rows: rows.slice(info.skip, info.skip + PAGE_SIZE), info };
}
