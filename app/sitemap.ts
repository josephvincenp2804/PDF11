import type { MetadataRoute } from "next";
import { IMG_TOOLS } from "@/lib/img-tools-registry";
import { SITE_URL } from "@/lib/seo";
import { TOOLS } from "@/lib/tools-registry";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();

  const pdfToolEntries: MetadataRoute.Sitemap = TOOLS.map((tool) => ({
    url: `${SITE_URL}${tool.href}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: tool.id === "compress" ? 0.95 : 0.85,
  }));

  const imgToolEntries: MetadataRoute.Sitemap = IMG_TOOLS.map((tool) => ({
    url: `${SITE_URL}${tool.href}`,
    lastModified: now,
    changeFrequency: "monthly",
    priority: tool.id === "compress" ? 0.9 : 0.8,
  }));

  return [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/img`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    ...pdfToolEntries,
    ...imgToolEntries,
  ];
}
