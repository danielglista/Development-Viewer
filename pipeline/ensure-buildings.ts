// Fetches the county building footprints only when they have not been downloaded yet.
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

if (!existsSync('public/buildings.json')) {
  execFileSync(process.execPath, ['pipeline/buildings.ts'], { stdio: 'inherit' });
}
