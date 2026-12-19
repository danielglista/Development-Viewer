// What was decided on a case, from the hearing records (docs/ALEXANDRIA.md section 2: never use MatterStatusName).
// Usage: node pipeline/alexandria/decisions.ts DSUP2025-10020 [more case numbers] [--json out.json]
// For each matter of the case it reads the events on the matter's agenda date (+/- 3 days) and prints the minutes
// note for the item, the Planning Commission action quoted in a Council item's title, and the action docket link.
// It only suggests a status; some items have no decision text, so read the linked docket when it says so.
// Run find.ts first: it supplies the case -> matter lists.
import { readFileSync, writeFileSync } from 'node:fs';
import { cachedMatters, casesIn, getJson, type Matter } from './legistar.ts';

interface EventRow { EventId: number; EventDate: string; EventBodyName: string; EventAgendaFile: string | null; EventMinutesFile: string | null }
interface ItemRow { EventItemMatterId: number | null; EventItemMinutesNote: string | null; EventItemAgendaNote: string | null; EventItemActionName: string | null }

const argv = process.argv.slice(2);
const jsonAt = argv.indexOf('--json');
const jsonOut = jsonAt >= 0 ? argv[jsonAt + 1] : undefined;
const wanted = argv.filter((a, i) => a !== '--json' && argv[i - 1] !== '--json');
if (!wanted.length) {
  console.error('Name one or more case numbers, e.g. DSUP2025-10020.');
  process.exit(1);
}

const day = (iso: string, plus = 0) => new Date(Date.parse(iso.slice(0, 10) + 'T00:00:00Z') + plus * 86400000).toISOString().slice(0, 10);
const clean = (t: string | null) => (t ?? '').replace(/\s+/g, ' ').trim();

type Outcome = 'approved' | 'recommended' | 'denied' | 'deferred' | 'withdrawn' | 'no-record';
function outcomeOf(text: string): Outcome {
  if (/withdr[ae]w/i.test(text)) return 'withdrawn';
  if (/defer/i.test(text)) return 'deferred';
  if (/denied|denial/i.test(text)) return 'denied';
  if (/recommend(?:ed)?\s+approval|recommend(?:ed)?\s+approve/i.test(text)) return 'recommended';
  if (/approved/i.test(text)) return 'approved';
  return 'no-record';
}

const matters = cachedMatters();
if (!matters.length) {
  console.error('No matter cache. Run `npm run alexandria:find` first.');
  process.exit(1);
}
const eventsByDay = new Map<string, Promise<{ event: EventRow; items: ItemRow[] }[]>>();
function eventsOn(date: string) {
  if (!eventsByDay.has(date)) {
    eventsByDay.set(
      date,
      (async () => {
        const events = await getJson<EventRow[]>('events', {
          $filter: `EventDate ge datetime'${date}' and EventDate lt datetime'${day(date, 1)}'`,
        });
        const out = [];
        for (const event of events) {
          out.push({ event, items: await getJson<ItemRow[]>(`events/${event.EventId}/eventitems`, { AgendaNote: '1', MinutesNote: '1' }) });
        }
        return out;
      })(),
    );
  }
  return eventsByDay.get(date)!;
}

const report: Record<string, unknown>[] = [];
for (const caseNumber of wanted) {
  const ofCase = matters.filter((m: Matter) => casesIn(m.MatterTitle).some((c) => c.caseNumber === caseNumber));
  if (!ofCase.length) {
    console.log(`${caseNumber}: no matters in the cache (check the number, or run find.ts --refresh)`);
    continue;
  }
  ofCase.sort((a, b) => (a.MatterAgendaDate ?? a.MatterIntroDate ?? '').localeCompare(b.MatterAgendaDate ?? b.MatterIntroDate ?? ''));
  console.log(`\n${caseNumber}`);
  let council: Outcome | undefined;
  let commission: string | undefined;
  for (const m of ofCase) {
    const body = m.MatterBodyName ?? '?';
    const isCouncil = /city council/i.test(body);
    const quoted = clean((m.MatterTitle ?? '').match(/Planning Commission Actions?:\s*([^\n]*)/i)?.[1] ?? '');
    if (quoted && isCouncil) commission = quoted;
    const date = m.MatterAgendaDate?.slice(0, 10);
    let note = '';
    let docket = '';
    if (date) {
      for (let d = -3; d <= 3 && !note && !docket; d++) {
        for (const { event, items } of await eventsOn(day(date, d))) {
          const item = items.find((i) => i.EventItemMatterId === m.MatterId);
          if (!item) continue;
          note = clean(item.EventItemMinutesNote) || clean(item.EventItemAgendaNote);
          docket = event.EventMinutesFile ?? event.EventAgendaFile ?? '';
          if (!note) note = '(item found, but no decision text: read the action docket)';
          break;
        }
      }
    }
    const outcome = note.startsWith('(item found') ? 'no-record' : outcomeOf(note);
    if (isCouncil) council = outcome;
    console.log(`  ${date ?? 'no agenda date'}  ${body}  matter ${m.MatterId}`);
    console.log(`    ${note ? `minutes: ${note.slice(0, Number(process.env.NOTE_CHARS ?? 300))}` : date ? 'not found in the events on its agenda date: deferred, rescheduled or not yet heard' : 'never given an agenda date'}`);
    if (quoted && isCouncil) console.log(`    Planning Commission action (from the Council item): ${quoted}`);
    if (docket) console.log(`    docket: ${docket}`);
    report.push({ caseNumber, matter: m.MatterId, body, date, outcome, minutes: note || null, planningCommission: isCouncil ? quoted || null : null, docket: docket || null });
  }
  const suggestion =
    council === 'approved'
      ? 'approved (City Council approval)'
      : council === 'denied' || council === 'withdrawn'
        ? `${council}: take to the owner (no schema status)`
        : commission
          ? 'proposed (Planning Commission recommendation only, not an approval; a DSP approved at the Commission would count)'
          : 'proposed, with no recorded decision';
  console.log(`  suggested status: ${suggestion}`);
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 2) + '\n');
