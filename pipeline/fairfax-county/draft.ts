// Turns data/fairfax-county-spec.json into data/projects/<id>.json.
// Usage: node pipeline/fairfax-county/draft.ts [spec.json] [--out data/projects]
//
// Outlines come from the county's planned-buildings layer, which draws them from the approved site plans. A mass
// footprint is {"$planned": OBJECTID}, or {"$trace": [[lon, lat], ...]} where the layer has none (traced from aerial
// photos). "demolition" is {"buffer": metres, "hull": boolean}: the mass outlines grown by the buffer, or one convex
// hull around all of them; or {"rings": [...]} to give the cleared areas directly, as when a garage on the site stays. Ground elevation is the median of USGS points just outside the site, plus NOAA GEOID18.
import { readFileSync, writeFileSync } from 'node:fs';
import * as turf from '@turf/turf';

type XY = [number, number];
const PLANNED =
  'https://services1.arcgis.com/ioennV6PpG5Xodq0/ArcGIS/rest/services/Buildings_Planned_and_Buildings_Use_GFA/FeatureServer/0/query';

async function getJson(url: string): Promise<any> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  throw new Error(`request failed: ${url}`);
}

const round = (ring: number[][]): XY[] => ring.map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))]);

async function footprint(f: any): Promise<GeoJSON.Polygon> {
  if (f.$trace) return { type: 'Polygon', coordinates: [round([...f.$trace, f.$trace[0]])] };
  const params = new URLSearchParams({ f: 'geojson', outSR: '4326', outFields: 'OBJECTID', where: `OBJECTID=${f.$planned}` });
  const found = (await getJson(`${PLANNED}?${params}`)).features?.[0];
  if (found?.geometry.type !== 'Polygon') throw new Error(`no single polygon for planned building ${f.$planned}`);
  return { type: 'Polygon', coordinates: found.geometry.coordinates.map(round) };
}

async function groundElevation(outlines: GeoJSON.Polygon[]): Promise<number> {
  const shapes = turf.featureCollection(outlines.map((o) => turf.feature(o)));
  const [lon, lat] = turf.centroid(shapes).geometry.coordinates;
  const box = turf.bbox(shapes);
  const pad = 0.0003;
  const points: XY[] = [[lon, box[1] - pad], [lon, box[3] + pad], [box[0] - pad, lat], [box[2] + pad, lat]];
  const values: number[] = [];
  for (const [x, y] of points) {
    const r = await getJson(`https://epqs.nationalmap.gov/v1/json?x=${x}&y=${y}&units=Meters&wkid=4326&includeDate=false`);
    values.push(Number(r.value));
  }
  values.sort((a, b) => a - b);
  const geoid = Number((await getJson(`https://geodesy.noaa.gov/api/geoid/ght?lat=${lat}&lon=${lon}`)).geoidHeight);
  return Number(((values[1] + values[2]) / 2 + geoid).toFixed(1));
}

const args = process.argv.slice(2);
const specFile = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out') ?? 'data/fairfax-county-spec.json';
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'data/projects';

for (const spec of JSON.parse(readFileSync(specFile, 'utf8'))) {
  for (const mass of spec.masses) mass.footprint = await footprint(mass.footprint);
  const { buffer = 0, hull, rings } = spec.demolition;
  const outlines = spec.masses.map((m: any) => turf.polygon([m.footprint.coordinates[0]]));
  const shapes = hull ? [turf.convex(turf.explode(turf.featureCollection(outlines)))!] : outlines;
  spec.demolition = rings ? rings.map((ring: XY[]) => ({ type: 'Polygon', coordinates: [round(ring)] })) : shapes.map((shape: any) => {
    const grown = (turf.buffer(shape, buffer, { units: 'meters' }) as GeoJSON.Feature<GeoJSON.Polygon>).geometry;
    return { type: 'Polygon', coordinates: [round(grown.coordinates[0])] };
  });
  spec.groundElevationM ??= await groundElevation(spec.demolition);
  writeFileSync(`${outDir}/${spec.id}.json`, JSON.stringify(spec, null, 2) + '\n');
  console.log(`${spec.id}  ground ${spec.groundElevationM} m, ${spec.masses.length} masses`);
}
