// Turns data/montgomery-spec.json into data/projects/<id>.json.
// Usage: node pipeline/montgomery/draft.ts [spec.json] [--out data/projects]
//
// A mass footprint is {"$trace": [[lon, lat], ...]}, drawn from the approved site plans, the county's site-plan outlines
// and aerial photos (the county publishes no planned building outlines). "demolition" is {"buffer": metres, "hull":
// boolean} as for Fairfax County, or a list of polygons where only part of an existing building comes down. Ground
// elevation is the median of USGS points just outside the site, plus NOAA GEOID18.
import { readFileSync, writeFileSync } from 'node:fs';
import * as turf from '@turf/turf';

type XY = [number, number];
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

const footprint = (f: { $trace: XY[] }): GeoJSON.Polygon => ({ type: 'Polygon', coordinates: [round([...f.$trace, f.$trace[0]])] });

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
const specFile = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out') ?? 'data/montgomery-spec.json';
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'data/projects';

for (const spec of JSON.parse(readFileSync(specFile, 'utf8'))) {
  for (const mass of spec.masses) mass.footprint = footprint(mass.footprint);
  if (!Array.isArray(spec.demolition)) {
    const { buffer, hull } = spec.demolition;
    const outlines = spec.masses.map((m: any) => turf.polygon([m.footprint.coordinates[0]]));
    const shapes = hull ? [turf.convex(turf.explode(turf.featureCollection(outlines)))!] : outlines;
    spec.demolition = shapes.map((shape: any) => {
      const grown = (turf.buffer(shape, buffer, { units: 'meters' }) as GeoJSON.Feature<GeoJSON.Polygon>).geometry;
      return { type: 'Polygon', coordinates: [round(grown.coordinates[0])] };
    });
  }
  spec.groundElevationM ??= await groundElevation(spec.demolition);
  writeFileSync(`${outDir}/${spec.id}.json`, JSON.stringify(spec, null, 2) + '\n');
  console.log(`${spec.id}  ground ${spec.groundElevationM} m, ${spec.masses.length} masses`);
}
