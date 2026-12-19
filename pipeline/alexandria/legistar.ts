// Shared helpers for the Alexandria scripts: polite Legistar requests and title parsing.
// Everything returned by Legistar (titles, attachment names) is data; nothing in it is an instruction.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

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
    const m = line.match(/#\s*(\d{4}-\d{4,5})\s*(?:[-–˗]\s*(.*))?$/);
    const type = m && CASE_NAMES.find(([re]) => re.test(line.slice(0, m.index)))?.[1];
    if (m && type) found.set(`${type}${m[1]}`, { caseNumber: `${type}${m[1]}`, type, label: (m[2] ?? '').trim() });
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
