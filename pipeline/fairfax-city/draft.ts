// Turns data/fairfax-city-spec.json into data/projects/<id>.json.
// Usage: node pipeline/fairfax-city/draft.ts [spec.json] [--out data/projects]
//
// Fairfax City's outlines are traced from the site plans, so a spec gives them in drawing coordinates. Each project has
// "views": named drawings, each with "control" pairs [[x, y], [east, north]] that tie a drawing point (y down) to a lot
// corner in metres from the project's "origin" [lon, lat]. A mass footprint or demolition outline is then
// {"$trace": {"view": name, "ring": [[x, y], ...], "holes": [...], "buffer": metres}}.
// Ground elevation is taken at the first demolition outline: USGS points just outside it, median, plus NOAA GEOID18.
import { readFileSync, writeFileSync } from 'node:fs';
import * as turf from '@turf/turf';
import { siteElevation } from '../elevation.ts';

type XY = [number, number];

/** Least-squares similarity (scale, turn, shift) from drawing points to metres. */
function fit(control: [XY, XY][]) {
  const n = control.length;
  const src = control.map(([[x, y]]) => [x, -y]);
  const dst = control.map(([, m]) => m);
  const mean = (p: number[][], i: number) => p.reduce((s, q) => s + q[i], 0) / n;
  const [sx, sy, dx, dy] = [mean(src, 0), mean(src, 1), mean(dst, 0), mean(dst, 1)];
  let a = 0;
  let b = 0;
  let d = 0;
  for (let i = 0; i < n; i++) {
    const [u, v] = [src[i][0] - sx, src[i][1] - sy];
    const [e, f] = [dst[i][0] - dx, dst[i][1] - dy];
    a += u * e + v * f;
    b += u * f - v * e;
    d += u * u + v * v;
  }
  a /= d;
  b /= d;
  const apply = ([x, y]: XY): XY => [dx + a * (x - sx) - b * (-y - sy), dy + b * (x - sx) + a * (-y - sy)];
  const worst = Math.max(...control.map(([p, m]) => Math.hypot(apply(p)[0] - m[0], apply(p)[1] - m[1])));
  return { apply, worst, metresPerUnit: Math.hypot(a, b) };
}

async function groundElevation(outline: GeoJSON.Polygon): Promise<number> {
  return (await siteElevation(turf.featureCollection([turf.feature(outline)]), 0.0003)).ground;
}

const args = process.argv.slice(2);
const specFile = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out') ?? 'data/fairfax-city-spec.json';
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'data/projects';

const specs = JSON.parse(readFileSync(specFile, 'utf8'));
const drafts: { spec: any; report: string[] }[] = [];
for (const spec of specs) {
  const [lon0, lat0]: XY = spec.origin;
  const views = spec.views;
  delete spec.origin;
  delete spec.views;
  const k = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const lonLat = ([e, n]: XY): XY => [Number((lon0 + e / k).toFixed(6)), Number((lat0 + n / 111320).toFixed(6))];
  const fits = Object.fromEntries(Object.entries<any>(views).map(([name, v]) => [name, fit(v.control)]));
  const report = Object.entries(fits).map(([name, f]) => `${name}: fit within ${f.worst.toFixed(1)} m`);

  const trace = (t: any): GeoJSON.Polygon => {
    const f = fits[t.view];
    const close = (ring: XY[]) => {
      const out = ring.map((p) => lonLat(f.apply(p)));
      return [...out, out[0]];
    };
    let polygon: GeoJSON.Polygon = { type: 'Polygon', coordinates: [t.ring, ...(t.holes ?? [])].map(close) };
    if (t.buffer) {
      const grown = turf.buffer(turf.feature(polygon), t.buffer, { units: 'meters' })!.geometry as GeoJSON.Polygon;
      polygon = { type: 'Polygon', coordinates: [grown.coordinates[0].map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))])] };
    }
    return polygon;
  };
  for (const mass of spec.masses) mass.footprint = trace(mass.footprint.$trace);
  spec.demolition = spec.demolition.map((d: any) => trace(d.$trace));
  drafts.push({ spec, report });
}

// Look up the elevations for all the projects together, in one request.
await Promise.all(specs.map(async (spec: any) => (spec.groundElevationM ??= await groundElevation(spec.demolition[0]))));

for (const { spec, report } of drafts) {
  writeFileSync(`${outDir}/${spec.id}.json`, JSON.stringify(spec, null, 2) + '\n');
  const areas = spec.masses.map((m: any) => `${m.name}: ${Math.round(turf.area(turf.feature(m.footprint)))} m2`);
  console.log(`${spec.id}  ground ${spec.groundElevationM} m\n  ${[...report, ...areas].join('\n  ')}`);
}
