import type { MetadataRoute } from "next";
import { siteConfig } from "@/site.config";

export const dynamic = "force-static";

// No lastModified: a build-time date would change on every build.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteConfig.siteUrl}/` }, { url: `${siteConfig.siteUrl}/privacy` }];
}
