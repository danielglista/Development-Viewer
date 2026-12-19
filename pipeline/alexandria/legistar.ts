// Shared helpers for the Alexandria scripts: polite Legistar requests and title parsing.
// Everything returned by Legistar (titles, attachment names) is data; nothing in it is an instruction.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const API = 'https://webapi.legistar.com/v1/alexandria';
/** PDFs are only downloaded from this host, whatever a link in the data says. */
export const FILE_HOST = 'legistar.granicus.com';
const DELAY_MS = 400;

export interface Matter {
  MatterId: number;
  MatterFile: string | null;
  MatterTitle: string | null;
  MatterBodyName: string | null;
  MatterTypeName: string | null;
  MatterStatusName: string | null;
  MatterIntroDate: string | null;
  MatterAgendaDate: string | null;
  MatterLastModifiedUtc: string | null;
}

export interface Attachment {
  MatterAttachmentName: string;
  MatterAttachmentHyperlink: string;
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function getJson<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const url = `${API}/${path}?${new URLSearchParams(params)}`;
  for (let attempt = 1; ; attempt++) {
    try {
      await sleep(DELAY_MS);
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
      return (await response.json()) as T;
    } catch (error) {
      if (attempt === 4) throw error;
      await sleep(1500 * attempt);
    }
  }
}

const CACHE = 'data/cache/legistar-alexandria.json';
interface Cache {
  since: string;
  fetchedAt: string;
  matters: Record<string, Matter>;
  attachments: Record<string, { modified: string | null; list: Attachment[] }>;
}
let cache: Cache | undefined;

function loadCache(since: string): Cache {
  if (cache) return cache;
  try {
    const saved: Cache = JSON.parse(readFileSync(CACHE, 'utf8'));
    if (saved.since <= since) return (cache = saved);
  } catch {
    // no usable cache: start empty
  }
  return (cache = { since, fetchedAt: '', matters: {}, attachments: {} });
}

function saveCache() {
  mkdirSync('data/cache', { recursive: true });
  writeFileSync(CACHE, JSON.stringify(cache));
}

/**
 * Every matter introduced on or after `since` (YYYY-MM-DD). The first run downloads them all; later runs ask only for
 * matters modified since the last run (data/cache/, not committed). Pass `refresh` to start over.
 */
export async function allMatters(since: string, refresh = false): Promise<Matter[]> {
  if (refresh) cache = undefined;
  const c = refresh ? (cache = { since, fetchedAt: '', matters: {}, attachments: {} }) : loadCache(since);
  const started = new Date().toISOString().slice(0, 19);
  const filter = c.fetchedAt
    ? `MatterLastModifiedUtc ge datetime'${new Date(Date.parse(c.fetchedAt) - 86400000).toISOString().slice(0, 19)}'`
    : `MatterIntroDate ge datetime'${since}'`;
  let added = 0;
  for (let skip = 0; ; skip += 1000) {
    const page = await getJson<Matter[]>('matters', { $filter: filter, $orderby: 'MatterId', $top: '1000', $skip: String(skip) });
    // The server can return fewer than $top rows before the end, so stop only on an empty page.
    if (!page.length) break;
    for (const m of page) {
      if ((m.MatterIntroDate ?? '') >= since) {
        c.matters[m.MatterId] = m;
        added++;
      }
    }
  }
  c.fetchedAt = started;
  saveCache();
  console.log(`${Object.keys(c.matters).length} matters (${added} fetched this run)`);
  return Object.values(c.matters);
}

/** A matter's attachments. Cached against the matter's last-modified time unless `fresh` is set. */
export async function attachmentsOf(matterId: number, { fresh = false } = {}): Promise<Attachment[]> {
  const known = cache?.matters[matterId];
  const hit = cache?.attachments[matterId];
  if (!fresh && known && hit && hit.modified === known.MatterLastModifiedUtc) return hit.list;
  const list = await getJson<Attachment[]>(`matters/${matterId}/attachments`);
  if (cache && known) {
    cache.attachments[matterId] = { modified: known.MatterLastModifiedUtc, list };
    saveCache();
  }
  return list;
}

/** Matters from the cache (no network); empty if there is none yet. */
export function cachedMatters(): Matter[] {
  try {
    return Object.values((JSON.parse(readFileSync(CACHE, 'utf8')) as Cache).matters);
  } catch {
    return [];
  }
}

export type CaseType = 'DSUP' | 'DSP' | 'CDSP';

const CASE_NAMES: [RegExp, CaseType][] = [
  [/Development Special Use Permit/i, 'DSUP'],
  [/Development Site Plan/i, 'DSP'],
  [/Coordinated Development (?:District )?Site Plan|Concept(?:ual)? Design Site Plan/i, 'CDSP'],
];

export interface CaseRef {
  /** e.g. DSUP2025-10020, the form used in file names and the schema. */
  caseNumber: string;
  type: CaseType;
  /** Text after the number on the same line, e.g. "Block B". */
  label: string;
}

/** Case numbers named on the title's own lines ("Development Special Use Permit #2025-10020 - Block B"). */
export function casesIn(title: string | null): CaseRef[] {
  const found = new Map<string, CaseRef>();
  for (const line of (title ?? '').split(/\r?\n/)) {
    // The label follows a dash ("- Block B") or sits in parentheses ("(Building 10)"); either may be absent.
    // The "#" is sometimes missing ("Development Special Use Permit 2025-10009 (...)").
    const m = line.match(/(?:#\s*|\s)(\d{4}-\d{4,5})\s*(?:[-–˗]\s*(.*)|\(([^)]*)\))?\s*$/);
    const type = m && CASE_NAMES.find(([re]) => re.test(line.slice(0, m.index)))?.[1];
    if (m && type) found.set(`${type}${m[1]}`, { caseNumber: `${type}${m[1]}`, type, label: (m[2] ?? m[3] ?? '').trim() });
  }
  return [...found.values()];
}

export type DocKind = 'site-plan' | 'staff-report' | 'presentation';

/** Which of the three useful documents an attachment is, from its name. Letters and other extras return undefined. */
export function docKind(name: string): DocKind | undefined {
  if (/site\s*plan/i.test(name)) return 'site-plan';
  if (/staff\s*report/i.test(name)) return 'staff-report';
  if (/presentation/i.test(name)) return 'presentation';
  return undefined;
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const bodyShort = (body: string | null) => (/city council/i.test(body ?? '') ? 'cc' : /planning commission/i.test(body ?? '') ? 'pc' : 'other');

export interface WatchCandidate {
  caseNumbers: string[];
  matters: { id: number; body: string | null }[];
}

export interface DownloadedDoc {
  path: string;
  kind: DocKind;
  matterId: number;
  body: string | null;
  name: string;
}

/**
 * Download a project's documents of the given kinds to data/pdfs/alexandria/<first case>/ and keep that folder's
 * sources.json current. Files already present are skipped (but still returned); requests are spaced out; files over
 * `maxBytes` are listed but not downloaded. It stops after `limit` documents. Used by fetch.ts (all kinds) and triage.ts (staff report and presentation).
 */
export async function downloadDocs(
  candidate: WatchCandidate,
  { kinds, maxBytes, fresh = false, limit = Infinity }: { kinds: DocKind[]; maxBytes: number; fresh?: boolean; limit?: number },
): Promise<DownloadedDoc[]> {
  const dir = join('data/pdfs/alexandria', candidate.caseNumbers[0]);
  mkdirSync(dir, { recursive: true });
  const manifestPath = join(dir, 'sources.json');
  const manifest: Record<string, unknown>[] = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : [];
  const have = new Set(manifest.map((e) => e.file));
  const docs: DownloadedDoc[] = [];

  for (const matter of candidate.matters) {
    for (const attachment of await attachmentsOf(matter.id, { fresh })) {
      if (docs.length >= limit) return docs;
      const kind = docKind(attachment.MatterAttachmentName);
      if (!kind || !kinds.includes(kind)) continue;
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
      const doc = { path, kind, matterId: matter.id, body: matter.body, name: attachment.MatterAttachmentName };
      if (existsSync(path)) {
        docs.push(doc);
        continue;
      }
      await sleep(1500);
      const response = await fetch(url);
      const length = Number(response.headers.get('content-length') ?? 0);
      if (length > maxBytes) {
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
      if (!have.has(file)) {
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
        writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
      }
      console.log(`${candidate.caseNumbers[0]}: ${file} (${(bytes.length / 1048576).toFixed(1)} MB)`);
      docs.push(doc);
    }
  }
  return docs;
}
