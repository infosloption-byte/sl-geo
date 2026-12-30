// Integrity checks for the generated data. Run with: npm test
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { geoArea, geoContains } from 'd3-geo';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
const country = read('country.json');
const index = read('index.json');
const census = JSON.parse(fs.readFileSync(new URL('../data/census-2024.json', import.meta.url)));

assert.equal(country.provinces.features.length, 9);
assert.equal(country.districts.features.length, 25);
assert.equal(index.cities.length, 331);

const all = [...country.provinces.features, ...country.districts.features];
for (const d of country.districts.features) {
  const data = read(`d/${d.properties.id}.json`);
  all.push(...data.cities.features, ...data.areas.features);
  assert.ok(data.areas.features.length, `${d.properties.name} has no postal areas`);
}
for (const f of all) assert.ok(geoArea(f) < 0.01, `inside-out or oversized shape: ${f.properties.id}`);

for (const p of index.postal) {
  assert.match(p.code, /^\d{5}$/);
  if (p.dsd) assert.ok(p.dsd.startsWith(p.district), `${p.code} city is outside its district`);
}
const kandy = index.postal.find((p) => p.code === '20000');
assert.ok(geoContains(country.districts.features.find((d) => d.properties.name === 'Kandy'), kandy.point));
assert.equal(index.postal.find((p) => p.name === 'Fort' && p.code === '00100').dsd,
  index.cities.find((c) => c.name === 'Colombo' && c.district === 'LK-11').id);
console.log(`OK: ${all.length} shapes, ${index.postal.length} post office records`);
