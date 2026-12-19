// Helper for step 4 (drafting) in docs/ALEXANDRIA.md: turns a spec into data/projects/<id>.json.
// Usage: node pipeline/alexandria/draft.ts <spec.json> [--out data/projects]
//
// A spec is a list of project records in which every Polygon (a mass footprint or a demolition outline) may be
// replaced by a directive: {"$geom": {"parcels": [OBJECTID, ...] | "bldg": [OBJECTID, ...] | "rect": {...}, "steps": [...]}}.
// The directive picks a source shape and applies steps in order:
//   {"band": {"axis": "lat"|"lon", "from": 0-1, "to": 0-1}}  keep that share of the shape's bounding box (south to north, west to east)
//   {"inset": metres}                                         shrink
//   {"insetToArea": m2}                                       shrink until the area is about this
//   {"buffer": metres}                                        grow
// "rect": {"at": [lon, lat] | {"bldg": id}, "dx", "dy", "w", "d", "angle"} makes a w x d metre rectangle (angle in degrees
// clockwise from north) centred dx metres east and dy metres north of the anchor.
// Ground elevation is computed from a project's "groundFrom" (a list of parcel OBJECTIDs, or {"bldg": id} for a building) when it has no "groundElevationM".
// Footprints are approximate: list them in extraction.lowConfidenceFields.
import { readFileSync, writeFileSync } from 'node:fs';
import * as turf from '@turf/turf';

type Poly = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;
const PARCELS = 'https://maps.alexandriava.gov/arcgis/rest/services/alxParcelsWm/MapServer/0/query';
const BUILDINGS = 'https://maps.alexandriava.gov/arcgis/rest/services/alxBuildingsWm/MapServer/0/query';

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

const cache = new Map<string, Poly>();
async function load(layer: string, id: number): Promise<Poly> {
  const key = `${layer}:${id}`;
  if (!cache.has(key)) {
    const params = new URLSearchParams({ f: 'geojson', outSR: '4326', outFields: 'OBJECTID', where: `OBJECTID=${id}` });
    const features = (await getJson(`${layer}?${params}`)).features;
    if (!features?.length) throw new Error(`no feature ${id} in ${layer}`);
    cache.set(key, features[0]);
  }
  return cache.get(key)!;
}

function union(shapes: Poly[]): Poly {
  return shapes.length === 1 ? shapes[0] : (turf.union(turf.featureCollection(shapes)) as Poly);
}

function largestPolygon(shape: Poly): GeoJSON.Feature<GeoJSON.Polygon> {
  if (shape.geometry.type === 'Polygon') return shape as GeoJSON.Feature<GeoJSON.Polygon>;
  const parts = shape.geometry.coordinates.map((c) => turf.polygon(c));
  return parts.sort((a, b) => turf.area(b) - turf.area(a))[0];
}

function rectangle(lon: number, lat: number, dx: number, dy: number, w: number, d: number, angle: number): Poly {
  const mLat = 111320;
  const mLon = 111320 * Math.cos((lat * Math.PI) / 180);
  const a = (angle * Math.PI) / 180;
  const corner = (u: number, v: number): [number, number] => {
    // u runs across (east when angle is 0), v along (north when angle is 0), turned clockwise by angle
    const x = dx + u * Math.cos(a) + v * Math.sin(a);
    const y = dy - u * Math.sin(a) + v * Math.cos(a);
    return [lon + x / mLon, lat + y / mLat];
  };
  const ring = [corner(-w / 2, -d / 2), corner(w / 2, -d / 2), corner(w / 2, d / 2), corner(-w / 2, d / 2)];
  return turf.polygon([[...ring, ring[0]]]) as Poly;
}

async function resolve(g: any): Promise<GeoJSON.Polygon> {
  let shape: Poly;
  if (g.parcels) shape = union(await Promise.all(g.parcels.map((id: number) => load(PARCELS, id))));
  else if (g.bldg) shape = union(await Promise.all(g.bldg.map((id: number) => load(BUILDINGS, id))));
  else if (g.rect) {
    const r = g.rect;
    const [lon, lat] = Array.isArray(r.at) ? r.at : turf.centroid(await load(BUILDINGS, r.at.bldg)).geometry.coordinates;
    shape = rectangle(lon, lat, r.dx ?? 0, r.dy ?? 0, r.w, r.d, r.angle ?? 0);
  } else throw new Error('directive needs parcels, bldg or rect');

  for (const step of g.steps ?? []) {
    if (step.band) {
      const [w, s, e, n] = turf.bbox(shape);
      const { axis, from, to } = step.band;
      const box =
        axis === 'lat'
          ? turf.bboxPolygon([w - 1, s + (n - s) * from, e + 1, s + (n - s) * to])
          : turf.bboxPolygon([w + (e - w) * from, s - 1, w + (e - w) * to, n + 1]);
      shape = turf.intersect(turf.featureCollection([shape, box])) as Poly;
    } else if (step.inset !== undefined) {
      shape = turf.buffer(shape, -step.inset, { units: 'meters' }) as Poly;
    } else if (step.buffer !== undefined) {
      shape = turf.buffer(shape, step.buffer, { units: 'meters' }) as Poly;
    } else if (step.insetToArea !== undefined) {
      let lo = 0;
      let hi = 80;
      let best = shape;
      for (let i = 0; i < 22; i++) {
        const mid = (lo + hi) / 2;
        const trial = turf.buffer(shape, -mid, { units: 'meters' }) as Poly | undefined;
        if (!trial || turf.area(trial) < step.insetToArea) hi = mid;
        else {
          best = trial;
          lo = mid;
        }
      }
      shape = best;
    }
    if (!shape) throw new Error('shape vanished after a step: ' + JSON.stringify(step));
  }
  const polygon = turf.simplify(largestPolygon(shape), { tolerance: 0.000002, highQuality: true });
  const ring = polygon.geometry.coordinates[0].map(([x, y]) => [Number(x.toFixed(6)), Number(y.toFixed(6))]);
  return { type: 'Polygon', coordinates: [ring] };
}

async function walk(node: any): Promise<any> {
  if (Array.isArray(node)) return Promise.all(node.map(walk));
  if (node && typeof node === 'object') {
    if (node.$geom) return resolve(node.$geom);
    if (node.$source) {
      // "<case>/<file name prefix>": title and URL come from the Legistar list that alexandria:fetch saved
      const [caseNumber, prefix] = node.$source.split('/');
      const list = JSON.parse(readFileSync(`data/pdfs/alexandria/${caseNumber}/sources.json`, 'utf8'));
      const hit = list.find((s: any) => s.file.startsWith(prefix));
      if (!hit) throw new Error(`no source ${node.$source}`);
      return { kind: 'staff_report', title: `${caseNumber} ${hit.name} (${hit.body})`, url: hit.url, retrieved: hit.retrieved };
    }
    const out: any = {};
    for (const [k, v] of Object.entries(node)) out[k] = await walk(v);
    return out;
  }
  return node;
}

async function groundElevation(parcelIds: (number | { bldg: number })[]): Promise<number> {
  const shapes = await Promise.all(parcelIds.map((id: any) => (typeof id === "number" ? load(PARCELS, id) : load(BUILDINGS, id.bldg))));
  const fc = turf.featureCollection(shapes);
  const [lon, lat] = turf.centroid(fc).geometry.coordinates;
  const box = turf.bbox(fc);
  const pad = 0.0004;
  const points: [number, number][] = [[lon, box[1] - pad], [lon, box[3] + pad], [box[0] - pad, lat], [box[2] + pad, lat]];
  const values: number[] = [];
  for (const [x, y] of points) {
    const r = await getJson(`https://epqs.nationalmap.gov/v1/json?x=${x}&y=${y}&units=Meters&wkid=4326&includeDate=false`);
    values.push(Number(r.value));
  }
  values.sort((a, b) => a - b);
  const median = (values[1] + values[2]) / 2;
  const geoid = Number((await getJson(`https://geodesy.noaa.gov/api/geoid/ght?lat=${lat}&lon=${lon}`)).geoidHeight);
  return Number((median + geoid).toFixed(1));
}

const args = process.argv.slice(2);
const specFile = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'data/projects';
if (!specFile) throw new Error('usage: node pipeline/alexandria/draft.ts <spec.json> [--out dir]');

for (const spec of JSON.parse(readFileSync(specFile, 'utf8'))) {
  const groundFrom: (number | { bldg: number })[] | undefined = spec.groundFrom;
  delete spec.groundFrom;
  const project = await walk(spec);
  if (project.groundElevationM === undefined && groundFrom) project.groundElevationM = await groundElevation(groundFrom);
  writeFileSync(`${outDir}/${project.id}.json`, JSON.stringify(project, null, 2) + '\n');
  const areas = project.masses.map((m: any) => `${m.name}: ${Math.round(turf.area(m.footprint))} m2`);
  console.log(`${project.id}  ground ${project.groundElevationM} m\n  ${areas.join('\n  ')}`);
}
