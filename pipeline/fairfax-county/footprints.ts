// Existing buildings for Fairfax County. The county layer has no height for any footprint traced from its 2022-2023
// photos, which includes many towers. Those footprints get, in order:
//   1. the outlines and heights of the county's planned-buildings layer (towers and bases drawn separately), where one
//      falls on the footprint;
//   2. a height from OpenStreetMap, saved in data/fairfax-county-heights.json;
//   3. a typical height for the building type.
// Planned outlines are used only where a footprint or a tall OpenStreetMap building shows something was built, so
// unbuilt projects are not drawn. Tall OpenStreetMap buildings that are still missing or far too low after that (many
// are newer than the county's photos) are added with their own outlines.
import { readFileSync } from 'node:fs';
import * as turf from '@turf/turf';

const SERVICES = 'https://services1.arcgis.com/ioennV6PpG5Xodq0/ArcGIS/rest/services';
const FT_PER_FLOOR = 11;
const TYPICAL_FT: Record<string, number> = { SFR: 27, MFR: 45, MH: 14, C: 30, O: 15, I: 25, P: 30, MG: 40, MU: 60 };

type Feature = { attributes: Record<string, number | string | null>; geometry?: { rings: number[][][] } };

async function getAll(layer: string, where: string, fields: string): Promise<Feature[]> {
  const out: Feature[] = [];
  for (;;) {
    const params = new URLSearchParams({
      f: 'json', where, outFields: fields, orderByFields: 'OBJECTID', resultOffset: String(out.length),
      resultRecordCount: '2000', outSR: '4326', geometryPrecision: '6', maxAllowableOffset: '0.000003',
    });
    let body: any;
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(`${SERVICES}/${layer}/FeatureServer/0/query?${params}`);
        body = await response.json();
        if (body.error) throw new Error(JSON.stringify(body.error));
        break;
      } catch (error) {
        if (attempt === 4) throw error;
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
    out.push(...body.features);
    process.stdout.write(`\r${layer}: ${out.length}`);
    if (!body.features.length || !body.exceededTransferLimit) break;
  }
  console.log();
  return out;
}

/** A point inside the outline, to test which other outline it falls on. */
const inner = (rings: number[][][]) => turf.pointOnFeature(turf.polygon([rings[0]])).geometry.coordinates;
const contains = (rings: number[][][], point: number[]) => turf.booleanPointInPolygon(point, turf.polygon([rings[0]]));

/** Buckets outlines into cells of about 500 m, so each one is compared only with its neighbours. */
function index<T>(items: T[], ringsOf: (item: T) => number[][][]) {
  const cells = new Map<string, T[]>();
  const cell = ([x, y]: number[]) => [Math.floor(x * 200), Math.floor(y * 200)];
  for (const item of items) {
    const [w, s, e, n] = turf.bbox(turf.polygon([ringsOf(item)[0]]));
    const [i0, j0] = cell([w, s]);
    const [i1, j1] = cell([e, n]);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const key = `${i},${j}`;
        cells.set(key, [...(cells.get(key) ?? []), item]);
      }
    }
  }
  return (point: number[]) => cells.get(cell(point).join()) ?? [];
}

export async function loadFairfaxCountyFootprints(): Promise<Feature[]> {
  const buildings = await getAll('Buildings', '1=1', 'BLDG_HEIGHT,TYPE');
  const planned = (await getAll('Buildings_Planned_and_Buildings_Use_GFA', 'FLOORS>1 OR PLANNED_HEIGHT>15', 'FLOORS,PLANNED_HEIGHT'))
    .filter((p) => p.geometry);
  const saved: { lon: number; lat: number; feet: number; ring?: number[][] }[] = JSON.parse(readFileSync('data/fairfax-county-heights.json', 'utf8'));

  const bare = buildings.filter((b) => !(Number(b.attributes.BLDG_HEIGHT) > 0) && b.geometry);
  const bareNear = index(bare, (b) => b.geometry!.rings);
  const onPlan = new Set<Feature>();
  const extra: Feature[] = [];
  const addPlanned = (p: Feature) => {
    const feet = Number(p.attributes.PLANNED_HEIGHT) || Number(p.attributes.FLOORS) * FT_PER_FLOOR;
    extra.push({ attributes: { feet }, geometry: p.geometry });
  };
  const plannedNear = index(planned, (p) => p.geometry!.rings);
  const used = new Set<Feature>();
  for (const p of planned) {
    const point = inner(p.geometry!.rings);
    for (const b of bareNear(point)) {
      if (contains(b.geometry!.rings, point)) {
        onPlan.add(b);
        used.add(p);
      }
    }
  }
  for (const b of bare) {
    const point = inner(b.geometry!.rings);
    for (const p of plannedNear(point)) {
      if (contains(p.geometry!.rings, point)) {
        onPlan.add(b);
        used.add(p);
      }
    }
  }
  for (const { lon, lat, ring } of saved) {
    if (!ring) continue;
    for (const p of plannedNear([lon, lat])) if (contains(p.geometry!.rings, [lon, lat])) used.add(p);
  }
  used.forEach(addPlanned);

  const savedAt = new Map<Feature, number>();
  for (const { lon, lat, feet } of saved) {
    for (const b of bareNear([lon, lat])) if (contains(b.geometry!.rings, [lon, lat])) savedAt.set(b, feet);
  }

  const out = buildings.map((b) => {
    const measured = Number(b.attributes.BLDG_HEIGHT);
    let feet = measured;
    if (!(measured > 0)) {
      const typical = TYPICAL_FT[String(b.attributes.TYPE)] ?? 25;
      // Under a planned outline, the footprint is only the base; the planned shapes carry the height.
      feet = onPlan.has(b) ? Math.min(typical, 25) : (savedAt.get(b) ?? typical);
    }
    return { attributes: { feet }, geometry: b.geometry };
  });
  const all = [...out, ...extra].filter((f) => f.geometry);
  const drawnNear = index(all, (f) => f.geometry!.rings);
  const added: Feature[] = [];
  for (const { lon, lat, feet, ring } of saved) {
    if (!ring) continue;
    const covered = drawnNear([lon, lat]).some((f) => Number(f.attributes.feet) >= 0.8 * feet && contains(f.geometry!.rings, [lon, lat]));
    // The county's outer rings run clockwise; the download keeps only those.
    const clockwise = turf.booleanClockwise(turf.lineString(ring));
    if (!covered) added.push({ attributes: { feet }, geometry: { rings: [clockwise ? ring : [...ring].reverse()] } });
  }
  console.log(`tall OpenStreetMap outlines added: ${added.length}`);
  console.log(`no county height: ${bare.length}, on a planned outline: ${onPlan.size}, height from OpenStreetMap: ${[...savedAt.keys()].filter((b) => !onPlan.has(b)).length}`);
  return [...out, ...extra, ...added];
}
