import type { Feature, FeatureCollection, MultiPolygon } from 'geojson';

export type Region = { id: string; name: string };
export type ProvinceFeature = Feature<MultiPolygon, Region>;
export type DistrictFeature = Feature<MultiPolygon, Region & { province: string }>;
export type CityFeature = Feature<MultiPolygon, Region & { district: string }>;
export type AreaFeature = Feature<MultiPolygon, { id: string; dsd: string; site: string; codes: string[] }>;

export type Country = {
  provinces: FeatureCollection<MultiPolygon, ProvinceFeature['properties']>;
  districts: FeatureCollection<MultiPolygon, DistrictFeature['properties']>;
};
export type DistrictData = {
  cities: FeatureCollection<MultiPolygon, CityFeature['properties']>;
  areas: FeatureCollection<MultiPolygon, AreaFeature['properties']>;
};
export type Postal = {
  code: string; name: string; si: string; ta: string;
  district: string; dsd: string | null; site: string | null;
  point: [number, number] | null;
  how: 'gps' | 'name' | 'none';
  confirmed: boolean;
};
export type Index = { cities: (Region & { district: string })[]; postal: Postal[] };
export type Selection = { province?: string; district?: string; city?: string; code?: string };
