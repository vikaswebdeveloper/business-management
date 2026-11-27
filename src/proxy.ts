import { SESSION_COOKIE } from "@/lib/constants";
import { NextResponse, type NextRequest } from "next/server";

// Pages anyone may open. Everything else needs a login.
const PUBLIC_PATHS = new Set(["/", "/login", "/about", "/features", "/getting-started", "/help", "/whats-new", "/security", "/support", "/privacy", "/legal"]);

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();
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
