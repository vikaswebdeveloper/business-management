/**
 * The pg driver is about to change what sslmode=require / prefer / verify-ca mean (to weaker, libpq-style checks).
 * Asking for verify-full explicitly keeps today's behaviour: the connection is encrypted AND the server certificate
 * and host name are checked. Local databases without ssl in the URL are left alone.
 */
export function dbUrl(url: string | undefined): string | undefined {
  if (!url) return url;
  return url.replace(/([?&]sslmode=)(require|prefer|verify-ca)(?=&|$)/, "$1verify-full");
}
