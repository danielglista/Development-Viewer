// DC's building outlines and heights live in two layers that are not linked:
//   layer 1 "Building Footprints": clean 2D outlines, no height.
//   layer 2 "Buildings - 3D": lidar roof meshes (returned as a binary multipatch) with MAX_Z, the roof height above
//     ground in metres. The mesh is too detailed to use as an outline, but its header gives a bounding box.
// So each outline takes the height of the 3D building whose box contains its centre (the smallest such box wins).
import { inflateSync } from 'node:zlib';

const BASE = 'https://maps2.dcgis.dc.gov/dcgis/rest/services/DCGIS_DATA/Facility_and_Structure_WebMercator/MapServer';
const PAGE = 1000;
const KEPT = new Set(['Building', 'Parking Garage']);
const FT_PER_M = 1 / 0.3048;

type Attributes = Record<string, number | string | null>;
export type OutlineFeature = {
  attributes: Attributes;
  geometry?: { rings: number[][][] };
};

async function query(layer: number, params: Record<string, string>) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`${BASE}/${layer}/query?${new URLSearchParams({ f: 'json', ...params })}`);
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

async function pages<T>(layer: number, params: Record<string, string>): Promise<T[][]> {
  const { count } = await query(layer, {
    where: '1=1',
    returnCountOnly: 'true',
  });
  const total = Math.ceil(count / PAGE);
  console.log(`dc layer ${layer}: ${count} features, ${total} pages`);
  const results: T[][] = new Array(total);
  let next = 0;
  async function worker() {
    while (next < total) {
      const page = next++;
      const body = await query(layer, {
        where: '1=1',
        orderByFields: 'OBJECTID',
        resultOffset: String(page * PAGE),
        resultRecordCount: String(PAGE),
        outSR: '4326',
        ...params,
      });
      results[page] = body.features;
      process.stdout.write(`\r${page + 1}/${total}`);
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log();
  return results;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  feet: number;
}

/** Bounding box (degrees) from the header of a binary multipatch: shape type, then xmin, ymin, xmax, ymax. */
function boxOf(binaryPatches: string): [number, number, number, number] {
  const raw = Buffer.from(binaryPatches, 'base64');
  const shape = inflateSync(raw.subarray(12));
  return [shape.readDoubleLE(4), shape.readDoubleLE(12), shape.readDoubleLE(20), shape.readDoubleLE(28)];
}

const CELL = 0.002; // about 200 m
const cellKey = (x: number, y: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;

export async function loadDcFootprints(): Promise<OutlineFeature[]> {
  const meshes = (
    await pages<{
      attributes: Attributes;
      geometry?: { binaryPatches: string };
    }>(2, {
      outFields: 'MAX_Z',
      returnGeometry: 'true',
    })
  ).flat();
  const boxes: Box[] = [];
  const grid = new Map<string, Box[]>();
  for (const m of meshes) {
    const maxZ = Number(m.attributes.MAX_Z);
    if (!m.geometry?.binaryPatches || !(maxZ > 0)) continue;
    const [x0, y0, x1, y1] = boxOf(m.geometry.binaryPatches);
    const box = { x0, y0, x1, y1, feet: maxZ * FT_PER_M };
    boxes.push(box);
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
      for (let cy = Math.floor(y0 / CELL); cy <= Math.floor(y1 / CELL); cy++) {
        const key = `${cx},${cy}`;
        (grid.get(key) ?? grid.set(key, []).get(key)!).push(box);
      }
  }

  const outlines = (
    await pages<OutlineFeature>(1, {
      outFields: 'DESCRIPTION',
      geometryPrecision: '6',
      maxAllowableOffset: '0.000003',
      returnGeometry: 'true',
    })
  ).flat();

  let unmatched = 0;
  const out: OutlineFeature[] = [];
  for (const o of outlines) {
    if (!KEPT.has(String(o.attributes.DESCRIPTION)) || !o.geometry) continue;
    // Centre of the first ring's bounding box.
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const [x, y] of o.geometry.rings[0]) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    let best: Box | undefined;
    let bestArea = Infinity;
    for (const b of grid.get(cellKey(cx, cy)) ?? []) {
      if (cx < b.x0 || cx > b.x1 || cy < b.y0 || cy > b.y1) continue;
      const area = (b.x1 - b.x0) * (b.y1 - b.y0);
      if (area < bestArea) {
        best = b;
        bestArea = area;
      }
    }
    if (!best) {
      unmatched++;
      continue; // no lidar height (for example the redacted Secret Service areas): left out
    }
    out.push({ attributes: { feet: best.feet }, geometry: o.geometry });
  }
  console.log(`dc: ${out.length} outlines with a height; ${unmatched} left out for lack of one`);
  return out;
}
