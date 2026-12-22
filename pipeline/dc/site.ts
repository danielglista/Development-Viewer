// Helper for step 3 (drafting) in docs/DC.md: parcels and ground elevation for a site.
// Usage: node pipeline/dc/site.ts "2873 1112" [...]   current record lots with each square and lot
//        node pipeline/dc/site.ts --near <lon> <lat> [metres]       parcels within a radius of a point (default 60)
// Add --out <file> to write the parcels as GeoJSON, and --elevation for grade at the parcels' centre
// (USGS elevation at a few points just outside the site, median, plus the NOAA GEOID18 height; see ADDING_A_PROJECT.md).
import { writeFileSync } from 'node:fs';
import * as turf from '@turf/turf';
import { siteElevation } from '../elevation.ts';

const PARCELS = 'https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Property_and_Land_WebMercator/FeatureServer/35/query'; // record lots; lots are renumbered, so look up by point
const args = process.argv.slice(2);
const flag = (name: string) => args.indexOf(name);
const out = flag('--out') >= 0 ? args[flag('--out') + 1] : undefined;
const elevation = flag('--elevation') >= 0;

async function query(params: Record<string, string>) {
  const url = `${PARCELS}?${new URLSearchParams({ f: 'geojson', outSR: '4326', outFields: 'OBJECTID,SSL,STATEDAREA,STATUS', ...params })}`;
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
  // Names a square and lot, for example "2873 1112" (the SSL value).
  for (const ssl of args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out')) {
    features.push(...(await query({ where: `SSL='${ssl.replace(/'/g, "''")}' AND STATUS=1` })));
  }
}

for (const f of features) {
  const [lon, lat] = turf.centroid(f).geometry.coordinates;
  const p = f.properties!;
  console.log(`${p.OBJECTID}\t${p.SSL}\t${Math.round(p.STATEDAREA)} sf\t${lon.toFixed(5)},${lat.toFixed(5)}`);
}
if (out) writeFileSync(out, JSON.stringify(turf.featureCollection(features)));

if (elevation && features.length) {
  // Points a little outside the site on each side, standing in for the street.
  const { values, median, geoid, ground } = await siteElevation(turf.featureCollection(features), 0.0004);
  console.log(`elevation NAVD88 ${values.map((v) => v.toFixed(1)).join(', ')} -> median ${median.toFixed(1)} m; geoid ${geoid} m; groundElevationM ${ground}`);
}
