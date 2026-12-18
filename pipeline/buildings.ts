// Downloads every building footprint in Arlington County (with estimated height) from the county GIS
// and writes a compact file, public/buildings.json, for the fallback base map.
// Run once with `npm run data:buildings`; `npm run data` fetches it only if the file is missing.
import { mkdirSync, writeFileSync } from 'node:fs';

const URL =
  'https://arlgis.arlingtonva.us/arcgis/rest/services/Open_Data/od_Building_Height_Polygons/MapServer/0/query';
const PAGE = 2000;
const SCALE = 1e6; // coordinates are stored as integer micro-degrees, delta-encoded

async function get(params: Record<string, string>) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`${URL}?${new URLSearchParams({ f: 'json', ...params })}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.json();
      if (body.error) throw new Error(JSON.stringify(body.error));
      return body;
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

const { count } = await get({ where: '1=1', returnCountOnly: 'true' });
const pages = Math.ceil(count / PAGE);
console.log(`${count} footprints, ${pages} pages`);

const results: unknown[][] = new Array(pages);
let next = 0;
async function worker() {
  while (next < pages) {
    const page = next++;
    const body = await get({
      where: '1=1',
      outFields: 'Est_Building_Height_ft',
      orderByFields: 'OBJECTID',
      resultOffset: String(page * PAGE),
      resultRecordCount: String(PAGE),
      outSR: '4326',
      geometryPrecision: '6',
      maxAllowableOffset: '0.000003',
      returnGeometry: 'true',
    });
    results[page] = body.features;
    process.stdout.write(`\r${page + 1}/${pages}`);
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
console.log();

// heights[i] is the height in feet of rings[i]; rings[i] = [x0, y0, dx1, dy1, ...] in micro-degrees.
const heights: number[] = [];
const rings: number[][] = [];
for (const feature of results.flat() as { attributes: Record<string, number | null>; geometry?: { rings: number[][][] } }[]) {
  const feet = feature.attributes.Est_Building_Height_ft ?? 0;
  if (feet * 0.3048 < 2 || !feature.geometry) continue;
  // Each ring in the ArcGIS output is either an outer ring (clockwise) or a hole; keep only outer rings.
  for (const ring of feature.geometry.rings) {
    let area = 0;
    for (let i = 0; i < ring.length - 1; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    if (area > 0) continue; // counter-clockwise: a hole
    const out: number[] = [];
    let px = 0;
    let py = 0;
    for (const [lon, lat] of ring.slice(0, -1)) {
      const x = Math.round(lon * SCALE);
      const y = Math.round(lat * SCALE);
      out.push(x - px, y - py);
      px = x;
      py = y;
    }
    if (out.length < 6) continue;
    heights.push(Math.round(feet * 10) / 10);
    rings.push(out);
  }
}
mkdirSync('public', { recursive: true });
writeFileSync('public/buildings.json', JSON.stringify({ scale: SCALE, heights, rings }));
console.log(`Wrote public/buildings.json (${heights.length} buildings)`);
