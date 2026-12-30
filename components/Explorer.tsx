'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Country, DistrictData, Index, Postal, Selection } from '@/lib/types';
import MapView, { type Shape, type Dot } from './MapView';
import Search from './Search';
import Link from 'next/link';

const HUES: Record<string, number> = {
  'LK-1': 12, 'LK-2': 140, 'LK-3': 198, 'LK-4': 268, 'LK-5': 322,
  'LK-6': 42, 'LK-7': 28, 'LK-8': 95, 'LK-9': 230,
};
const fill = (province: string, i: number) => `hsl(${HUES[province] ?? 0} 48% ${62 + ((i * 7) % 22)}%)`;

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

function readUrl(): Selection {
  const q = new URLSearchParams(window.location.search);
  const code = q.get('code') ?? undefined;
  const city = q.get('city') ?? undefined;
  const district = q.get('district') ?? city?.slice(0, 5);
  const province = q.get('province') ?? district?.slice(0, 4);
  return { province, district, city, code };
}

export default function Explorer() {
  const [country, setCountry] = useState<Country>();
  const [index, setIndex] = useState<Index>();
  const [detail, setDetail] = useState<{ id: string; data: DistrictData }>();
  const [sel, setSel] = useState<Selection>({});
  const [error, setError] = useState('');
  const [hover, setHover] = useState<string>();

  useEffect(() => {
    setSel(readUrl());
    const onPop = () => setSel(readUrl());
    window.addEventListener('popstate', onPop);
    Promise.all([getJson<Country>('/data/country.json'), getJson<Index>('/data/index.json')])
      .then(([c, i]) => { setCountry(c); setIndex(i); })
      .catch((e) => setError(String(e)));
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const id = sel.district;
    if (!id) return;
    let stale = false;
    getJson<DistrictData>(`/data/d/${id}.json`)
      .then((data) => !stale && setDetail({ id, data }))
      .catch((e) => !stale && setError(String(e)));
    return () => { stale = true; };
  }, [sel.district]);

  const go = useCallback((next: Selection) => {
    const q = new URLSearchParams();
    if (next.city) q.set('city', next.city);
    else if (next.district) q.set('district', next.district);
    else if (next.province) q.set('province', next.province);
    if (next.code) {
      q.set('code', next.code);
      if (next.district) q.set('district', next.district);
    }
    const s = q.toString();
    window.history.pushState(null, '', s ? `?${s}` : window.location.pathname);
    setSel(next);
    setHover(undefined);
  }, []);

  const view = useMemo(() => {
    if (!country || !index) return null;
    const province = country.provinces.features.find((f) => f.properties.id === sel.province);
    const district = country.districts.features.find((f) => f.properties.id === sel.district);
    const data = detail && detail.id === sel.district ? detail.data : undefined;
    const city = data?.cities.features.find((f) => f.properties.id === sel.city);
    const inDistrict = district ? index.postal.filter((p) => p.district === district.properties.id) : [];
    const inCity = city ? inDistrict.filter((p) => p.dsd === city.properties.id) : [];
    const selected = sel.code ? inDistrict.filter((p) => p.code === sel.code) : [];

    let shapes: Shape[] = [];
    let dots: Dot[] = [];
    let focus: Shape['feature'][] = [];
    const context: Shape['feature'][] = country.provinces.features;
    const toDot = (p: Postal, label: boolean): Dot => ({
      key: `${p.code}-${p.name}`, point: p.point!, label: label ? `${p.code} ${p.name}` : p.code,
      active: p.code === sel.code, onClick: () => go({ ...sel, city: p.dsd ?? undefined, code: p.code }),
    });

    if (district && data) {
      const pid = district.properties.province;
      if (city) {
        const areas = data.areas.features.filter((a) => a.properties.dsd === city.properties.id);
        shapes = areas.map((a, i) => {
          const names = inDistrict.filter((p) => p.site === a.properties.site);
          const label = [...new Set(a.properties.codes)].join(' / ');
          return {
            id: a.properties.id, feature: a, fill: fill(pid, i * 2), label,
            title: `${label} · ${names[0]?.name ?? ''} (estimated area)`,
            active: !!sel.code && a.properties.codes.includes(sel.code),
            onClick: () => go({ ...sel, code: a.properties.codes[0] }),
          };
        });
        focus = [city];
        // Area labels already carry the code; dots only mark where each office is.
        dots = inCity.filter((p) => p.point).map((p) => ({ ...toDot(p, false), label: '' }));
      } else {
        shapes = data.cities.features.map((c, i) => ({
          id: c.properties.id, feature: c, fill: fill(pid, i), label: c.properties.name,
          title: c.properties.name,
          active: selected.some((p) => p.dsd === c.properties.id),
          onClick: () => go({ province: pid, district: district.properties.id, city: c.properties.id }),
        }));
        focus = [district];
        dots = selected.filter((p) => p.point).map((p) => toDot(p, true));
      }
    } else if (province) {
      const list = country.districts.features.filter((d) => d.properties.province === province.properties.id);
      shapes = list.map((d, i) => ({
        id: d.properties.id, feature: d, fill: fill(province.properties.id, i), label: d.properties.name,
        title: d.properties.name, active: d.properties.id === sel.district,
        onClick: () => go({ province: province.properties.id, district: d.properties.id }),
      }));
      focus = [province];
    } else {
      shapes = country.provinces.features.map((p) => ({
        id: p.properties.id, feature: p, fill: fill(p.properties.id, 1), label: p.properties.name,
        title: `${p.properties.name} Province`, active: false,
        onClick: () => go({ province: p.properties.id }),
      }));
      focus = country.provinces.features;
    }
    return { province, district, city, data, inDistrict, inCity, selected, shapes, dots, focus, context };
  }, [country, index, detail, sel, go]);

  if (error) return <p className="status">Could not load map data. {error}</p>;
  if (!view || !country || !index) return <p className="status">Loading map…</p>;

  const { province, district, city, data, inDistrict, inCity, selected } = view;
  const focusKey = city?.properties.id ?? (district && data ? district.properties.id : province?.properties.id) ?? 'LK';
  const count = (prefix: string) => new Set(index.postal.filter((p) => p.district.startsWith(prefix)).map((p) => p.code)).size;

  const row = (key: string, name: string, meta: string, onClick: () => void, active = false) => (
    <li key={key}>
      <button className={active ? 'row active' : 'row'} onClick={onClick}
        onMouseEnter={() => setHover(key)} onMouseLeave={() => setHover(undefined)}>
        <span>{name}</span><span className="meta">{meta}</span>
      </button>
    </li>
  );
  const codeRow = (p: Postal) => (
    <li key={`${p.code}-${p.name}`}>
      <button className={p.code === sel.code ? 'row active' : 'row'}
        onClick={() => go({ province: sel.province, district: sel.district, city: p.dsd ?? undefined, code: p.code })}>
        <span>{p.name}{p.how === 'name' && <em title="Placed using an area of the same name"> ≈</em>}</span>
        <span className="code">{p.code}</span>
      </button>
    </li>
  );
  const unmapped = inDistrict.filter((p) => !p.dsd);

  return (
    <main className="app" id="map">
      <aside className="panel">
        <header>
          <h1>Sri Lanka Postal Code Finder</h1>
          <Search index={index} country={country} onSelect={go} />
          <nav aria-label="Breadcrumb">
            <button onClick={() => go({})}>Sri Lanka</button>
            {province && <button onClick={() => go({ province: province.properties.id })}>{province.properties.name}</button>}
            {district && <button onClick={() => go({ province: sel.province, district: sel.district })}>{district.properties.name}</button>}
            {city && <button onClick={() => go({ province: sel.province, district: sel.district, city: sel.city })}>{city.properties.name}</button>}
          </nav>
        </header>

        {selected.length > 0 && <CodeCard records={selected} index={index} />}

        {city ? (
          <section>
            <h2>Postal codes in {city.properties.name} <small>{inCity.length}</small></h2>
            {inCity.length ? <ul>{inCity.map(codeRow)}</ul> : (
              <p className="note">No post office is located inside this division. Areas on the map show the nearest office in the district.</p>
            )}
          </section>
        ) : district ? (
          <section>
            <h2>Cities (DS divisions) <small>{data?.cities.features.length ?? '…'}</small></h2>
            <ul>{data?.cities.features.slice().sort((a, b) => a.properties.name.localeCompare(b.properties.name)).map((c) =>
              row(c.properties.id, c.properties.name,
                `${inDistrict.filter((p) => p.dsd === c.properties.id).length} offices`,
                () => go({ ...sel, city: c.properties.id, code: undefined })))}</ul>
            {unmapped.length > 0 && (
              <details>
                <summary>{unmapped.length} offices not yet placed on the map</summary>
                <ul>{unmapped.map(codeRow)}</ul>
              </details>
            )}
          </section>
        ) : province ? (
          <section>
            <h2>Districts</h2>
            <ul>{country.districts.features.filter((d) => d.properties.province === sel.province).map((d) =>
              row(d.properties.id, d.properties.name, `${count(d.properties.id)} codes`,
                () => go({ province: sel.province, district: d.properties.id })))}</ul>
          </section>
        ) : (
          <section>
            <h2>Provinces</h2>
            <ul>{country.provinces.features.map((p) =>
              row(p.properties.id, p.properties.name, `${count(p.properties.id)} codes`,
                () => go({ province: p.properties.id })))}</ul>
          </section>
        )}
        <footer>
          Boundaries are administrative divisions. Sri Lanka has no official postcode boundaries, so postal areas are
          estimates built from village (GN) divisions nearest each post office. Confirm with Sri Lanka Post before relying on a code.
        </footer>
      </aside>
      <MapView shapes={view.shapes} dots={view.dots} focus={view.focus} context={view.context}
        focusKey={focusKey} hover={hover} />
    </main>
  );
}

function CodeCard({ records, index }: { records: Postal[]; index: Index }) {
  const [copied, setCopied] = useState('');
  const first = records[0];
  const city = index.cities.find((c) => c.id === first.dsd)?.name;
  const names = [...new Set(records.map((r) => r.name))];
  return (
    <div className="card">
      <Link className="big code-detail-link" href={`/code/${first.code}`} aria-label={`View details for postal code ${first.code}`}>{first.code}</Link>
      <div>
        <strong>{names.join(', ')}</strong>
        <div className="meta">{[first.si, first.ta].filter(Boolean).join(' · ')}</div>
        <div className="meta">
          {city ? `${city} · ` : ''}
          {first.how === 'gps' ? 'Placed by GPS' : first.how === 'name' ? 'Placed by place name (approximate)' : 'Location not yet mapped'}
          {!first.confirmed && ' · single source'}
        </div>
      </div>
      <button onClick={() => navigator.clipboard?.writeText(first.code).then(() => setCopied(first.code))}>
        {copied === first.code ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
