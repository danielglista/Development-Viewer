// Step 3 of docs/DC.md section 5: download the plans and reports of a zoning case to data/pdfs/dc/<case>/ (not committed).
// Usage: node pipeline/dc/fetch.ts --list 25-18          list every exhibit of the case
//        node pipeline/dc/fetch.ts 25-18 20427 [--all] [--max-mb 100]
// By default it keeps exhibits whose description looks like plans, drawings, an Office of Planning report, a
// presentation or an order. Files already present are skipped, and requests are spaced out.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const ORIGIN = 'https://app.dcoz.dc.gov';
const WANTED = /architect|plan set|plans|floor plan|drawing|design|office of planning|OP report|supplemental|presentation|order\b/i;
const SKIPPED = /notice|affidavit|certificate|waiver|transcript|letter|party status|resume|proposed order|draft|witness|hearing fee|returned|attestation/i;

const argv = process.argv.slice(2);
const list = argv.includes('--list');
const all = argv.includes('--all');
const maxArg = argv.indexOf('--max-mb');
const MAX_BYTES = (maxArg >= 0 ? Number(argv[maxArg + 1]) : 100) * 1024 * 1024;
const cases = argv.filter((a, i) => /^(\d{2}-\d+[A-Z]?|\d{5})$/.test(a) && argv[i - 1] !== '--max-mb');

const pause = () => new Promise((r) => setTimeout(r, 400));
const clean = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

interface Exhibit {
  number: string;
  description: string;
  pages: string;
  date: string;
  id: string;
}

async function exhibits(caseId: string): Promise<Exhibit[]> {
  const response = await fetch(`${ORIGIN}/CaseReport/PCaseReportPage.aspx?case_id=${caseId}`);
  if (!response.ok) throw new Error(`case ${caseId}: HTTP ${response.status}`);
  const html = await response.text();
  const found: Exhibit[] = [];
  for (const row of html.split('<tr align="center">').slice(1)) {
    const id = row.match(/ViewExhibit\.aspx\?exhibitId=(\d+)/)?.[1];
    if (!id) continue;
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => clean(m[1]));
    // cells: hidden row number, exhibit #, description, pages, date, action
    found.push({ number: cells[1], description: cells[2], pages: cells[3], date: cells[4], id });
  }
  return found;
}

/** The wrapper page holds the real file address in its `data="…pdf"` attribute. */
async function pdfAddress(id: string): Promise<string | undefined> {
  const response = await fetch(`${ORIGIN}/CaseReport/ViewExhibit.aspx?exhibitId=${id}`);
  const html = await response.text();
  return html.match(/data="([^"]+\.pdf)"/i)?.[1];
}

if (!cases.length) {
  console.error('Name cases, for example: node pipeline/dc/fetch.ts 25-18');
  process.exit(1);
}

for (const caseId of cases) {
  const rows = await exhibits(caseId);
  const chosen = rows.filter((e) => all || (WANTED.test(e.description) && !SKIPPED.test(e.description)));
  console.log(`${caseId}: ${rows.length} exhibits, ${list ? 'listing all' : `${chosen.length} chosen`}`);
  if (list) {
    for (const e of rows) console.log(`  ${e.number.padStart(3)}  ${(e.date ?? '').padEnd(10)}  ${(e.pages ?? '').padStart(4)}p  ${e.description}`);
    continue;
  }
  const dir = `data/pdfs/dc/${caseId}`;
  mkdirSync(dir, { recursive: true });
  for (const e of chosen) {
    const slug = e.description.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    const file = `${dir}/${e.number.padStart(3, '0')}-${slug}.pdf`;
    if (existsSync(file)) continue;
    await pause();
    const url = await pdfAddress(e.id);
    if (!url) {
      console.log(`  ${e.number}: no file address found (${e.description})`);
      continue;
    }
    const response = await fetch(url);
    const size = Number(response.headers.get('content-length') ?? 0);
    if (!response.ok || size > MAX_BYTES) {
      console.log(`  ${e.number}: skipped (${response.ok ? `${(size / 1048576).toFixed(0)} MB` : `HTTP ${response.status}`}) ${url}`);
      await response.body?.cancel();
      continue;
    }
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
    console.log(`  ${e.number}: ${file} (${(size / 1048576).toFixed(1)} MB)`);
  }
}
