import type { MetadataRoute } from 'next';
import fs from 'node:fs';
import path from 'node:path';
export default function sitemap(): MetadataRoute.Sitemap {
  const index = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public/data/index.json'), 'utf8')) as { postal: { code: string }[] };
  const base = 'https://sl-geo.vercel.app';
  const codes = [...new Set(index.postal.map((p) => p.code))];
  return [
    { url: base, lastModified: new Date(), changeFrequency: 'weekly', priority: 1 },
    ...codes.map((code) => ({ url: `${base}/code/${code}`, lastModified: new Date(), changeFrequency: 'monthly' as const, priority: 0.65 })),
  ];
}
