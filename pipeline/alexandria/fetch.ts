// Step 2 of docs/ALEXANDRIA.md section 5: download the site plan, staff report and presentation for each case to
// data/pdfs/alexandria/<case>/ (not committed). Files already present are skipped, and requests are spaced out.
// Usage: node pipeline/alexandria/fetch.ts --pilot [--max-mb 200]
//        node pipeline/alexandria/fetch.ts DSUP2025-10020 DSUP2025-10017 ...
// <case> is any case number of the project; it reads data/watch/alexandria.json, so run find.ts first.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { attachmentsOf, docKind, FILE_HOST, sleep } from './legistar.ts';

/** The five projects of the pilot (section 7), by one case number each. */
const PILOT = ['DSUP2025-10020', 'DSUP2025-10017', 'DSUP2025-10011', 'DSUP2025-10015', 'DSUP2022-10017'];
/** Extra cases whose files the pilot needs: WestEnd's amendment, to check which block started. */
const PILOT_EXTRA = ['DSUP2023-10008'];

interface Candidate {
  caseNumbers: string[];
  matters: { id: number; body: string | null }[];
}
const watch: { candidates: Candidate[] } = JSON.parse(readFileSync('data/watch/alexandria.json', 'utf8'));

const argv = process.argv.slice(2);
const maxArg = argv.indexOf('--max-mb');
/** Some site plans are over a gigabyte; anything larger than this is listed but not downloaded. */
const MAX_BYTES = (maxArg >= 0 ? Number(argv[maxArg + 1]) : 200) * 1024 * 1024;
const args = argv.filter((a, i) => a !== '--max-mb' && argv[i - 1] !== '--max-mb');
const wanted = args.includes('--pilot') ? [...PILOT, ...PILOT_EXTRA] : args;
if (!wanted.length) {
  console.error('Name cases to fetch, or pass --pilot.');
  process.exit(1);
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const bodyShort = (body: string | null) => (/city council/i.test(body ?? '') ? 'cc' : /planning commission/i.test(body ?? '') ? 'pc' : 'other');

for (const caseNumber of wanted) {
  const candidate = watch.candidates.find((c) => c.caseNumbers.includes(caseNumber));
  if (!candidate) {
    console.error(`${caseNumber}: not in data/watch/alexandria.json`);
    process.exitCode = 1;
    continue;
  }
  const dir = join('data/pdfs/alexandria', candidate.caseNumbers[0]);
  mkdirSync(dir, { recursive: true });
  const manifestPath = join(dir, 'sources.json');
  const manifest: Record<string, unknown>[] = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];

  for (const matter of candidate.matters) {
    for (const attachment of await attachmentsOf(matter.id, { fresh: true })) {
      const kind = docKind(attachment.MatterAttachmentName);
      if (!kind) continue;
      // A docket item can cover several cases; skip files that name only cases outside this project (e.g. open space).
      const named = [...attachment.MatterAttachmentName.matchAll(/(?:DSUP|DSP|CDSP)\s?(\d{4}-\d{4,5})/gi)].map((m) => m[1]);
      if (named.length && !named.some((n) => candidate.caseNumbers.some((c) => c.endsWith(n)))) continue;
      const url = new URL(attachment.MatterAttachmentHyperlink);
      if (url.protocol !== 'https:' || url.hostname !== FILE_HOST) {
        console.warn(`  skipped (unexpected host): ${url.hostname}`);
        continue;
      }
      const file = `${matter.id}-${bodyShort(matter.body)}-${kind}-${slug(attachment.MatterAttachmentName)}.pdf`;
      const path = join(dir, file);
      if (existsSync(path)) continue;
      await sleep(1500);
      const response = await fetch(url);
      const length = Number(response.headers.get('content-length') ?? 0);
      if (length > MAX_BYTES) {
        await response.body?.cancel();
        console.warn(`  too large, skipped: ${file} (${Math.round(length / 1048576)} MB; raise --max-mb to fetch)`);
        continue;
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!response.ok || bytes.subarray(0, 5).toString() !== '%PDF-') {
        console.warn(`  failed: ${attachment.MatterAttachmentName} (HTTP ${response.status}, not a PDF)`);
        continue;
      }
      writeFileSync(path, bytes);
      manifest.push({
        file,
        kind,
        matterId: matter.id,
        body: matter.body,
        name: attachment.MatterAttachmentName,
        url: url.href,
        bytes: bytes.length,
        retrieved: new Date().toISOString().slice(0, 10),
      });
      console.log(`${candidate.caseNumbers[0]}: ${file} (${(bytes.length / 1048576).toFixed(1)} MB)`);
    }
  }
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}
