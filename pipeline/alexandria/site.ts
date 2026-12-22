// Helper for step 3 (drafting) in docs/ALEXANDRIA.md: parcels and ground elevation for a site.
// Usage: node pipeline/alexandria/site.ts "6025 DUKE" ["5801 DUKE" ...]   parcels whose ADDRESS_GIS starts with each
//        node pipeline/alexandria/site.ts --near <lon> <lat> [metres]       parcels within a radius of a point (default 60)
// Add --out <file> to write the parcels as GeoJSON, and --elevation for grade at the parcels' centre
// (USGS elevation at a few points just outside the site, median, plus the NOAA GEOID18 height; see ADDING_A_PROJECT.md).
import { writeFileSync } from 'node:fs';
import * as turf from '@turf/turf';
import { siteElevation } from '../elevation.ts';

const PARCELS = 'https://maps.alexandriava.gov/arcgis/rest/services/alxParcelsWm/MapServer/0/query';
const args = process.argv.slice(2);
const flag = (name: string) => args.indexOf(name);
const out = flag('--out') >= 0 ? args[flag('--out') + 1] : undefined;
const elevation = flag('--elevation') >= 0;

async function query(params: Record<string, string>) {
  const url = `${PARCELS}?${new URLSearchParams({ f: 'geojson', outSR: '4326', outFields: 'OBJECTID,ADDRESS_GIS,PID_GIS,LAND_SF,ZONING', ...params })}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()).features as GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[];
}

let features: GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>[] = [];
if (flag('--near') >= 0) {
  const [lon, lat, metres = '60'] = args.slice(flag('--near') + 1);
  features = await query({
    geometry: `${lon},${lat}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    distance: metres,
    units: 'esriSRUnit_Meter',
    spatialRel: 'esriSpatialRelIntersects',
  });
} else {
  const prefixes = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
  for (const prefix of prefixes) {
    features.push(...(await query({ where: `ADDRESS_GIS LIKE '${prefix.replace(/'/g, "''").toUpperCase()}%'` })));
  }
}

for (const f of features) {
  const [lon, lat] = turf.centroid(f).geometry.coordinates;
  const p = f.properties!;
  console.log(`${p.OBJECTID}\t${p.ADDRESS_GIS}\t${Math.round(p.LAND_SF)} sf\t${p.ZONING}\t${lon.toFixed(5)},${lat.toFixed(5)}`);
}
if (out) writeFileSync(out, JSON.stringify(turf.featureCollection(features)));

if (elevation && features.length) {
  // Points a little outside the site on each side, standing in for the street.
  const { values, median, geoid, ground } = await siteElevation(turf.featureCollection(features), 0.0004);
  console.log(`elevation NAVD88 ${values.map((v) => v.toFixed(1)).join(', ')} -> median ${median.toFixed(1)} m; geoid ${geoid} m; groundElevationM ${ground}`);
}
