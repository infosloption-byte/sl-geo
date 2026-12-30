import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import Link from 'next/link';

type Postal = { code: string; name: string; si: string; ta: string; district: string; dsd: string | null; confirmed: boolean; how: string };
type Index = { cities: { id: string; name: string; district: string }[]; postal: Postal[] };
type Census = { year: number; source: string; regions: Record<string, { name: string; level: string; values: Record<string, number> }> };

const read = <T,>(file: string): T => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public/data', file), 'utf8'));
const index = () => read<Index>('index.json');
const country = () => read<{ districts: { features: { properties: { id: string; name: string } }[] } }>('country.json');
const census = () => JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data/census-2024.json'), 'utf8')) as Census;
const codes = () => [...new Set(index().postal.map((p) => p.code))];

export function generateStaticParams() { return codes().map((code) => ({ code })); }

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  const record = index().postal.find((p) => p.code === code);
  if (!record) return { title: 'Postal code not found | SL Geo' };
  const district = country().districts.features.find((d) => d.properties.id === record.district)?.properties.name ?? 'Sri Lanka';
  return {
    title: `${record.name} ${code} Postal Code, ${district} | SL Geo`,
    description: `Find postal code ${code} for ${record.name}, ${district}, Sri Lanka. View its location, nearby administrative area and 2024 census statistics.`,
    alternates: { canonical: `/code/${code}` },
    openGraph: { title: `${record.name} ${code} — Sri Lanka Postal Code`, description: `Postal code details and area information for ${record.name}, ${district}.` },
  };
}

const number = (n?: number) => typeof n === 'number' ? new Intl.NumberFormat('en-LK').format(n) : '—';
const percent = (n?: number, total?: number) => n && total ? `${(n / total * 100).toFixed(1)}%` : '—';

export default async function PostalCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^\d{5}$/.test(code)) return <main className="code-page"><h1>Postal code not found</h1><Link href="/">Back to map</Link></main>;
  const data = index();
  const records = data.postal.filter((p) => p.code === code);
  if (!records.length) return <main className="code-page"><h1>Postal code not found</h1><p>We could not find code {code} in our directory.</p><Link href="/">Explore the map</Link></main>;
  const first = records[0];
  const district = country().districts.features.find((d) => d.properties.id === first.district)?.properties.name ?? 'Sri Lanka';
  const city = data.cities.find((c) => c.id === first.dsd);
  const stats = census().regions[first.dsd ?? first.district];
  const values = stats?.values;
  const uniqueNames = [...new Set(records.map((p) => p.name))];
  return <main className="code-page">
    <header className="code-header"><Link href="/" className="brand">SL Geo</Link><Link href="/#map">Explore map ↗</Link></header>
    <nav className="code-crumb"><Link href="/">Sri Lanka</Link><span>›</span><span>{district}</span><span>›</span><strong>{code}</strong></nav>
    <section className="code-hero">
      <div><p className="eyebrow">SRI LANKA POSTAL CODE</p><h1>{code}</h1><h2>{uniqueNames.join(', ')}</h2><p>{city?.name ? `${city.name} · ` : ''}{district} District, Sri Lanka</p></div>
      <Link className="map-link" href={`/?district=${first.district}&code=${code}`}>View on interactive map <span>↗</span></Link>
    </section>
    <section className="code-section"><h2>Post office details</h2><div className="detail-grid">
      <article><span>Postal code</span><strong>{code}</strong></article>
      <article><span>District</span><strong>{district}</strong></article>
      <article><span>DS division</span><strong>{city?.name ?? 'Not mapped'}</strong></article>
      <article><span>Other languages</span><strong>{[first.si, first.ta].filter(Boolean).join(' · ') || 'Not available'}</strong></article>
      <article><span>Location confidence</span><strong>{first.how === 'gps' ? 'Coordinate matched' : first.how === 'name' ? 'Approximate place-name match' : 'Not mapped'}</strong></article>
      <article><span>Source confirmation</span><strong>{first.confirmed ? 'Cross-checked with Sri Lanka Post list' : 'Single-source listing'}</strong></article>
    </div></section>
    <section className="code-section"><div className="section-heading"><div><p className="eyebrow">CENSUS OF POPULATION AND HOUSING 2024</p><h2>{stats?.name ?? district} {stats?.level === 'dsd' ? 'DS Division' : 'District'} at a glance</h2></div><span className="source-pill">2024 Census</span></div>
      {values ? <div className="stats-grid">
        <article><span>Population</span><strong>{number(values.population)}</strong></article>
        <article><span>Households</span><strong>{number(values.households)}</strong></article>
        <article><span>Male</span><strong>{number(values.male)}</strong><small>{percent(values.male, values.population)}</small></article>
        <article><span>Female</span><strong>{number(values.female)}</strong><small>{percent(values.female, values.population)}</small></article>
        <article><span>Age 0–14</span><strong>{number(values.age0_14)}</strong><small>{percent(values.age0_14, values.population)}</small></article>
        <article><span>Age 15–64</span><strong>{number(values.age15_64)}</strong><small>{percent(values.age15_64, values.population)}</small></article>
        <article><span>Age 65+</span><strong>{number(values.age65)}</strong><small>{percent(values.age65, values.population)}</small></article>
        <article><span>Piped water access</span><strong>{percent(values.pipedWater, values.waterHouseholds)}</strong></article>
        <article><span>Grid electricity</span><strong>{percent(values.gridPower, values.lightingHouseholds)}</strong></article>
        <article><span>Gas for cooking</span><strong>{percent(values.gasCooking, values.cookingHouseholds)}</strong></article>
      </div> : <p>District census summary is not available.</p>}
      <p className="data-note">Administrative-area census indicators are shown for context; they are not measurements for this individual post office or postal code. Source: Department of Census and Statistics, Sri Lanka.</p>
    </section>
    <footer className="code-footer">Postal area boundaries are estimates, not official postcode boundaries. Confirm postal details with Sri Lanka Post before relying on them. <Link href="/">Return to SL Geo</Link></footer>
  </main>;
}
