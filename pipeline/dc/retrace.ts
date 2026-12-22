// Replaces the masses of existing DC drafts with outlines traced from their zoning drawings.
// Usage: node pipeline/dc/retrace.ts [id ...]   (no ids: every project in data/dc-massing-spec.json)
//
// Unlike draft.ts, this edits data/projects/<id>.json in place: only the masses, the notes and the extraction record change
// (plus the demolition outline, height and story count where a spec gives them).
// Each spec has an "origin" [lon, lat] and "views": named drawings, each with "control" pairs [[x, y], [east, north]] that
// tie a drawing pixel (y down) to a point in metres from the origin. A view's "page" records where the drawing is:
// "<case>/<exhibit>:<page>" under data/pdfs/dc, with "crop" [x0, y0, x1, y1] as fractions of the page, rendered so the
// longer side of the crop is 1500 px. Each mass has a "view", a "ring" in drawing pixels and optional "holes".
import { readFileSync, writeFileSync } from 'node:fs';

type XY = [number, number];

/** Least-squares similarity (scale, turn, shift) from drawing pixels to metres. */
function fit(control: [XY, XY][]) {
  const n = control.length;
  const src = control.map(([[x, y]]) => [x, -y]);
  const dst = control.map(([, m]) => m);
  const mean = (p: number[][], i: number) => p.reduce((s, q) => s + q[i], 0) / n;
  const [sx, sy, dx, dy] = [mean(src, 0), mean(src, 1), mean(dst, 0), mean(dst, 1)];
  let a = 0;
  let b = 0;
  let d = 0;
  for (let i = 0; i < n; i++) {
    const [u, v] = [src[i][0] - sx, src[i][1] - sy];
    const [e, f] = [dst[i][0] - dx, dst[i][1] - dy];
    a += u * e + v * f;
    b += u * f - v * e;
    d += u * u + v * v;
  }
  a /= d;
  b /= d;
  const apply = ([x, y]: XY): XY => [dx + a * (x - sx) - b * (-y - sy), dy + b * (x - sx) + a * (-y - sy)];
  const worst = Math.max(...control.map(([p, m]) => Math.hypot(apply(p)[0] - m[0], apply(p)[1] - m[1])));
  return { apply, worst };
}

const only = process.argv.slice(2);
for (const spec of JSON.parse(readFileSync('data/dc-massing-spec.json', 'utf8'))) {
  if (only.length && !only.includes(spec.id)) continue;
  const file = `data/projects/${spec.id}.json`;
  const project = JSON.parse(readFileSync(file, 'utf8'));
  if (project.ownerSet?.includes('masses')) {
    console.log(`${spec.id}: masses are owner-set, skipped`);
    continue;
  }
  const [lon0, lat0]: XY = spec.origin;
  const k = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const fits = Object.fromEntries(Object.entries<any>(spec.views).map(([name, v]) => [name, fit(v.control)]));
  const closer = (view: string) => {
    const f = fits[view];
    return (points: XY[]) => {
      const out = points.map((p) => {
        const [e, n] = f.apply(p);
        return [Number((lon0 + e / k).toFixed(6)), Number((lat0 + n / 111320).toFixed(6))];
      });
      return [...out, out[0]];
    };
  };
  project.masses = spec.masses.map(({ view, ring, holes, ...mass }: any) => ({
    ...mass,
    footprint: { type: 'Polygon', coordinates: [ring, ...(holes ?? [])].map(closer(view)) },
  }));
  // Given only where the old site outline was wrong; otherwise the record's own is kept.
  if (spec.demolition) {
    project.demolition = spec.demolition.map(({ view, ring }: any) => ({ type: 'Polygon', coordinates: [closer(view)(ring)] }));
  }
  if (spec.stories) project.stories = spec.stories;
  if (spec.heightFt) {
    project.heightFt = spec.heightFt;
    project.extraction.lowConfidenceFields = project.extraction.lowConfidenceFields.filter((f: string) => f !== 'heightFt');
  }
  project.notes = spec.notes;
  project.extraction.model = 'Claude Sonnet 5.5 (claude-sonnet-5-5) record; massing retraced by Claude Sonnet 5.6 (claude-sonnet-5-6)';
  writeFileSync(file, JSON.stringify(project, null, 2) + '\n');
  console.log(`${spec.id}: ${project.masses.length} masses; fit within ${Object.values<any>(fits).map((f) => f.worst.toFixed(1)).join(', ')} m`);
}
