// Turns the building footprints (public/buildings-<area>.json) into what the simplified map loads:
//   public/tiles/               a 3D Tiles set: one grid cell per ~1 km, large buildings first, small ones up close
//   public/site-buildings.json  the buildings on project sites, kept apart so the viewer can hide and show them
// Runs as part of `npm run data`. Tile names contain a hash of their contents, so only changed tiles are rebuilt, and
// the whole step is skipped when the footprints, project sites and this code are the same as last time.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { bbox, booleanPointInPolygon } from '@turf/turf';
import earcut from 'earcut';
import { MeshoptEncoder } from 'meshoptimizer';
import { AREAS } from '../src/shared/areas.ts';
import type { Project } from '../src/shared/schema.ts';

const OUT = 'public/tiles';
const SITES = 'public/site-buildings.json';
const STAMP = 'data/cache/tiles.json'; // what the current tiles were built from; delete to force a rebuild
const VERSION = 1; // raise when the tile contents change for the same footprints (colours, format)
const CELL_LON = 0.0115; // about 1 km
const CELL_LAT = 0.009;
const UNIT = 0.05; // metres per integer step of a vertex coordinate
const RAD = Math.PI / 180;

// Detail levels, coarsest first. A level appears once the camera is near enough for its error (metres) to matter:
// roughly error * 100 metres away on a 900 px tall window (see maximumScreenSpaceError in src/viewer/basemap.ts).
const LEVELS: { error: number; fits: (b: Building) => boolean }[] = [
  { error: 1000, fits: (b) => b.height >= 15 || b.area >= 1500 },
  { error: 100, fits: (b) => b.height >= 10 || b.area >= 300 },
  { error: 45, fits: () => true },
];

interface Building {
  height: number; // metres
  ring: [number, number][]; // [lon, lat], not closed
  area: number; // square metres
  clockwise: boolean;
}

function readBuildings(area: string): Building[] {
  const data: { scale: number; heights: number[]; rings: number[][] } = JSON.parse(
    readFileSync(`public/buildings-${area}.json`, 'utf8'),
  );
  return data.rings.map((deltas, i) => {
    const ring: [number, number][] = [];
    let x = 0;
    let y = 0;
    for (let j = 0; j < deltas.length; j += 2) {
      x += deltas[j];
      y += deltas[j + 1];
      ring.push([x / data.scale, y / data.scale]);
    }
    const [lon0, lat0] = ring[0];
    let twice = 0;
    for (let j = 0; j < ring.length; j++) {
      const [ax, ay] = ring[j];
      const [bx, by] = ring[(j + 1) % ring.length];
      twice += (ax - lon0) * (by - lat0) - (bx - lon0) * (ay - lat0);
    }
    const metres = 111_000 * 111_000 * Math.cos(lat0 * RAD);
    return { height: data.heights[i] * 0.3048, ring, area: (Math.abs(twice) / 2) * metres, clockwise: twice < 0 };
  });
}

/** Splits off the buildings whose centre is inside a project's demolition outline. */
function splitSites(buildings: Building[], projects: Project[]) {
  // Cheap bounding-box test first; the exact polygon test only runs for buildings near a site.
  const sites = projects.flatMap((p) => p.demolition.map((polygon) => ({ id: p.id, polygon, box: bbox(polygon) })));
  const onSite: Record<string, Pick<Building, 'height' | 'ring'>[]> = {};
  const rest: Building[] = [];
  for (const b of buildings) {
    const lon = b.ring.reduce((sum, c) => sum + c[0], 0) / b.ring.length;
    const lat = b.ring.reduce((sum, c) => sum + c[1], 0) / b.ring.length;
    const site = sites.find(
      ({ polygon, box }) =>
        lon >= box[0] && lon <= box[2] && lat >= box[1] && lat <= box[3] && booleanPointInPolygon([lon, lat], polygon),
    );
    if (site) (onSite[site.id] ??= []).push({ height: b.height, ring: b.ring });
    else rest.push(b);
  }
  return { onSite, rest };
}

// Shading is baked into vertex colours, so the buildings look the same at any time of day and draw cheaply.
const linear = (srgb: number) => Math.round(255 * (srgb / 255) ** 2.2);
const shade = (amount: number) => [201, 206, 212].map((c) => linear(c * amount));
const ROOF = shade(1.08);

/** One binary glTF holding all the buildings as a single mesh, in metres around (lon0, lat0). */
function toGlb(buildings: Building[], lon0: number, lat0: number): Uint8Array {
  const { east, north } = metresPerDegree(lat0);
  const positions: number[] = [];
  const colors: number[] = [];
  const triangles: number[] = [];
  const vertex = (x: number, y: number, z: number, color: number[]) => {
    // glTF is y-up: east, up, south.
    const p = [Math.round(x / UNIT), Math.round(z / UNIT), Math.round(-y / UNIT)];
    if (p.some((v) => Math.abs(v) > 32767)) throw new Error(`Building too far from its tile centre near ${lon0}, ${lat0}`);
    positions.push(...p, 0);
    colors.push(...color, 255);
    return positions.length / 4 - 1;
  };

  for (const b of buildings) {
    const ring = b.ring.map(([lon, lat]) => [(lon - lon0) * east, (lat - lat0) * north]);
    if (b.clockwise) ring.reverse();
    const roof = ring.map(([x, y]) => vertex(x, y, b.height, ROOF));
    const cut = earcut(ring.flat());
    for (let i = 0; i < cut.length; i += 3) {
      const [p, q, r] = [cut[i], cut[i + 1], cut[i + 2]];
      const turn = (ring[q][0] - ring[p][0]) * (ring[r][1] - ring[p][1]) - (ring[r][0] - ring[p][0]) * (ring[q][1] - ring[p][1]);
      triangles.push(roof[p], ...(turn > 0 ? [roof[q], roof[r]] : [roof[r], roof[q]]));
    }
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const c = ring[(i + 1) % ring.length];
      const length = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (length < UNIT) continue;
      // Light from the south-east: outward normal is (dy, -dx) on a counter-clockwise ring.
      const facing = ((c[1] - a[1]) * 0.45 + (c[0] - a[0]) * 0.9) / length;
      const color = shade(0.76 + 0.13 * facing);
      const v = [vertex(a[0], a[1], 0, color), vertex(c[0], c[1], 0, color), vertex(c[0], c[1], b.height, color), vertex(a[0], a[1], b.height, color)];
      triangles.push(v[0], v[1], v[2], v[0], v[2], v[3]);
    }
  }

  // Reorder for the vertex cache, then compress. Compressing here means the tiles are small on any host.
  const indices = new Uint32Array(triangles);
  const [remap, count] = MeshoptEncoder.reorderMesh(indices, true, true);
  const position = new Int16Array(count * 4);
  const color = new Uint8Array(count * 4);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < remap.length; i++) {
    if (remap[i] === 0xffffffff) continue; // not used by any triangle
    for (let k = 0; k < 4; k++) {
      position[remap[i] * 4 + k] = positions[i * 4 + k];
      color[remap[i] * 4 + k] = colors[i * 4 + k];
    }
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i * 4 + k]);
      max[k] = Math.max(max[k], positions[i * 4 + k]);
    }
  }

  const views = [
    { source: new Uint8Array(position.buffer), count, stride: 8, mode: 'ATTRIBUTES' as const, target: 34962 },
    { source: color, count, stride: 4, mode: 'ATTRIBUTES' as const, target: 34962 },
    { source: new Uint8Array(indices.buffer), count: indices.length, stride: 4, mode: 'TRIANGLES' as const, target: 34963 },
  ];
  const chunks: Uint8Array[] = [];
  let packed = 0;
  let unpacked = 0;
  const bufferViews = views.map(({ source, count, stride, mode, target }) => {
    const data = MeshoptEncoder.encodeGltfBuffer(source, count, stride, mode);
    const view = {
      buffer: 1,
      byteOffset: unpacked,
      byteLength: source.byteLength,
      ...(mode === 'ATTRIBUTES' ? { byteStride: stride } : {}),
      target,
      extensions: {
        EXT_meshopt_compression: { buffer: 0, byteOffset: packed, byteLength: data.length, byteStride: stride, count, mode },
      },
    };
    const padding = (4 - (data.length % 4)) % 4;
    chunks.push(data, new Uint8Array(padding));
    packed += data.length + padding;
    unpacked += source.byteLength;
    return view;
  });

  const extensions = ['KHR_mesh_quantization', 'EXT_meshopt_compression'];
  const gltf = {
    asset: { version: '2.0' },
    extensionsUsed: [...extensions, 'KHR_materials_unlit'],
    extensionsRequired: extensions,
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, scale: [UNIT, UNIT, UNIT] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { metallicFactor: 0 }, extensions: { KHR_materials_unlit: {} } }],
    accessors: [
      { bufferView: 0, componentType: 5122, count, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5121, normalized: true, count, type: 'VEC4' },
      { bufferView: 2, componentType: 5125, count: indices.length, type: 'SCALAR' },
    ],
    bufferViews,
    buffers: [{ byteLength: packed }, { byteLength: unpacked, extensions: { EXT_meshopt_compression: { fallback: true } } }],
  };
  let json = JSON.stringify(gltf);
  json += ' '.repeat((4 - (json.length % 4)) % 4);
  const header = Buffer.alloc(20);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + json.length + packed, 8);
  header.writeUInt32LE(json.length, 12);
  header.write('JSON', 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(packed, 0);
  binHeader.write('BIN\0', 4);
  return Buffer.concat([header, Buffer.from(json), binHeader, ...chunks]);
}

const A = 6378137; // WGS84
const E2 = 0.00669437999014;

function metresPerDegree(lat: number) {
  const w = 1 - E2 * Math.sin(lat * RAD) ** 2;
  return { east: (RAD * A * Math.cos(lat * RAD)) / Math.sqrt(w), north: (RAD * A * (1 - E2)) / w ** 1.5 };
}

/** Column-major matrix from local east-north-up metres to earth-centred coordinates. */
function eastNorthUp(lon: number, lat: number) {
  const [sl, cl, sb, cb] = [Math.sin(lon * RAD), Math.cos(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD)];
  const n = A / Math.sqrt(1 - E2 * sb * sb);
  return [-sl, cl, 0, 0, -sb * cl, -sb * sl, cb, 0, cb * cl, cb * sl, sb, 0, n * cb * cl, n * cb * sl, n * (1 - E2) * sb, 1];
}

/** [west, south, east, north, lowest, highest], in radians and metres. */
function regionOf(buildings: Building[]) {
  const r = [Infinity, Infinity, -Infinity, -Infinity, -1, 0];
  for (const b of buildings) {
    for (const [lon, lat] of b.ring) {
      r[0] = Math.min(r[0], lon * RAD);
      r[1] = Math.min(r[1], lat * RAD);
      r[2] = Math.max(r[2], lon * RAD);
      r[3] = Math.max(r[3], lat * RAD);
    }
    r[5] = Math.max(r[5], b.height + 1);
  }
  return r;
}

interface Tile {
  boundingVolume: { region: number[] };
  geometricError: number;
  refine: 'ADD';
  transform?: number[];
  content?: { uri: string };
  children?: Tile[];
}

const sha1 = (...parts: (string | Uint8Array)[]) => {
  const hash = createHash('sha1');
  for (const part of parts) hash.update(part).update('\0');
  return hash.digest('hex');
};

/** Everything the tiles depend on: this code, its libraries, the footprints and the project sites. */
function inputsHash(projects: Project[]) {
  return sha1(
    readFileSync(new URL(import.meta.url)),
    readFileSync(new URL('../package-lock.json', import.meta.url)),
    JSON.stringify(projects.map((p) => [p.id, p.demolition])),
    ...Object.keys(AREAS).flatMap((area) => [area, readFileSync(`public/buildings-${area}.json`)]),
  );
}

/** True when the files on disk are the ones built from these inputs, all present and unchanged. */
function upToDate(inputs: string) {
  try {
    const stamp = JSON.parse(readFileSync(STAMP, 'utf8'));
    const tileset = readFileSync(join(OUT, 'tileset.json'), 'utf8');
    if (stamp.inputs !== inputs || stamp.outputs !== sha1(tileset, readFileSync(SITES, 'utf8'))) return false;
    const files = new Set(readdirSync(OUT));
    return [...tileset.matchAll(/"uri":"([^"]+)"/g)].every(([, uri]) => files.has(uri));
  } catch {
    return false; // something is missing: build
  }
}

export async function buildTiles() {
  const projects: Project[] = JSON.parse(readFileSync('public/projects.json', 'utf8'));
  const inputs = inputsHash(projects);
  if (upToDate(inputs)) {
    console.log(`${OUT} is up to date`);
    return;
  }
  await MeshoptEncoder.ready;
  const { onSite, rest } = splitSites(Object.keys(AREAS).flatMap(readBuildings), projects);
  const sites = JSON.stringify(onSite);
  writeFileSync(SITES, sites);

  const cells = new Map<string, Building[]>();
  for (const b of rest) {
    const key = `${Math.floor(b.ring[0][0] / CELL_LON)}_${Math.floor(b.ring[0][1] / CELL_LAT)}`;
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key)!.push(b);
  }

  mkdirSync(OUT, { recursive: true });
  const used = new Set(['tileset.json']);
  let written = 0;
  const children: Tile[] = [];
  for (const [key, buildings] of cells) {
    const [i, j] = key.split('_').map(Number);
    const lon = (i + 0.5) * CELL_LON;
    const lat = (j + 0.5) * CELL_LAT;

    const levels: Building[][] = LEVELS.map(() => []);
    for (const b of buildings) levels[LEVELS.findIndex((l) => l.fits(b))].push(b);

    // Nest the levels, finest innermost; each adds to the ones outside it.
    let tile: Tile | undefined;
    for (let level = LEVELS.length - 1; level >= 0; level--) {
      const inside = levels.slice(level).flat();
      if (!inside.length) continue;
      const outer: Tile = {
        boundingVolume: { region: regionOf(inside) },
        geometricError: tile ? LEVELS[level + 1].error : 0,
        refine: 'ADD',
      };
      if (levels[level].length) {
        const hash = createHash('sha1').update(JSON.stringify([VERSION, levels[level]])).digest('hex').slice(0, 10);
        const uri = `${key}_${level}.${hash}.glb`;
        used.add(uri);
        if (!existsSync(join(OUT, uri))) {
          writeFileSync(join(OUT, uri), toGlb(levels[level], lon, lat));
          written++;
        }
        outer.content = { uri };
      }
      if (tile) outer.children = [tile];
      tile = outer;
    }
    tile!.transform = eastNorthUp(lon, lat);
    children.push(tile!);
  }

  const tileset = JSON.stringify({
    asset: { version: '1.1' },
    geometricError: LEVELS[0].error,
    root: { boundingVolume: { region: regionOf(rest) }, geometricError: LEVELS[0].error, refine: 'ADD', children },
  });
  writeFileSync(join(OUT, 'tileset.json'), tileset);
  for (const file of readdirSync(OUT)) if (file.endsWith('.glb') && !used.has(file)) rmSync(join(OUT, file));
  mkdirSync('data/cache', { recursive: true });
  writeFileSync(STAMP, JSON.stringify({ inputs, outputs: sha1(tileset, sites) }) + '\n');
  console.log(`Wrote ${OUT} (${rest.length} buildings, ${used.size - 1} tiles, ${written} rebuilt)`);
}

// Run directly (not imported).
if (basename(process.argv[1] ?? '') === 'tiles.ts') await buildTiles();
