// Turns data/montgomery-spec.json into data/projects/<id>.json.
// Usage: node pipeline/montgomery/draft.ts [spec.json] [--out data/projects]
//
// A mass footprint is {"$trace": [[lon, lat], ...]}, drawn from the approved site plans, the county's site-plan outlines
// and aerial photos (the county publishes no planned building outlines). "demolition" is {"buffer": metres, "hull":
// boolean} as for Fairfax County, or a list of polygons where only part of an existing building comes down. Ground
// elevation is the median of USGS points just outside the site, plus NOAA GEOID18.
import { readFileSync, writeFileSync } from 'node:fs';
import * as turf from '@turf/turf';
import { siteElevation } from '../elevation.ts';

type XY = [number, number];
const round = (ring: number[][]): XY[] => ring.map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))]);

// "$holes" are courtyard rings, unclosed like "$trace".
const footprint = (f: { $trace: XY[]; $holes?: XY[][] }): GeoJSON.Polygon => ({
  type: 'Polygon',
  coordinates: [f.$trace, ...(f.$holes ?? [])].map((ring) => round([...ring, ring[0]])),
});

async function groundElevation(outlines: GeoJSON.Polygon[]): Promise<number> {
  return (await siteElevation(turf.featureCollection(outlines.map((o) => turf.feature(o))), 0.0003)).ground;
}

const args = process.argv.slice(2);
const specFile = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out') ?? 'data/montgomery-spec.json';
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'data/projects';

const specs = JSON.parse(readFileSync(specFile, 'utf8'));
for (const spec of specs) {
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
}

// Look up the elevations for all the projects together, in one request.
await Promise.all(specs.map(async (spec: any) => (spec.groundElevationM ??= await groundElevation(spec.demolition))));

for (const spec of specs) {
  writeFileSync(`${outDir}/${spec.id}.json`, JSON.stringify(spec, null, 2) + '\n');
  console.log(`${spec.id}  ground ${spec.groundElevationM} m, ${spec.masses.length} masses`);
}
