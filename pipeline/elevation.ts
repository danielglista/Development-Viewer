// Ground elevation for a site: the median of USGS points just outside it, plus the NOAA GEOID18 height
// (see docs/ADDING_A_PROJECT.md). Used by the draft and site scripts.
//
// Points for many sites go to USGS in one request; its single-point service (epqs) takes 4 to 12 seconds each and gives
// the same values. Answers are kept in data/cache/elevation.json by exact coordinates, so a site that has not moved is
// not looked up again. Delete that file to refetch.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import * as turf from '@turf/turf';

const USGS = 'https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/getSamples';
const NOAA = 'https://geodesy.noaa.gov/api/geoid/ght';
const CACHE = 'data/cache/elevation.json';
const BATCH = 100; // points per USGS request

type XY = [number, number];

function readCache(): Record<string, number> {
  try {
    return JSON.parse(readFileSync(CACHE, 'utf8'));
  } catch {
    return {}; // missing or damaged: look everything up again
  }
}
const cache = readCache();

function save(values: Record<string, number>) {
  Object.assign(cache, values);
  mkdirSync('data/cache', { recursive: true });
  // Merge with what is on disk and swap the file in whole, since another draft may be running.
  const temporary = `${CACHE}.${process.pid}`;
  writeFileSync(temporary, JSON.stringify({ ...readCache(), ...cache }, null, 1) + '\n');
  try {
    renameSync(temporary, CACHE);
  } catch {
    /* Windows refuses while another process has the file open; the next save writes these values too */
  }
}

async function retry<T>(what: string, task: () => Promise<T>): Promise<T> {
  let reason: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await task();
    } catch (error) {
      reason = error;
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw new Error(`${what} failed: ${reason}`);
}

async function getJson(url: string, init?: RequestInit): Promise<any> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

/** Elevations (NAVD88 metres) for up to BATCH points, in order. */
async function samples(points: XY[]): Promise<number[]> {
  const body = new URLSearchParams({
    geometry: JSON.stringify({ points, spatialReference: { wkid: 4326 } }),
    geometryType: 'esriGeometryMultipoint',
    interpolation: 'RSP_NearestNeighbor', // what the single-point service uses
    returnFirstValueOnly: 'true',
    f: 'json',
  });
  const values: number[] = new Array(points.length).fill(NaN);
  for (const s of (await getJson(USGS, { method: 'POST', body })).samples ?? []) values[s.locationId] = parseFloat(s.value);
  const missing = values.findIndex((v) => !(v > -1000)); // no data comes back as text or a huge negative number
  if (missing >= 0) throw new Error(`no elevation at ${points[missing]}`);
  return values;
}

// Points asked for at about the same time are collected into one request.
let queue: { point: XY; resolve: (v: number) => void; reject: (e: unknown) => void }[] = [];
function flush() {
  const all = queue;
  queue = [];
  for (let i = 0; i < all.length; i += BATCH) {
    const part = all.slice(i, i + BATCH);
    const points = part.map((q) => q.point);
    retry('USGS elevation', () => samples(points)).then(
      (values) => {
        save(Object.fromEntries(points.map((p, j) => [`usgs ${p}`, values[j]])));
        part.forEach((q, j) => q.resolve(values[j]));
      },
      (error) => part.forEach((q) => q.reject(error)),
    );
  }
}
async function elevationAt(point: XY): Promise<number> {
  const known = cache[`usgs ${point}`];
  if (known !== undefined) return known;
  return new Promise((resolve, reject) => {
    if (!queue.length) setTimeout(flush, 50);
    queue.push({ point, resolve, reject });
  });
}

// One at a time, and only believed when two answers agree: when requests overlap, NOAA's service mixes them up and
// returns wrong heights (-16.8 for -31.8) with no error.
let last: Promise<unknown> = Promise.resolve();
function geoidAt([lon, lat]: XY): Promise<number> {
  const key = `geoid ${lon},${lat}`;
  const ask = async () => {
    const { geoidHeight } = await getJson(`${NOAA}?lat=${lat}&lon=${lon}`);
    if (typeof geoidHeight !== 'number') throw new Error('no geoid height');
    return geoidHeight;
  };
  const result = last.then(async () => {
    if (cache[key] !== undefined) return cache[key];
    const height = await retry('NOAA geoid', async () => {
      const [first, second] = [await ask(), await ask()];
      if (first !== second) throw new Error(`answers disagree: ${first} and ${second}`);
      return first;
    });
    save({ [key]: height });
    return height;
  });
  last = result.catch(() => {});
  return result;
}

/** `pad` is how far outside the site's bounding box to sample, in degrees. `values` are sorted. */
export async function siteElevation(site: GeoJSON.FeatureCollection, pad: number) {
  const [lon, lat] = turf.centroid(site).geometry.coordinates;
  const box = turf.bbox(site);
  const points: XY[] = [[lon, box[1] - pad], [lon, box[3] + pad], [box[0] - pad, lat], [box[2] + pad, lat]];
  const [geoid, ...values] = await Promise.all([geoidAt([lon, lat]), ...points.map(elevationAt)]);
  values.sort((a, b) => a - b);
  const median = (values[1] + values[2]) / 2;
  return { values, median, geoid, ground: Number((median + geoid).toFixed(1)) };
}
