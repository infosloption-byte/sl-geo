# Sri Lanka Postal Code Finder (sl-geo)

Drill-down map of Sri Lanka: **province → district → city (DS division) → postal code**.
Next.js (App Router) + d3-geo SVG overlays. Street, satellite and terrain basemaps use public tile services; no database or API keys.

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
| `data/raw/postal-lankapost.json` | npm [`lankapost`](https://www.npmjs.com/package/lankapost) | MIT |\n| `public/data/census-2024.json` | Department of Census and Statistics, Sri Lanka; extracted from [nuuuwan/lk_census_2024](https://github.com/nuuuwan/lk_census_2024) | Source data attribution required; see upstream repository |

GeoNames was not imported.

## Accuracy

- Province, district, DS division and village (GN) shapes are administrative boundaries, simplified for the web.
- There are no official postcode polygons here. A **postal area** is the set of village divisions nearest to a
  post office (within the same DS division where possible). Treat its edges as estimates.
- Offices are placed by listed GPS point when it falls inside the stated district, otherwise by a DS division or
  village with the same name. The rest are listed per district as "not yet placed".
- "City" means DS division.
- Census summaries are available for the country, provinces, districts and DS divisions. Household access percentages use the corresponding Census table denominator.\n- Census statistics are contextual administrative-area totals, not post-office-specific estimates.\n- Map imagery is supplied by OpenStreetMap, OpenTopoMap and Esri; attribution is displayed on the map. Tile-service terms and usage limits apply.\n- Verify codes against Sri Lanka Post before relying on them.
