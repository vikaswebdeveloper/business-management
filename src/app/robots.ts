import type { MetadataRoute } from "next";

// The public pages may be indexed. The application itself (everything behind the login) never is.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/$", "/about", "/features", "/contact", "/privacy", "/legal"], disallow: "/" },
  };
}
