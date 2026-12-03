import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site-url";

/** Lets search engines crawl the public site; keeps logged-in, payment and internal areas out. */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/partner$", "/partner/", "/dashboard", "/learn", "/api/", "/auth/", "/login", "/checkout", "/pay/", "/thank-you", "/certificate", "/design", "/preview", "/j/"],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
