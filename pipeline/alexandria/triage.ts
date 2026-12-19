// Step 1b of docs/ALEXANDRIA.md section 5: for each case find.ts kept, read its documents and record the size
// (units, stories, height) so the section 1 cutoff can be checked without opening every PDF by hand.
// Usage: node pipeline/alexandria/triage.ts [case numbers] [--all] [--max-mb 120] [--refresh]
// With no case numbers it triages the kept cases not yet in data/watch/alexandria-triage.json. It reads the
// presentation first (small), and falls back to one staff report only if the presentation gives no size.
// Needs `pdftotext` (poppler or xpdf) on the PATH. Downloaded PDFs go to data/pdfs/alexandria/ (not committed).
// The numbers are a screen, not a record: they come from sentences about the proposal, and an image-only PDF gives
// none. Every verdict carries the sentences it came from, for the owner to check.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { downloadDocs, type DocKind, type DownloadedDoc, type WatchCandidate } from './legistar.ts';

const OUT = 'data/watch/alexandria-triage.json';
const argv = process.argv.slice(2);
const maxArg = argv.indexOf('--max-mb');
const MAX_BYTES = (maxArg >= 0 ? Number(argv[maxArg + 1]) : 120) * 1024 * 1024;
const REFRESH = argv.includes('--refresh');
const named = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--max-mb');

interface Candidate extends WatchCandidate {
  headline: string;
  decision: string;
  units?: number;
  stories?: number;
}
type Verdict = 'qualifies' | 'under' | 'townhouse' | 'unknown';
interface Result {
  caseNumbers: string[];
  headline: string;
  verdict: Verdict;
  units?: number;
  stories?: number;
  heightFt?: number;
  source?: string;
  /** Reasons to look twice at the verdict, e.g. a title that names a non-housing use. */
  flags: string[];
  evidence: string[];
  triaged: string;
}

const watch: { candidates: Candidate[] } = JSON.parse(readFileSync('data/watch/alexandria.json', 'utf8'));
const previous: Record<string, Result> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).results : {};
const key = (c: { caseNumbers: string[] }) => c.caseNumbers[0];

const kept = watch.candidates.filter((c) => c.decision === 'keep');
const todo = named.length
  ? kept.filter((c) => named.some((n) => c.caseNumbers.includes(n)))
  : kept.filter((c) => REFRESH || !previous[key(c)]);

if (spawnSync('pdftotext', ['-v']).error) {
  console.error('pdftotext not found on the PATH (install poppler or xpdf).');
  process.exit(1);
}

const PROPOSAL = /propos|request|construct|redevelop|new |would|will (?:include|consist|contain|have)|consist|contain|total of|up to|include|provid|develop|build/i;
const EXISTING_ONLY = /existing|currently|surrounding|adjacent|neighbo|abutting|nearby|previously|approved in|under construction/i;
const UNITS = /(\d[\d,]*)[\s-]+(?:(?:new|additional|dwelling|residential|multi-?family|affordable|rental|market-rate|senior|apartment)\s+)*(?:units|apartments|residences|condominiums|dwellings)\b/gi;
const STORIES = /(\d{1,2})[\s-]+stor(?:y|ies)\b|(\d{1,2})[\s-]+floors\b/gi;
const HEIGHT = /\b(\d{2,3}(?:\.\d+)?)\s*(?:'|[-\s]?(?:feet|foot|ft\b))/gi;

function readText(path: string): string {
  const run = spawnSync('pdftotext', ['-l', '15', '-layout', path, '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return run.status === 0 ? run.stdout : '';
}

function screen(text: string) {
  const sentences = text.replace(/[ \t]+/g, ' ').split(/(?<=[.;:!?])\s+|\n\s*\n/).map((s) => s.replace(/\s+/g, ' ').trim());
  const units: number[] = [];
  const stories: number[] = [];
  const heights: number[] = [];
  const evidence: string[] = [];
  let townhouse = false;
  let multifamily = false;
  for (const s of sentences) {
    if (!s || s.length > 600) continue;
    if (EXISTING_ONLY.test(s) && !/propos|request|would|will/i.test(s)) continue;
    if (!PROPOSAL.test(s)) continue;
    const u = [...s.matchAll(UNITS)].map((m) => Number(m[1].replace(/,/g, ''))).filter((n) => n > 0 && n < 5000);
    const st = [...s.matchAll(STORIES)].map((m) => Number(m[1] ?? m[2])).filter((n) => n > 0 && n < 120);
    const h = /height/i.test(s) ? [...s.matchAll(HEIGHT)].map((m) => Number(m[1])).filter((n) => n >= 20 && n < 800) : [];
    if (!u.length && !st.length && !h.length) continue;
    if (/town ?(?:house|home)/i.test(s)) townhouse = true;
    if (/multi-?family|multi-?unit|apartment|condominium|mixed-use|residential building/i.test(s)) multifamily = true;
    units.push(...u);
    stories.push(...st);
    heights.push(...h);
    if (evidence.length < 4) evidence.push(s.length > 220 ? `${s.slice(0, 217)}...` : s);
  }
  return {
    units: units.length ? Math.max(...units) : undefined,
    stories: stories.length ? Math.max(...stories) : undefined,
    heightFt: heights.length ? Math.max(...heights) : undefined,
    townhouse,
    multifamily,
    evidence,
  };
}

function verdictOf(s: ReturnType<typeof screen>): Verdict {
  if (s.units === undefined && s.stories === undefined) return 'unknown';
  if ((s.stories ?? 0) >= 4) return 'qualifies';
  if ((s.units ?? 0) >= 20) return s.townhouse && !s.multifamily ? 'townhouse' : 'qualifies';
  return 'under';
}

/** Reasons a verdict may be wrong, from the title and the numbers. They never change the verdict; they tell the reviewer where to look. */
function flagsOf(r: Result): string[] {
  const flags: string[] = [];
  const odd = r.headline.match(/pump station|garage|swimming pool|warehouse|retail building|school|bus barn|amendment|extension|dewatering|parking/i);
  if (odd) flags.push(`title names "${odd[0].toLowerCase()}": may not be a qualifying building`);
  if ((r.units ?? 0) > 1000) flags.push('very large unit count: probably the whole district plan, not this case');
  if (r.verdict === 'qualifies' && r.units === undefined) flags.push('qualifies on stories alone: may be a neighbouring or existing building');
  if (r.verdict === 'unknown') flags.push('no size found: scanned PDF, or file too large to fetch (see --max-mb)');
  return flags;
}

const ORDER: DocKind[][] = [['presentation'], ['staff-report']];

for (const c of todo) {
  // Newest docket item first: the City Council item reflects the final proposal.
  const candidate: WatchCandidate = { caseNumbers: c.caseNumbers, matters: [...c.matters].sort((a, b) => b.id - a.id) };
  let best: { screen: ReturnType<typeof screen>; doc: DownloadedDoc } | undefined;
  for (const kinds of ORDER) {
    const docs = await downloadDocs(candidate, { kinds, maxBytes: MAX_BYTES, limit: 2 });
    for (const doc of docs) {
      const found = screen(readText(doc.path));
      if (found.units === undefined && found.stories === undefined) continue;
      if (!best || (found.units ?? 0) + (found.stories ?? 0) * 50 > (best.screen.units ?? 0) + (best.screen.stories ?? 0) * 50) best = { screen: found, doc };
    }
    if (best) break;
  }
  const result: Result = best
    ? {
        caseNumbers: c.caseNumbers,
        headline: c.headline,
        verdict: verdictOf(best.screen),
        units: best.screen.units,
        stories: best.screen.stories,
        heightFt: best.screen.heightFt,
        source: best.doc.path,
        flags: [],
        evidence: best.screen.evidence,
        triaged: new Date().toISOString().slice(0, 10),
      }
    : { caseNumbers: c.caseNumbers, headline: c.headline, verdict: 'unknown', flags: [], evidence: [], triaged: new Date().toISOString().slice(0, 10) };
  result.flags = flagsOf(result);
  previous[key(c)] = result;
  console.log(`${result.verdict.padEnd(9)} ${c.caseNumbers[0].padEnd(15)} units=${result.units ?? '-'} stories=${result.stories ?? '-'} ${c.headline.slice(0, 55)}`);
  // Save as we go: a run over the whole city takes a while and can be stopped and resumed.
  writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), results: previous }, null, 2) + '\n');
}

// Flags follow the current rules, so refresh them on earlier results too.
for (const r of Object.values(previous)) r.flags = flagsOf(r);
writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), results: previous }, null, 2) + '\n');
const all = kept.map((c) => previous[key(c)]).filter(Boolean);
const counts = Object.fromEntries((['qualifies', 'townhouse', 'under', 'unknown'] as const).map((v) => [v, all.filter((r) => r.verdict === v).length]));
const clean = all.filter((r) => r.verdict === 'qualifies' && !r.flags.length).length;
console.log(`\nTriaged ${all.length} of ${kept.length} kept cases:`, counts, `-> ${OUT}`);
console.log(`${clean} qualify with no flags; the rest need a look (see "flags" in the file).`);
