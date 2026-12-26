// Existing buildings for the lower county (Bethesda to Silver Spring, north to Twinbrook and Wheaton). The county's footprints have no heights, so each one gets a height
// from OpenStreetMap (data/montgomery-heights.json) where one falls inside it, or else a typical height for its use.
// Tall OpenStreetMap buildings that the county layer lacks (newer than its mapping) are added with their own outlines.
import { readFileSync } from 'node:fs';
import * as turf from '@turf/turf';

const LAYER = 'https://mcmaps.org/server11/rest/services/Overlays/Building_Landuse/MapServer/0/query';
const BOX = '-77.16,38.93,-76.96,39.07';
const TYPICAL_FT: Record<string, number> = {
  'Single Family Detached': 24, 'Single Family Attached': 30, 'Multi-Family': 45, Retail: 22, Office: 40,
  Industrial: 22, Institutional: 30, 'Parking and Transportation': 30, Shed: 10,
};

type Feature = { attributes: Record<string, number | string | null>; geometry?: { rings: number[][][] } };

async function get(params: Record<string, string>) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`${LAYER}?${new URLSearchParams({ f: 'json', ...params })}`);
      const body: any = await response.json();
      if (body.error) throw new Error(JSON.stringify(body.error));
      return body;
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

export async function loadMontgomeryFootprints(): Promise<Feature[]> {
  const buildings: Feature[] = [];
  for (;;) {
    const body = await get({
      where: '1=1', geometry: BOX, geometryType: 'esriGeometryEnvelope', inSR: '4326', outSR: '4326', outFields: 'LU_CATEGORY',
      orderByFields: 'OBJECTID', resultOffset: String(buildings.length), resultRecordCount: '2000', geometryPrecision: '6',
      maxAllowableOffset: '0.000003',
    });
    buildings.push(...body.features);
    process.stdout.write(`\rmontgomery: ${buildings.length}`);
    if (!body.features.length || !body.exceededTransferLimit) break;
  }
  console.log();

  const saved: { lon: number; lat: number; feet: number; ring?: number[][] }[] = JSON.parse(
    readFileSync('data/montgomery-heights.json', 'utf8'),
  );
  const found = new Set<number>();
  const out = buildings.filter((b) => b.geometry).map((b) => {
    const polygon = turf.polygon([b.geometry!.rings[0]]);
    const [w, s, e, n] = turf.bbox(polygon);
    let feet = 0;
    saved.forEach((h, i) => {
      if (h.lon < w || h.lon > e || h.lat < s || h.lat > n || !turf.booleanPointInPolygon([h.lon, h.lat], polygon)) return;
      found.add(i);
      feet = Math.max(feet, h.feet);
    });
    return { attributes: { feet: feet || (TYPICAL_FT[String(b.attributes.LU_CATEGORY)] ?? 20) }, geometry: b.geometry };
  });

  // The county's outer rings run clockwise; the download keeps only those.
  const added = saved
    .filter((h, i) => h.ring && !found.has(i))
    .map((h) => ({
      attributes: { feet: h.feet },
      geometry: { rings: [turf.booleanClockwise(turf.lineString(h.ring!)) ? h.ring! : [...h.ring!].reverse()] },
    }));
  console.log(`heights from OpenStreetMap: ${found.size}, tall outlines added: ${added.length}`);
  return [...out, ...added];
}
