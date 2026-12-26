// Downloads every building footprint (with estimated height) for each area from its GIS and writes one compact
// file per area, public/buildings-<area>.json, which pipeline/tiles.ts turns into
// the tiles the fallback base map loads.
// `npm run data:buildings` fetches all areas (or name some: `node pipeline/buildings.ts alexandria`);
// `npm run data` fetches only the files that are missing (pipeline/ensure-buildings.ts).
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Jurisdiction } from '../src/shared/schema.ts';
import { loadDcFootprints } from './dc/footprints.ts';
import { loadFairfaxCountyFootprints } from './fairfax-county/footprints.ts';
import { loadMontgomeryFootprints } from './montgomery/footprints.ts';
import { loadPrinceGeorgesFootprints } from './prince-georges/footprints.ts';

const SCALE = 1e6; // coordinates are stored as integer micro-degrees, delta-encoded
const FT_PER_STORY = 3.2 / 0.3048; // Alexandria: 3.2 m per story

const FAIRFAX_CITY_STORIES: Record<string, number> = {
  'SINGLE FAMILY': 2, DUPLEX: 2, TOWNHOUSE: 3, APARTMENT: 3, 'RESIDENTIAL CONDOMINIUM': 3, 'RETIREMENT HOME': 4,
  HOTEL: 4, 'OFFICE BUILDING': 3, COMMERCIAL: 1, 'SELF STORAGE': 2, CHURCH: 2, SCHOOL: 2, 'CITY HALL': 3,
  'COUNTY GOVERNMENT': 3, 'POST OFFICE': 2, 'URGENT CARE': 1, 'DAY CARE': 1, 'FRATERNAL ORGANIZATION': 1,
};

interface Source {
  url: string;
  page: number;
  /** Fields to request. */
  fields: string;
  /** Height in feet, or 0 to skip the building. */
  feet(attributes: Record<string, number | string | null>): number;
  /** Replaces the download above when the outlines and heights come from different places. */
  load?: () => Promise<Feature[]>;
}

export const SOURCES: Record<Jurisdiction, Source> = {
  arlington: {
    url: 'https://arlgis.arlingtonva.us/arcgis/rest/services/Open_Data/od_Building_Height_Polygons/MapServer/0/query',
    page: 2000,
    fields: 'Est_Building_Height_ft',
    feet: (a) => Number(a.Est_Building_Height_ft ?? 0),
  },
  alexandria: {
    url: 'https://maps.alexandriava.gov/arcgis/rest/services/alxBuildingsWm/MapServer/0/query',
    page: 1000,
    fields: 'STORIES,BTYPE',
    // The city layer has stories but no height, and stories are blank or zero for 12-20% of buildings: use one story.
    // Sheds and garages are dropped; they only add clutter.
    feet(a) {
      if (a.BTYPE === 'Garage or shed' || a.BTYPE === 'Bus shelter') return 0;
      const stories = Number(a.STORIES);
      return (stories > 0 ? stories : 1) * FT_PER_STORY;
    },
  },
  'fairfax-city': {
    url: 'https://services2.arcgis.com/DANcyjLcCCpGk8Ri/arcgis/rest/services/Buildings/FeatureServer/0/query',
    page: 2000,
    fields: 'TYPE,LEVELS',
    // The city layer has no height, and LEVELS is blank for most buildings: assume stories from the building type.
    // Types not listed (sheds, garages, gazebos and the like) are dropped.
    feet(a) {
      const usual = FAIRFAX_CITY_STORIES[String(a.TYPE)];
      if (!usual) return 0;
      const stories = Number(a.LEVELS);
      return (stories > 0 ? stories : usual) * FT_PER_STORY;
    },
  },
  'fairfax-county': {
    // Many county footprints have no height; pipeline/fairfax-county/footprints.ts fills them in.
    url: '',
    page: 0,
    fields: '',
    feet: (a) => Number(a.feet ?? 0),
    load: loadFairfaxCountyFootprints,
  },
  montgomery: {
    // The county footprints have no heights; pipeline/montgomery/footprints.ts fills them in.
    url: '',
    page: 0,
    fields: '',
    feet: (a) => Number(a.feet ?? 0),
    load: loadMontgomeryFootprints,
  },
  'prince-georges': {
    url: '',
    page: 0,
    fields: '',
    feet: (a) => Number(a.HEIGHT ?? 0),
    load: loadPrinceGeorgesFootprints,
  },
  'falls-church': {
    url: 'https://services1.arcgis.com/2hmXRAz4ofcdQP6p/arcgis/rest/services/Buildings_public/FeatureServer/0/query',
    page: 1000,
    fields: 'BLDGHEIGHT,NUMSTORIES',
    // The city layer has a height in feet for about 70% of buildings: use stories, then one story, for the rest.
    feet(a) {
      const height = Number(a.BLDGHEIGHT);
      if (height > 0) return height;
      const stories = Number(a.NUMSTORIES);
      return (stories > 0 ? stories : 1) * FT_PER_STORY;
    },
  },
  dc: {
    // Outlines and lidar heights are separate layers; pipeline/dc/footprints.ts joins them. Height is the highest roof
    // point (MAX_Z), so spires and antennas make a few buildings taller than their roofs.
    url: '',
    page: 0,
    fields: '',
    feet: (a) => Number(a.feet ?? 0),
    load: loadDcFootprints,
  },
};

async function get(source: Source, params: Record<string, string>) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`${source.url}?${new URLSearchParams({ f: 'json', ...params })}`);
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

type Feature = {
  attributes: Record<string, number | string | null>;
  geometry?: { rings: number[][][] };
};

async function download(area: Jurisdiction) {
  const source = SOURCES[area];
  let features: Feature[];
  if (source.load) {
    features = await source.load();
  } else {
    const { count } = await get(source, {
      where: '1=1',
      returnCountOnly: 'true',
    });
    const pages = Math.ceil(count / source.page);
    console.log(`${area}: ${count} footprints, ${pages} pages`);

    const results: Feature[][] = new Array(pages);
    let next = 0;
    async function worker() {
      while (next < pages) {
        const page = next++;
        const body = await get(source, {
          where: '1=1',
          outFields: source.fields,
          orderByFields: 'OBJECTID',
          resultOffset: String(page * source.page),
          resultRecordCount: String(source.page),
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
    features = results.flat();
  }

  // heights[i] is the height in feet of rings[i]; rings[i] = [x0, y0, dx1, dy1, ...] in micro-degrees.
  const heights: number[] = [];
  const rings: number[][] = [];
  for (const feature of features) {
    const feet = source.feet(feature.attributes);
    if (feet * 0.3048 < 2 || !feature.geometry) continue;
    // Each ring in the ArcGIS output is either an outer ring (clockwise) or a hole; keep only outer rings.
    for (const ring of feature.geometry.rings) {
      let ringArea = 0;
      for (let i = 0; i < ring.length - 1; i++) ringArea += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
      if (ringArea > 0) continue; // counter-clockwise: a hole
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
  writeFileSync(`public/buildings-${area}.json`, JSON.stringify({ scale: SCALE, heights, rings }));
  console.log(`Wrote public/buildings-${area}.json (${heights.length} buildings)`);
}

export async function downloadBuildings(areas: Jurisdiction[]) {
  for (const area of areas) await download(area);
}

// Run directly (not imported).
if (basename(process.argv[1] ?? '') === 'buildings.ts') {
  const requested = process.argv.slice(2);
  for (const id of requested) if (!(id in SOURCES)) throw new Error(`Unknown area "${id}"`);
  await downloadBuildings((requested.length ? requested : Object.keys(SOURCES)) as Jurisdiction[]);
  const { buildTiles } = await import('./tiles.ts');
  await buildTiles();
}
