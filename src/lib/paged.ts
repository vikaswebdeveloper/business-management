import "server-only";
import { PAGE_SIZE, pageInfo, pageOf, type PageInfo, type SP } from "@/lib/paginate";

/**
 * Counts and fetches one page in a single database round trip instead of two: the page asked for is fetched at the
 * same time as the count. Only when that page turns out to be past the end (a stale link) is the last page fetched again.
 */
export async function pagedRows<T>(
  sp: SP,
  count: () => Promise<number>,
  find: (skip: number, take: number) => Promise<T[]>,
  key = "page",
): Promise<{ total: number; info: PageInfo; rows: T[] }> {
  const want = pageOf(sp, key);
  const [total, first] = await Promise.all([count(), find((want - 1) * PAGE_SIZE, PAGE_SIZE)]);
  const info = pageInfo(total, sp, key);
  const rows = info.page === want ? first : await find(info.skip, info.take);
  return { total, info, rows };
}
