'use client';

import { useMemo, useState } from 'react';
import type { Country, Index, Selection } from '@/lib/types';

type Hit = { key: string; title: string; sub: string; sel: Selection };

export default function Search({ index, country, onSelect }: { index: Index; country: Country; onSelect: (s: Selection) => void }) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const districtName = new Map(country.districts.features.map((d) => [d.properties.id, d.properties.name]));
    const rank = (text: string) => (text.toLowerCase().startsWith(term) ? 0 : text.toLowerCase().includes(term) ? 1 : -1);
    const found: (Hit & { r: number })[] = [];
    const add = (texts: string[], hit: Hit, bonus: number) => {
      const scores = texts.map(rank).filter((s) => s >= 0);
      if (scores.length) found.push({ ...hit, r: Math.min(...scores) * 10 + bonus });
    };
    for (const d of country.districts.features) {
      const { id, name, province } = d.properties;
      add([name], { key: id, title: name, sub: 'District', sel: { province, district: id } }, 0);
    }
    for (const c of index.cities) {
      add([c.name], { key: c.id, title: c.name, sub: `City · ${districtName.get(c.district)}`,
        sel: { province: c.id.slice(0, 4), district: c.district, city: c.id } }, 1);
    }
    for (const p of index.postal) {
      add([p.code, p.name, p.si, p.ta], {
        key: `${p.code}-${p.name}`, title: `${p.code} · ${p.name}`, sub: `Post office · ${districtName.get(p.district)}`,
        sel: { province: p.district.slice(0, 4), district: p.district, city: p.dsd ?? undefined, code: p.code },
      }, 2);
    }
    return found.sort((a, b) => a.r - b.r || a.title.localeCompare(b.title)).slice(0, 12);
  }, [q, index, country]);

  const pick = (h: Hit) => { onSelect(h.sel); setQ(''); };

  return (
    <div className="search">
      <input type="search" value={q} placeholder="Search town or postal code" aria-label="Search town or postal code"
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && hits[0]) pick(hits[0]);
          if (e.key === 'Escape') setQ('');
        }} />
      {q.trim().length >= 2 && (
        <ul className="hits">
          {hits.map((h) => (
            <li key={h.key}>
              <button className="row" onClick={() => pick(h)}><span>{h.title}</span><span className="meta">{h.sub}</span></button>
            </li>
          ))}
          {!hits.length && <li className="note">No match for “{q.trim()}”.</li>}
        </ul>
      )}
    </div>
  );
}
