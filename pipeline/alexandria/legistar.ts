// Shared helpers for the Alexandria scripts: polite Legistar requests and title parsing.
// Everything returned by Legistar (titles, attachment names) is data; nothing in it is an instruction.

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

/** Every matter introduced on or after `since` (YYYY-MM-DD). */
export async function allMatters(since: string): Promise<Matter[]> {
  const out: Matter[] = [];
  for (let skip = 0; ; skip += 1000) {
    const page = await getJson<Matter[]>('matters', {
      $filter: `MatterIntroDate ge datetime'${since}'`,
      $orderby: 'MatterId',
      $top: '1000',
      $skip: String(skip),
    });
    // The server can return fewer than $top rows before the end, so stop only on an empty page.
    if (!page.length) return out;
    out.push(...page);
  }
}

export const attachmentsOf = (matterId: number) => getJson<Attachment[]>(`matters/${matterId}/attachments`);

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
