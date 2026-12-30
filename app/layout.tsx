import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://sl-geo.vercel.app'),
  title: { default: 'SL Geo — Sri Lanka Postal Code & Area Explorer', template: '%s | SL Geo' },
  description: 'Explore Sri Lanka postal codes, post offices and administrative areas on an interactive map. Browse district profiles and 2024 Census statistics.',
  applicationName: 'SL Geo',
  openGraph: { type: 'website', locale: 'en_LK', siteName: 'SL Geo', title: 'SL Geo — Sri Lanka Postal Code & Area Explorer', description: 'Explore Sri Lankan postal codes, administrative areas and 2024 Census statistics.' },
  twitter: { card: 'summary', title: 'SL Geo — Sri Lanka Postal Code & Area Explorer' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
