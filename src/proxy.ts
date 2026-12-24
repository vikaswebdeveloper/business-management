import { SESSION_COOKIE } from "@/lib/constants";
import { NextResponse, type NextRequest } from "next/server";
import { verifyShareToken } from "@/lib/share-link";

// Pages anyone may open. Everything else needs a login.
const PUBLIC_PATHS = new Set(["/", "/login", "/signup", "/verify", "/forgot-password", "/reset-password", "/about", "/features", "/getting-started", "/help", "/whats-new", "/security", "/support", "/privacy", "/legal", "/pricing"]);

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Razorpay calls the webhook without a login; it proves itself with a signature
  // the weekly demo refresh proves itself with CRON_SECRET in the route
  // a shared invoice (/i/<signed token>) is opened by the client without a login; the token itself is the proof, and a
  // forged or changed one is refused here with a real 404 (the page streams, so it could only show a not-found body)
  const shared = /^\/i\/([^/]+)$/.exec(pathname);
  if (shared) return verifyShareToken(shared[1]) ? NextResponse.next() : new NextResponse("Not found", { status: 404 });
  if (PUBLIC_PATHS.has(pathname) || pathname === "/api/razorpay/webhook" || pathname === "/api/cron/reset-demo") return NextResponse.next();
  if (req.cookies.get(SESSION_COOKIE)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const dest = pathname + search;
  if (dest !== "/") url.searchParams.set("next", dest);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|sw.js|offline.html|icons/|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico)$).*)",
  ],
};
