import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/signup", "/login", "/terms", "/privacy"].map((p) => ({ url: `${siteUrl()}${p}` }));
}
