// Step 1 of docs/ALEXANDRIA.md section 5: list the dockets since 2019, group matters by case number, drop anything
// outside the rules in section 1, and write data/watch/alexandria.json with a reason for every case kept or dropped.
// Usage: node pipeline/alexandria/find.ts [--since 2019-01-01] [--refresh]
// Matters and attachment lists are cached in data/cache/ (not committed); --refresh downloads everything again.
// It decides from the docket titles only. A kept case still needs its documents read before it becomes a project.
import { mkdirSync, writeFileSync } from 'node:fs';
import { allMatters, attachmentsOf, casesIn, docKind, type CaseRef, type DocKind, type Matter } from './legistar.ts';

const sinceArg = process.argv.indexOf('--since');
const SINCE = sinceArg > 0 ? process.argv[sinceArg + 1] : '2019-01-01';
const REFRESH = process.argv.includes('--refresh');

type Decision = 'keep' | 'watch' | 'related' | 'drop';

interface Candidate {
  /** Cases that share a docket item are one project (e.g. Blocks B and C). */
  caseNumbers: string[];
  headline: string;
  decision: Decision;
  reason: string;
  units?: number;
  stories?: number;
  matters: {
    id: number;
    file: string | null;
    body: string | null;
    introduced: string | null;
    status: string | null;
    planningCommissionAction?: string;
    documents?: Partial<Record<DocKind, number>>;
  }[];
}

const BUILD = /\bconstruct|redevelop|conver(?:t|sion)|new (?:building|hotel)|adaptive reuse|replace the existing/i;
const BUILDING = /multi-?family|multi-?unit|apartment|residential|mixed-use|office|hotel|tower|senior|assisted living|dwelling|\bunits?\b|building/i;
const NON_BUILDING = /infrastructure|open space|streetscape|playground|\bpark\b|trail|\bsigns?\b|metro station|pavilion|fire station|\bschool\b|library|recreation|swimming pool/i;
const SMALL_HOUSING = /townhouse|townhome|single[- ]family|semi-detached|duplex|row house/i;
const EXTENSION = /(?:request for )?an? extension|extension (?:and|of)|major amendment|amend (?:the|a) .*approv|amending/i;

function sizeOf(text: string) {
  const unit = text.match(/(\d[\d,]*)[- ](?:dwelling |residential |multifamily |multi-family )?(?:units|apartments)\b/i);
  const unitCount = unit && Number(unit[1].replace(/,/g, ''));
  const story = [...text.matchAll(/(\d+)[- ]stor(?:y|ies)/gi)].map((m) => Number(m[1]));
  return { units: unitCount || undefined, stories: story.length ? Math.max(...story) : undefined };
}

/** The line that says where and what: an address line if there is one, else the first line that is not boilerplate. */
function headline(title: string) {
  const lines = title.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const content = lines.filter(
    (l) =>
      !/#\s*\d{4}-\d{4,5}/.test(l) &&
      !/^(public hearing|request|applicants?:|planning commission action)/i.test(l) &&
      !/translat|interpret|deferral|are heard by|deferred/i.test(l),
  );
  return content.find((l) => /^\(?\d/.test(l)) ?? content.find((l) => / - |Block/.test(l)) ?? content[0] ?? lines[0] ?? '';
}

function classify(group: CaseRef[], titles: string[]): Pick<Candidate, 'decision' | 'reason' | 'units' | 'stories'> {
  const text = titles.join('\n');
  // The request text only, without the case lines (which name things like "Transportation Management Plan").
  const request = titles.flatMap((t) => t.split(/\r?\n/)).filter((l) => /^(public hearing|request)/i.test(l.trim())).join(' ');
  const size = sizeOf(request || text);
  if (group.every((c) => c.type === 'CDSP')) return { decision: 'watch', reason: 'Concept plan (CDSP) only: watch list', ...size };
  if (EXTENSION.test(request) && !/\bconstruct|\bconver(?:t|sion)/i.test(request))
    return { decision: 'related', reason: 'Extension or amendment: attach to the original case and record in statusHistory', ...size };
  if (!BUILD.test(request) || !BUILDING.test(request))
    return { decision: 'drop', reason: 'No new or converted building in the request', ...size };
  if (NON_BUILDING.test(request) && !/multi-?family|multi-?unit|residential|dwelling|office|hotel/i.test(request))
    return { decision: 'drop', reason: 'Infrastructure, open space, school, park or similar facility', ...size };
  if (SMALL_HOUSING.test(request) && !/multi-?family|multi-?unit|stor(?:y|ies)|mixed-use/i.test(request) && !(size.units && size.units >= 20))
    return { decision: 'drop', reason: 'Townhouse or small housing only', ...size };
  if (/\baddition\b/i.test(request) && !size.units && !size.stories)
    return { decision: 'drop', reason: 'Small addition to an existing building', ...size };
  if (size.units !== undefined || size.stories !== undefined) {
    if ((size.units ?? 0) >= 20 || (size.stories ?? 0) >= 4) return { decision: 'keep', reason: 'Meets the size cutoff in the title', ...size };
    return { decision: 'drop', reason: 'Under 20 units and under 4 stories in the title', ...size };
  }
  return { decision: 'keep', reason: 'Building project; size is not in the title, so check the documents against the cutoff', ...size };
}

const matters = await allMatters(SINCE, REFRESH);

// Case -> matters, and matter -> its building cases (open-space cases on the same docket item do not join a group).
const byCase = new Map<string, { ref: CaseRef; matters: Matter[] }>();
for (const matter of matters) {
  for (const ref of casesIn(matter.MatterTitle)) {
    const entry = byCase.get(ref.caseNumber) ?? { ref, matters: [] };
    entry.matters.push(matter);
    if (ref.label && !entry.ref.label) entry.ref = ref;
    byCase.set(ref.caseNumber, entry);
  }
}

const parent = new Map<string, string>([...byCase.keys()].map((k) => [k, k]));
const root = (k: string): string => (parent.get(k) === k ? k : root(parent.get(k)!));
const caseDropped = (c: { ref: CaseRef }) => NON_BUILDING.test(c.ref.label);
for (const matter of matters) {
  const refs = casesIn(matter.MatterTitle).filter((r) => !caseDropped(byCase.get(r.caseNumber)!));
  for (const ref of refs.slice(1)) parent.set(root(ref.caseNumber), root(refs[0].caseNumber));
}

const groups = new Map<string, string[]>();
for (const key of byCase.keys()) groups.set(root(key), [...(groups.get(root(key)) ?? []), key]);

const candidates: Candidate[] = [];
for (const keys of groups.values()) {
  const entries = keys.map((k) => byCase.get(k)!);
  const refs = entries.map((e) => e.ref);
  const seen = new Map<number, Matter>();
  for (const e of entries) for (const m of e.matters) seen.set(m.MatterId, m);
  const groupMatters = [...seen.values()].sort((a, b) => (a.MatterIntroDate ?? '').localeCompare(b.MatterIntroDate ?? ''));
  const titles = [...new Set(groupMatters.map((m) => m.MatterTitle ?? ''))];
  let verdict: ReturnType<typeof classify>;
  if (entries.every(caseDropped)) verdict = { decision: 'drop', reason: 'Open space, infrastructure or similar case' };
  else verdict = classify(refs, titles);
  candidates.push({
    caseNumbers: keys.sort(),
    headline: headline(titles[0]),
    ...verdict,
    matters: groupMatters.map((m) => ({
      id: m.MatterId,
      file: m.MatterFile,
      body: m.MatterBodyName,
      introduced: m.MatterIntroDate?.slice(0, 10) ?? null,
      status: m.MatterStatusName,
      planningCommissionAction: (m.MatterTitle ?? '').match(/Planning Commission Action:\s*([^\n]*)/)?.[1]?.trim(),
    })),
  });
}

// Kept cases only: which documents each matter has. The rule in section 1 needs a site plan, staff report or presentation.
for (const c of candidates.filter((x) => x.decision === 'keep')) {
  for (const m of c.matters) {
    const docs: Partial<Record<DocKind, number>> = {};
    for (const a of await attachmentsOf(m.id)) {
      const kind = docKind(a.MatterAttachmentName);
      if (kind) docs[kind] = (docs[kind] ?? 0) + 1;
    }
    m.documents = docs;
  }
  if (!c.matters.some((m) => Object.keys(m.documents ?? {}).length)) {
    c.decision = 'watch';
    c.reason = 'No site plan, staff report or presentation attached yet: watch list';
  }
}

candidates.sort((a, b) => a.caseNumbers[0].localeCompare(b.caseNumbers[0]));
const counts = Object.fromEntries(
  (['keep', 'watch', 'related', 'drop'] as const).map((d) => [d, candidates.filter((c) => c.decision === d).length]),
);
mkdirSync('data/watch', { recursive: true });
writeFileSync('data/watch/alexandria.json', JSON.stringify({ since: SINCE, counts, candidates }, null, 2) + '\n');
console.log('Wrote data/watch/alexandria.json', counts);
