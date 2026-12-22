// Validates data/projects/*.json and merges them into public/projects.json.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Project } from '../src/shared/schema.ts';

const dir = 'data/projects';
const errors: string[] = [];
const projects: Project[] = [];

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const parsed = Project.safeParse(JSON.parse(readFileSync(join(dir, file), 'utf8')));
  if (!parsed.success) {
    errors.push(`${file}: ${parsed.error.message}`);
    continue;
  }
  const p = parsed.data;
  if (`${p.id}.json` !== file) errors.push(`${file}: id "${p.id}" does not match the file name`);
  for (const m of p.masses) {
    if (m.topM <= m.baseM) errors.push(`${file}: mass "${m.name}" has topM <= baseM`);
  }
  for (const field of p.ownerSet ?? []) {
    if (!(field in Project.shape)) errors.push(`${file}: ownerSet names an unknown field "${field}"`);
  }
  // Rooftop structures (penthouses) start at the roof and do not count toward the building height.
  const roofM = p.heightFt * 0.3048 * 0.95;
  const tallestFt = Math.max(...p.masses.filter((m) => m.baseM < roofM).map((m) => m.topM)) / 0.3048;
  if (Math.abs(tallestFt - p.heightFt) / p.heightFt > 0.05) {
    errors.push(`${file}: tallest mass is ${tallestFt.toFixed(0)} ft but heightFt is ${p.heightFt}`);
  }
  projects.push(p);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
mkdirSync('public', { recursive: true });
writeFileSync('public/projects.json', JSON.stringify(projects));
console.log(`Wrote public/projects.json (${projects.length} projects)`);
