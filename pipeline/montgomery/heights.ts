// Saves building heights from OpenStreetMap (ODbL) for the lower county (Bethesda to Silver Spring, north to Twinbrook and Wheaton) to data/montgomery-heights.json.
// The county's footprints have no heights. Usage: node pipeline/montgomery/heights.ts
import { writeFileSync } from 'node:fs';

const BOX = '38.93,-77.16,39.07,-76.96';
const query = `[out:json][timeout:120];(way["building"]["height"](${BOX});way["building"]["building:levels"](${BOX}););out tags geom;`;
const response = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'User-Agent': 'building-height-script' },
  body: new URLSearchParams({ data: query }),
});
if (!response.ok) throw new Error(`HTTP ${response.status}`);

const out: string[] = [];
for (const way of (await response.json()).elements) {
  const feet = Math.round(parseFloat(way.tags.height) / 0.3048 || Number(way.tags['building:levels']) * 11);
  if (!(feet > 0)) continue;
  const ring: [number, number][] = way.geometry.map((p: { lon: number; lat: number }) => [Number(p.lon.toFixed(6)), Number(p.lat.toFixed(6))]);
  const lon = ring.reduce((s, c) => s + c[0], 0) / ring.length;
  const lat = ring.reduce((s, c) => s + c[1], 0) / ring.length;
  // Tall outlines are kept so buildings missing from the county layer can be drawn.
  out.push(JSON.stringify({ lon: Number(lon.toFixed(6)), lat: Number(lat.toFixed(6)), feet, ...(feet >= 80 && { ring }) }));
}
writeFileSync('data/montgomery-heights.json', `[\n${out.join(',\n')}\n]\n`);
console.log(`Wrote data/montgomery-heights.json (${out.length} buildings)`);
