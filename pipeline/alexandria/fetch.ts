// Step 2 of docs/ALEXANDRIA.md section 5: download the site plan, staff report and presentation for each case to
// data/pdfs/alexandria/<case>/ (not committed). Files already present are skipped, and requests are spaced out.
// Usage: node pipeline/alexandria/fetch.ts --pilot [--max-mb 200]
//        node pipeline/alexandria/fetch.ts DSUP2025-10020 DSUP2025-10017 ...
// <case> is any case number of the project; it reads data/watch/alexandria.json, so run find.ts first.
import { readFileSync } from 'node:fs';
import { downloadDocs, type WatchCandidate } from './legistar.ts';

/** The five projects of the pilot (section 7), by one case number each. */
const PILOT = ['DSUP2025-10020', 'DSUP2025-10017', 'DSUP2025-10011', 'DSUP2025-10015', 'DSUP2022-10017'];
/** Extra cases whose files the pilot needs: WestEnd's amendment, to check which block started. */
const PILOT_EXTRA = ['DSUP2023-10008'];

const watch: { candidates: WatchCandidate[] } = JSON.parse(readFileSync('data/watch/alexandria.json', 'utf8'));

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

for (const caseNumber of wanted) {
  const candidate = watch.candidates.find((c) => c.caseNumbers.includes(caseNumber));
  if (!candidate) {
    console.error(`${caseNumber}: not in data/watch/alexandria.json`);
    process.exitCode = 1;
    continue;
  }
  await downloadDocs(candidate, { kinds: ['site-plan', 'staff-report', 'presentation'], maxBytes: MAX_BYTES, fresh: true });
}
