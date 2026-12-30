// Builds public/data from data/raw. Run with: npm run build:data
import fs from 'node:fs';
import * as topo from 'topojson-client';
import { presimplify, simplify } from 'topojson-simplify';
import { geoArea, geoCentroid } from 'd3-geo';

const raw = (f) => JSON.parse(fs.readFileSync(new URL(`../data/raw/${f}`, import.meta.url)));
const outDir = new URL('../public/data/', import.meta.url);
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(new URL('d/', outDir), { recursive: true });

const norm = (s) => s.toLowerCase().replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
const DISTRICT_ALIAS = { monaragala: 'moneragala' };
const districtKey = (s) => norm(DISTRICT_ALIAS[s.toLowerCase()] ?? s);

// Simplify a topology (threshold is in square degrees; shared borders stay shared).
function load(name, minWeight) {
  let t = raw(`${name}.topo.json`);
  if (minWeight) t = simplify(presimplify(t), minWeight);
  return t;
}

const round = (c) => (typeof c[0] === 'number' ? [+c[0].toFixed(5), +c[1].toFixed(5)] : c.map(round));

// d3-geo is spherical: a ring wound the wrong way means "everything except this area".
function rewind(geometry) {
  const fix = (rings) =>
    geoArea({ type: 'Polygon', coordinates: [rings[0]] }) > 2 * Math.PI
      ? rings.map((r) => [...r].reverse())
      : rings;
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const out = polys
    .map((p) => p.filter((r) => r.length >= 4))
    .filter((p) => p.length)
    .map((p) => round(fix(p)));
  return { type: 'MultiPolygon', coordinates: out };
}

const features = (t) => topo.feature(t, t.objects.data).features;
const feature = (geometry, properties) => ({ type: 'Feature', properties, geometry: rewind(geometry) });

function inRing([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}
const contains = (f, p) =>
  f.geometry.coordinates.some((poly) => poly.filter((r) => inRing(p, r)).length % 2 === 1);

// ---------- boundaries ----------
const provinceT = load('province', 1e-7);
const districtT = load('district', 1e-7);
const dsdT = load('dsd', 5e-8);
const gndT = load('gnd', 2e-8);

const provinces = features(provinceT).map((f) => feature(f.geometry, { id: f.properties.id, name: f.properties.name }));
const districts = features(districtT).map((f) =>
  feature(f.geometry, { id: f.properties.id, name: f.properties.name, province: f.properties.id.slice(0, 4) }),
);
const dsds = features(dsdT).map((f) =>
  feature(f.geometry, { id: f.properties.id, name: f.properties.name, district: f.properties.id.slice(0, 5) }),
);
// Keep the raw GN geometry objects (arc references) so they can be merged later.
const gns = gndT.objects.data.geometries.map((g) => {
  const f = feature(topo.feature(gndT, g).geometry, {});
  return {
    g,
    id: g.properties.id,
    name: g.properties.name,
    district: g.properties.id.slice(0, 5),
    dsd: g.properties.id.slice(0, 7),
    centre: f.geometry.coordinates.length ? geoCentroid(f) : null,
  };
});

// ---------- postal records ----------
const districtByName = new Map(districts.map((d) => [districtKey(d.properties.name), d]));
const second = new Map(raw('postal-lankapost.json').map(([code, name, district]) => [code, { name, district }]));

const records = [];
const seen = new Set();
for (const [code, name, si, ta, districtName, lat, lon] of raw('postal-geo-sl.json')) {
  if (!/^\d{5}$/.test(code)) continue; // the source has placeholder codes
  const other = second.get(code);
  // Where the two sources disagree on the district, the second one matches the code ranges better.
  const chosen = other?.district || districtName;
  const district = districtByName.get(districtKey(chosen));
  if (!district) throw new Error(`Unknown district "${chosen}" for ${code} ${name}`);
  const key = `${code}|${norm(name)}`;
  if (seen.has(key)) continue;
  seen.add(key);
  records.push({
    code, name, si, ta,
    district: district.properties.id,
    point: lat && lon ? [+lon.toFixed(5), +lat.toFixed(5)] : null,
    confirmed: Boolean(other),
  });
}

// ---------- locate each post office ----------
const gnByName = new Map();
for (const gn of gns) {
  const key = `${gn.district}|${norm(gn.name)}`;
  if (!gnByName.has(key)) gnByName.set(key, []);
  gnByName.get(key).push(gn);
}
const dsdById = new Map(dsds.map((d) => [d.properties.id, d]));
const districtById = new Map(districts.map((d) => [d.properties.id, d]));

const distance = (a, b) => Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]);
const MAX_GAP = 0.045; // about 5 km

// A town that shares its name with a DS division, or failing that a village (GN division),
// in the same district, if unambiguous.
function placeNamed(r) {
  const town = dsds.find((d) => d.properties.district === r.district && norm(d.properties.name) === norm(r.name));
  if (town) {
    const c = geoCentroid(town);
    return { point: [+c[0].toFixed(5), +c[1].toFixed(5)], dsd: town.properties.id, wide: true };
  }
  const matches = gnByName.get(`${r.district}|${norm(r.name)}`);
  if (!matches || new Set(matches.map((m) => m.dsd)).size !== 1) return null;
  const m = matches[0];
  if (!m.centre || !dsdById.has(m.dsd)) return null;
  return { point: [+m.centre[0].toFixed(5), +m.centre[1].toFixed(5)], dsd: m.dsd };
}

const moves = new Map(); // listed location -> corrected location, shared by aliases
const listedKey = (r) => `${r.district}|${r.code}|${r.point}`;
for (const r of records) {
  const village = placeNamed(r);
  if (!village || !r.point) continue;
  const inside = village.wide && contains(dsdById.get(village.dsd), r.point);
  if (!inside && distance(village.point, r.point) > (village.wide ? 3 * MAX_GAP : MAX_GAP)) {
    moves.set(listedKey(r), village);
  }
}

for (const r of records) {
  const district = districtById.get(r.district);
  const moved = r.point && moves.get(listedKey(r));
  const listedOk = !moved && r.point && contains(district, r.point);
  const listedDsd = listedOk
    ? dsds.find((d) => d.properties.district === r.district && contains(d, r.point))?.properties.id
    : null;
  const fallback = moved || placeNamed(r);
  if (listedDsd) Object.assign(r, { how: 'gps', dsd: listedDsd });
  else if (fallback) Object.assign(r, { how: 'name', point: fallback.point, dsd: fallback.dsd });
  else Object.assign(r, { how: 'none', point: null, dsd: null });
}

// ---------- estimated postal areas ----------
// One "site" per distinct location; codes sharing a location share an area.
const sites = new Map();
for (const r of records) {
  if (!r.point) continue;
  const id = `${r.district}@${r.point.join(',')}`;
  if (!sites.has(id)) sites.set(id, { id, point: r.point, district: r.district, dsd: r.dsd, codes: [] });
  sites.get(id).codes.push(r.code);
  r.site = id;
}
const allSites = [...sites.values()];
const areaGroups = new Map(); // `${dsd}|${site}` -> GN geometries
for (const gn of gns) {
  if (!gn.centre || !dsdById.has(gn.dsd)) continue;
  // Prefer an office inside the same DS division, otherwise the nearest one in the district.
  let pool = allSites.filter((s) => s.dsd === gn.dsd);
  if (!pool.length) pool = allSites.filter((s) => s.district === gn.district);
  if (!pool.length) continue;
  const best = pool.reduce((a, b) => (distance(gn.centre, b.point) < distance(gn.centre, a.point) ? b : a));
  const key = `${gn.dsd}|${best.id}`;
  if (!areaGroups.has(key)) areaGroups.set(key, []);
  areaGroups.get(key).push(gn.g);
}

// ---------- write ----------
const collection = (f) => ({ type: 'FeatureCollection', features: f });
const write = (file, data) => fs.writeFileSync(new URL(file, outDir), JSON.stringify(data));

write('country.json', {
  provinces: collection(provinces),
  districts: collection(districts),
});

for (const d of districts) {
  const id = d.properties.id;
  const areas = [];
  for (const [key, geoms] of areaGroups) {
    const [dsd, site] = key.split('|');
    if (!dsd.startsWith(id)) continue;
    const f = feature(topo.merge(gndT, geoms), { id: key, dsd, site, codes: sites.get(site).codes });
    if (f.geometry.coordinates.length) areas.push(f);
  }
  write(`d/${id}.json`, {
    cities: collection(dsds.filter((x) => x.properties.district === id)),
    areas: collection(areas),
  });
}

records.sort((a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name));
write('index.json', {
  cities: dsds.map((d) => d.properties),
  postal: records.map(({ code, name, si, ta, district, dsd, site, point, how, confirmed }) => ({
    code, name, si, ta, district, dsd, site: site ?? null, point, how, confirmed,
  })),
});

const count = (fn) => records.filter(fn).length;
console.log({
  provinces: provinces.length, districts: districts.length, cities: dsds.length,
  records: records.length, codes: new Set(records.map((r) => r.code)).size,
  gps: count((r) => r.how === 'gps'), byName: count((r) => r.how === 'name'), unlocated: count((r) => r.how === 'none'),
  confirmed: count((r) => r.confirmed), sites: allSites.length, areas: areaGroups.size,
});
