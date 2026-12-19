// Fetches the building footprints for each area only when they have not been downloaded yet.
import { existsSync, renameSync } from 'node:fs';
import type { Jurisdiction } from '../src/shared/schema.ts';
import { downloadBuildings, SOURCES } from './buildings.ts';

// The single-area file from before Alexandria was Arlington's.
if (existsSync('public/buildings.json') && !existsSync('public/buildings-arlington.json')) {
  renameSync('public/buildings.json', 'public/buildings-arlington.json');
}

const missing = (Object.keys(SOURCES) as Jurisdiction[]).filter((a) => !existsSync(`public/buildings-${a}.json`));
if (missing.length) await downloadBuildings(missing);
