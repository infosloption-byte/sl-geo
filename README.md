# Sri Lanka Postal Code Finder (sl-geo)

Drill-down map of Sri Lanka: **province → district → city (DS division) → postal code**.
Next.js (App Router) + d3-geo SVG. No database, map tiles or API keys.

## Run

    npm install
    npm run dev          # http://localhost:3000
    npm run build:data   # regenerate public/data from data/raw
    npm test             # data integrity checks

## Data

| File | Source | Licence |
| --- | --- | --- |
| `data/raw/*.topo.json` | [nuuuwan/sl-topojson](https://github.com/nuuuwan/sl-topojson) (2020-11-20) | **None stated.** Confirm before commercial use. |
| `data/raw/postal-geo-sl.json` | npm [`geo-sl`](https://www.npmjs.com/package/geo-sl) | MIT |
| `data/raw/postal-lankapost.json` | npm [`lankapost`](https://www.npmjs.com/package/lankapost) | MIT |

GeoNames was not imported.

## Accuracy

- Province, district, DS division and village (GN) shapes are administrative boundaries, simplified for the web.
- There are no official postcode polygons here. A **postal area** is the set of village divisions nearest to a
  post office (within the same DS division where possible). Treat its edges as estimates.
- Offices are placed by listed GPS point when it falls inside the stated district, otherwise by a DS division or
  village with the same name. The rest are listed per district as "not yet placed".
- "City" means DS division.
- Verify codes against Sri Lanka Post before relying on them.
