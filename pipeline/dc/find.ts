// Step 1 of docs/DC.md section 5: merge DC's permits, zoning cases, affordable housing list and development inventory
// into one candidate list, and write data/watch/dc.json with a reason for every site.
// Usage: node pipeline/dc/find.ts [--refresh]
// Downloads are cached in data/cache/dc-sources.json (not committed); --refresh downloads everything again.
// It decides from short descriptions only. A kept site still needs its documents read before it becomes a project.
import { mkdirSync, writeFileSync } from 'node:fs';
import { cached, inParallel, LAYERS, PERMIT_LAYERS, queryAll, type Feature, type Value } from './dcgis.ts';
import { addressKey, lotKeys, sizeOf } from './text.ts';

const PERMITS_SINCE = 2020;
const ZONING_SINCE = '2019-01-01';
/** A site inside a PUD or design review filed since this date is linked to it, because its plans may still apply. */
const OLDEST_PLANS = '2010-01-01';
const EDITION = '2024-2025';
const REFRESH = process.argv.includes('--refresh');

const DECISIONS = ['keep', 'check', 'watch', 'done', 'drop'] as const;
const STAGES = ['under_construction', 'permitted', 'approved', 'proposed', 'pipeline'] as const;
const PLAN_SOURCES = ['zoning_commission', 'zoning_board', 'none_found'] as const;
type Decision = (typeof DECISIONS)[number];
type Stage = (typeof STAGES)[number];
type SourceKind = 'permit' | 'conversion_permit' | 'zoning' | 'affordable' | 'inventory';

type Point = { lon: number; lat: number };

/** One row from one source, in a common shape. */
interface Entry {
  source: SourceKind;
  /** Permit number, zoning case numbers, or project name. */
  ref: string;
  name?: string;
  address?: string;
  lots: string[];
  /** Missing when DC could not match the address. */
  at?: Point;
  units?: number;
  stories?: number;
  date?: string;
  status: string;
  text: string;
  /** Zoning only: what was asked for, one point per lot, and the outline if it is a PUD or design review. */
  relief?: string[];
  points?: Point[];
  rings?: number[][][];
  /** Zoning only: too large to be one building site, so other entries are linked to it, not merged through it. */
  area?: boolean;
}

// ---- Download -------------------------------------------------------------------------------------------------------

const like = (...words: string[]) => `(${words.map((w) => `UPPER(DESC_OF_WORK) LIKE '%${w}%'`).join(' OR ')})`;
const PERMIT_WHERE = [
  `PERMIT_SUBTYPE_NAME IN ('NEW BUILDING','FOUNDATION ONLY','EXCAVATION ONLY','SHEETING AND SHORING')`,
  `(PERMIT_SUBTYPE_NAME='MISCELLANEOUS' AND ${like('TOWER CRANE')})`,
  `(PERMIT_SUBTYPE_NAME IN ('ALTERATION AND REPAIR','ADDITION ALTERATION REPAIR')` +
    ` AND ${like('CONVER', 'CHANGE TO RESIDENTIAL', 'CHANGE OF USE')} AND ${like('RESIDENTIAL', 'APARTMENT', 'HOTEL', 'UNITS')})`,
].join(' OR ');

const { data, fetchedAt } = await cached('dc-sources', [PERMITS_SINCE, ZONING_SINCE, EDITION, PERMIT_WHERE].join('|'), REFRESH, async () => {
  const jobs = [
    () =>
      queryAll(
        LAYERS.zoning,
        `dateFiled >= DATE '${ZONING_SINCE}'`,
        ['Case_ID', 'case_type_relief', 'Action_Taken', 'dateFiled', 'Case_Name', 'Description', 'Premise_Address', 'SSL'],
        true,
      ),
    () => queryAll(LAYERS.pudOutlines, '1=1', ['PUD_Case_ID', 'PUD_Date_Filed'], true),
    () => queryAll(LAYERS.designReviewOutlines, '1=1', ['DR_CaseNumber', 'DR_DateFiled'], true),
    () => queryAll(LAYERS.affordable, '1=1', ['PROJECT_NAME', 'FULLADDRESS', 'STATUS_PUBLIC', 'UNITS_TOTAL', 'CASE_ID', 'CONSTRUCTION_END_DATE', 'LATITUDE', 'LONGITUDE']),
    () =>
      queryAll(LAYERS.inventory, `REPORT_EDITION_YEAR='${EDITION}'`, [
        'PROJECTNAME', 'ADDRESS', 'MAR_MATCHADDRESS', 'DEVELOPER', 'ARCHITECT', 'PROJECTTYPE', 'STATUS', 'UNITS', 'SQFT', 'ESTDELIVERY', 'SSL', 'LATITUDE', 'LONGITUDE',
      ]),
    () => queryAll(LAYERS.occupancy, `ISSUE_DATE >= DATE '${PERMITS_SINCE}-01-01'`, ['ADDRESS', 'ISSUE_DATE', 'APPROVED_COFO', 'DESCRIPTION_OF_OCCUPANCY', 'SSL']),
    () => queryAll(LAYERS.pudDetails, '1=1', ['PUD_Case_ID', 'PUD_Units_Stated', 'PUD_Narrative']),
    ...PERMIT_LAYERS.filter((l) => l.year >= PERMITS_SINCE).map(
      (l) => () =>
        queryAll(l.url, PERMIT_WHERE, ['PERMIT_ID', 'PERMIT_SUBTYPE_NAME', 'ISSUE_DATE', 'APPLICATION_STATUS_NAME', 'FULL_ADDRESS', 'DESC_OF_WORK', 'SSL', 'LATITUDE', 'LONGITUDE']),
    ),
  ];
  const [zoning, pudOutlines, designReviewOutlines, affordable, inventory, occupancy, pudDetails, ...permits] = await inParallel<Feature[]>(jobs);
  const result = { zoning, pudOutlines, designReviewOutlines, affordable, inventory, occupancy, pudDetails, permits: permits.flat() };
  for (const [name, rows] of Object.entries(result)) if (!rows.length) throw new Error(`DC returned no ${name} rows: the layer may have moved`);
  return result;
});

// ---- Put every source in the common shape ----------------------------------------------------------------------------

const str = (v: Value) => String(v ?? '').replace(/\s+/g, ' ').trim();
const num = (v: Value) => Number(v) || undefined;
const day = (v: Value) => (typeof v === 'number' ? new Date(v).toISOString().slice(0, 10) : undefined);

/** DC gives permits it cannot match to an address this one location near the Capitol; about 600 have it. */
const UNMATCHED = { lon: -77.00851, lat: 38.88522 };
function point(lon: Value, lat: Value): Point | undefined {
  if (!lon || !lat) return undefined;
  const p = { lon: Number(lon), lat: Number(lat) };
  return Math.abs(p.lon - UNMATCHED.lon) < 2e-5 && Math.abs(p.lat - UNMATCHED.lat) < 2e-5 ? undefined : p;
}

const HOUSE = /town\s?(?:home|house)|row\s?(?:home|house)|single[- ]family|two[- ]family|duplex|\bflat\b|semi-detached|\bSFD\b/i;
const MULTI = /multi-?\s?(?:family|unit)|apartment|mixed[- ]use|condominium|office|hotel|dormitor|senior|residential building/i;
const APARTMENTS = /apartment (?:house|building)|multi-?\s?family|mixed[- ]use/i;
const FACILITY = /\bschool\b|library|recreation center|fire station|warehouse|\bgarage\b|\bshed\b|trailer|pavilion|substation/i;

const entries: Entry[] = [];
/** Permits that show work on the ground. They support a site but do not create one. */
const siteWork: { address?: string; lots: string[]; date: string; what: string }[] = [];

for (const { attributes: a } of data.permits) {
  const subtype = str(a.PERMIT_SUBTYPE_NAME);
  const text = str(a.DESC_OF_WORK);
  const place = { address: addressKey(a.FULL_ADDRESS), lots: lotKeys(a.SSL), date: day(a.ISSUE_DATE) };
  if (['FOUNDATION ONLY', 'EXCAVATION ONLY', 'SHEETING AND SHORING', 'MISCELLANEOUS'].includes(subtype)) {
    siteWork.push({ ...place, date: place.date ?? '', what: subtype === 'MISCELLANEOUS' ? 'tower crane' : subtype.toLowerCase() });
    continue;
  }
  const isNew = subtype === 'NEW BUILDING';
  const size = sizeOf(text, str(a.FULL_ADDRESS));
  // A conversion's story count is the existing building's, so it counts only with 20+ units or an office changing use.
  // An office conversion that gives no unit or story count is let through, to be checked.
  const officeChange =
    /office[^.]*\b(?:in)?to\b[^.]*(?:residential|apartment|hotel)/i.test(text) && (size.stories ? size.stories >= 4 : !size.units);
  if (!isNew && (size.units ?? 0) < 20 && !officeChange) continue;
  entries.push({
    source: isNew ? 'permit' : 'conversion_permit',
    ref: str(a.PERMIT_ID),
    ...place,
    ...size,
    at: point(a.LONGITUDE, a.LATITUDE),
    status: str(a.APPLICATION_STATUS_NAME),
    text,
  });
}

for (const { attributes: a } of data.affordable) {
  if ((num(a.UNITS_TOTAL) ?? 0) < 20) continue;
  entries.push({
    source: 'affordable',
    ref: str(a.PROJECT_NAME),
    name: str(a.PROJECT_NAME),
    address: addressKey(a.FULLADDRESS),
    lots: [],
    at: point(a.LONGITUDE, a.LATITUDE),
    units: num(a.UNITS_TOTAL),
    status: str(a.STATUS_PUBLIC),
    date: day(a.CONSTRUCTION_END_DATE),
    text: a.CASE_ID ? `Zoning case ${str(a.CASE_ID)}` : '',
  });
}

// The inventory has one row per use (retail, residential, ...) in a project.
for (const { attributes: a } of data.inventory) {
  const use = str(a.PROJECTTYPE);
  if (!/residential|office|hospitality|education/i.test(use)) continue;
  entries.push({
    source: 'inventory',
    ref: str(a.PROJECTNAME),
    name: str(a.PROJECTNAME),
    address: addressKey(a.MAR_MATCHADDRESS) ?? addressKey(a.ADDRESS),
    lots: lotKeys(a.SSL),
    at: point(a.LONGITUDE, a.LATITUDE),
    units: /residential/i.test(use) ? num(a.UNITS) : undefined,
    status: str(a.STATUS),
    text: [use, a.SQFT && `${str(a.SQFT)} sq ft`, str(a.DEVELOPER), str(a.ARCHITECT), a.ESTDELIVERY && `delivery ${str(a.ESTDELIVERY)}`].filter(Boolean).join('; '),
  });
}

/** "14-12I" -> "14-12": later letters are modifications and extensions of the same case. */
const family = (caseId: string) => caseId.replace(/[A-Z]+\d*$/, '');
const PLANS = /PUD|Design Review|Campus Plan|Air Rights/i;
const BOARD_BUILDING =
  /construct (?:an? )?(?:new|detached|semi-detached|attached)[^.]*\b(?:[4-9]|1\d|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen)[- ]stor/i;
const M_LAT = 111_000;
const M_LON = 86_500;

const pudSize = new Map(
  data.pudDetails.map(({ attributes: a }) => [family(str(a.PUD_Case_ID)), { units: num(a.PUD_Units_Stated), stories: sizeOf(str(a.PUD_Narrative)).stories }]),
);
const families = new Map<string, Feature[]>();
for (const f of data.zoning) {
  const id = family(str(f.attributes.Case_ID));
  if (id) families.set(id, [...(families.get(id) ?? []), f]);
}
/** Outlines of PUDs and design reviews by case family. Older ones are kept too: their plans may cover a current site. */
const outlines = new Map<string, { filed: string; rings: number[][][] }>();
for (const { attributes: a, geometry } of [...data.pudOutlines, ...data.designReviewOutlines]) {
  const id = family(str(a.PUD_Case_ID ?? a.DR_CaseNumber));
  const filed = day(a.PUD_Date_Filed) ?? (a.DR_DateFiled ? new Date(str(a.DR_DateFiled)).toISOString().slice(0, 10) : '');
  if (!id || !geometry?.rings) continue;
  const known = outlines.get(id);
  outlines.set(id, { filed: known && known.filed < filed ? known.filed : filed, rings: [...(known?.rings ?? []), ...geometry.rings] });
}
for (const [id, rows] of families) {
  const cases = [...new Map(rows.map((r) => [str(r.attributes.Case_ID), r.attributes])).values()].sort((a, b) => Number(a.dateFiled) - Number(b.dateFiled));
  const relief = [...new Set(cases.map((c) => str(c.case_type_relief)).filter(Boolean))];
  const text = [...new Set(cases.map((c) => str(c.Description)))].join(' | ');
  const size = sizeOf(text);
  if (/^\d\d-/.test(id)) {
    // Zoning Commission. Modifications and extensions name their parent PUD only in the description.
    if (!PLANS.test(relief.join() + text) && !relief.some((r) => /map amendment/i.test(r))) continue;
    size.units = pudSize.get(id)?.units ?? size.units;
    size.stories = pudSize.get(id)?.stories ?? size.stories;
  } else {
    // Board of Zoning Adjustment. Story counts mostly describe an existing house, so require a new building.
    if (!BOARD_BUILDING.test(text)) size.stories = undefined;
    // Extensions often leave out the size, so keep one with shoring, foundation or crane permits on the same lots.
    const places = new Set(rows.flatMap((f) => [addressKey(f.attributes.Premise_Address) ?? '', ...lotKeys(f.attributes.SSL)]));
    const started = relief.some((x) => /extension/i.test(x)) && siteWork.some((w) => places.has(w.address ?? '-') || w.lots.some((l) => places.has(l)));
    if (!size.stories && (size.units ?? 0) < 20 && !started) continue;
  }
  const points = rows.flatMap((f) => point(f.geometry?.x, f.geometry?.y) ?? []);
  const rings = outlines.get(id)?.rings;
  const extent = rings ? rings.flat().map(([lon, lat]) => ({ lon, lat })) : points;
  const [x0, x1] = [Math.min(...extent.map((p) => p.lon)), Math.max(...extent.map((p) => p.lon))];
  const [y0, y1] = [Math.min(...extent.map((p) => p.lat)), Math.max(...extent.map((p) => p.lat))];
  const last = cases.at(-1)!;
  entries.push({
    source: 'zoning',
    ref: cases.map((c) => str(c.Case_ID)).join(', '),
    name: str(cases[0].Case_Name),
    address: addressKey(last.Premise_Address),
    lots: [...new Set(rows.flatMap((r) => lotKeys(r.attributes.SSL)))],
    at: extent.length ? { lon: (x0 + x1) / 2, lat: (y0 + y1) / 2 } : undefined,
    ...size,
    date: day(last.dateFiled),
    status: cases.map((c) => str(c.Action_Taken)).join(', '),
    text,
    relief,
    points,
    rings,
    area: extent.length > 0 && Math.hypot((x1 - x0) * M_LON, (y1 - y0) * M_LAT) > 250,
  });
}

for (const kind of ['permit', 'conversion_permit', 'zoning', 'affordable', 'inventory'])
  if (!entries.some((e) => e.source === kind)) throw new Error(`No ${kind} entries were usable: a field may have changed`);

// ---- Merge entries for the same site ---------------------------------------------------------------------------------

/** Is the point inside any of the lots (even-odd rule)? */
function inside({ lon, lat }: Point, rings: number[][][]) {
  return rings.some((ring) => {
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) odd = !odd;
    }
    return odd;
  });
}

const parent = entries.map((_, i) => i);
const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));
const join = (i: number, j: number) => (parent[root(i)] = root(j));

/** A campus such as Walter Reed can be one lot with dozens of buildings, so such a lot does not identify a site. */
const addressesOnLot = new Map<string, Set<string>>();
for (const e of entries)
  if (e.source === 'permit' && e.address) for (const lot of e.lots) addressesOnLot.set(lot, (addressesOnLot.get(lot) ?? new Set()).add(e.address));
const oneSite = (lot: string) => (addressesOnLot.get(lot)?.size ?? 0) <= 3;
const keysOf = (e: Entry) => [...(e.address ? [e.address] : []), ...e.lots.filter(oneSite)];

const firstWithKey = new Map<string, number>();
entries.forEach((e, i) => {
  if (e.area) return;
  // The two lists repeat a project's name on each of its buildings or uses.
  const name = e.source === 'affordable' || e.source === 'inventory' ? [`name:${e.name!.toLowerCase()}`] : [];
  for (const key of [...keysOf(e), ...name]) {
    if (firstWithKey.has(key)) join(i, firstWithKey.get(key)!);
    else firstWithKey.set(key, i);
  }
});
const metres = (a: Point, b: Point) => Math.hypot((a.lon - b.lon) * M_LON, (a.lat - b.lat) * M_LAT);
const linkedCases = new Map<number, string[]>();
const link = (i: number, ref: string) => linkedCases.set(i, [...(linkedCases.get(i) ?? []), ref]);
entries.forEach((a, i) => {
  if (a.source === 'zoning') return;
  const { at } = a;
  entries.forEach((b, j) => {
    if (b.source === 'zoning') {
      const covers = (at && (b.rings ? inside(at, b.rings) : b.points!.some((p) => metres(p, at) < 20))) || a.lots.some((l) => b.lots.includes(l));
      if (!covers) return;
      if (b.area) link(i, b.ref);
      else join(i, j);
    } else if (at && b.at && a.source !== b.source && metres(at, b.at) < 30) join(i, j);
  });
  if (!at) return;
  for (const [id, o] of outlines) if (o.filed >= OLDEST_PLANS && o.filed < ZONING_SINCE && inside(at, o.rings)) link(i, id);
});
const sites = new Map<number, number[]>();
entries.forEach((_, i) => sites.set(root(i), [...(sites.get(root(i)) ?? []), i]));

// ---- Occupancy certificates and site-work permits, looked up by address or lot --------------------------------------

function lookup<T extends { address?: string; lots: string[] }>(items: T[]) {
  const map = new Map<string, T[]>();
  for (const item of items) for (const key of [item.address, ...item.lots]) if (key) map.set(key, [...(map.get(key) ?? []), item]);
  return (keys: string[]) => [...new Set(keys.flatMap((k) => map.get(k) ?? []))];
}
const occupancyAt = lookup(
  data.occupancy
    .map(({ attributes: a }) => {
      const text = str(a.DESCRIPTION_OF_OCCUPANCY);
      return {
        address: addressKey(a.ADDRESS),
        lots: lotKeys(a.SSL),
        date: day(a.ISSUE_DATE) ?? '',
        isNew: /^new/i.test(str(a.APPROVED_COFO)) || /type of application: new/i.test(text),
        units: num(text.match(/TOTAL NUMBER OF DWELLING UNITS\):\s*(\d+)/i)?.[1]),
      };
    })
    .filter((c) => c.isNew || (c.units ?? 0) >= 20),
);
const siteWorkAt = lookup(siteWork);

// ---- Decide ---------------------------------------------------------------------------------------------------------

const yearsBefore = (date: string, years: number) => new Date(Date.parse(date) - years * 365.25 * 24 * 3600 * 1000).toISOString().slice(0, 10);

function judge(ids: number[]) {
  const group = ids.map((i) => entries[i]).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const of = (...kinds: SourceKind[]) => group.filter((e) => kinds.includes(e.source));
  const permits = of('permit', 'conversion_permit');
  const zoning = of('zoning');
  const listed = of('affordable', 'inventory');
  const flags: string[] = [];

  // The largest figure wins; differing figures are flagged, because a site can hold several buildings.
  const unitFigures = [...new Set(group.flatMap((e) => e.units ?? []))].sort((a, b) => a - b);
  const units = unitFigures.at(-1);
  const stories = Math.max(0, ...group.map((e) => e.stories ?? 0)) || undefined;
  const large = (units ?? 0) >= 20 || (stories ?? 0) >= 4;
  if (unitFigures.length > 1 && unitFigures[0] < 0.8 * units!) flags.push(`unit counts differ: ${unitFigures.join(', ')}`);
  const addresses = new Set(of('permit').map((e) => e.address));
  if (addresses.size > 1) flags.push(`${addresses.size} new-building addresses: may be several buildings`);

  const active = listed.filter((e) => /under construction|pipeline/i.test(e.status));
  const finished = listed.filter((e) => /completed/i.test(e.status));
  const approved = zoning.some((e) => /approved/i.test(e.status));
  const pending = zoning.some((e) => /pending/i.test(e.status));
  const board = zoning.some((e) => /^\d{5}/.test(e.ref));
  const planCases = zoning.filter((e) => PLANS.test(e.relief!.join() + e.text));
  const campusOnly = planCases.length > 0 && planCases.every((e) => /campus/i.test(e.relief!.join() + e.text) && !/PUD|design review/i.test(e.relief!.join() + e.text));
  const text = group.map((e) => `${e.name ?? ''} ${e.text}`).join(' ');
  const houseEntry = (e: Entry) => HOUSE.test(`${e.name ?? ''} ${e.text}`) && !MULTI.test(e.text);
  const onlyHouses = (units ?? 0) < 20 && HOUSE.test(text) && !MULTI.test(text);
  /** A list may count a townhouse project's units together, but each permit is for one house. */
  const housePermits = permits.length > 0 && permits.every(houseEntry);
  const onlyFacility = !units && FACILITY.test(text) && !MULTI.test(text);

  const permitDates = permits.map((p) => p.date ?? '').sort();
  const keys = [...new Set(group.flatMap(keysOf))];
  // Site work can start a little before the main permit. Without a permit, only recent work counts.
  const workSince = yearsBefore(permitDates[0] || fetchedAt, 2);
  const work = siteWorkAt(keys).filter((w) => w.date >= workSince);
  /** A list can mark the old building on the site as completed; a later case is for a new one. */
  const completedOn = finished.map((e) => e.date ?? '').sort().at(-1) ?? '';
  const newerCase = [...planCases, ...zoning.filter((e) => /^\d{5}/.test(e.ref))].some((e) => completedOn && (e.date ?? '') > completedOn);
  const lastCase = zoning.map((e) => e.date ?? '').sort().at(-1) ?? '';
  const occupied = occupancyAt(keys).filter((c) => (permitDates[0] ? c.date >= permitDates[0] : c.isNew));
  const occupiedUnits = Math.max(0, ...occupied.map((c) => c.units ?? 0));
  if (work.length) flags.push(`site-work permits: ${[...new Set(work.map((w) => w.what))].join(', ')}`);
  if (occupied.length) flags.push(`occupancy certificate ${occupied.map((c) => c.date).sort().at(-1)}${occupiedUnits ? `, ${occupiedUnits} units` : ''}`);

  const listedUnderConstruction = active.some((e) => /under construction/i.test(e.status));
  let stage: Stage = 'pipeline';
  if (listedUnderConstruction || (permits.length && work.length)) stage = 'under_construction';
  else if (permits.length) stage = 'permitted';
  else if (approved && planCases.length + Number(board)) stage = 'approved';
  else if (pending) stage = 'proposed';

  const decide = (): [Decision, string] => {
    const supported = active.length || planCases.length;
    if (zoning.length === group.length && !approved && !pending) return ['drop', 'Zoning case withdrawn, denied or closed'];
    if (housePermits || (!supported && onlyHouses)) return ['drop', 'Townhouse or small housing only'];
    if (!supported && onlyFacility) return ['drop', 'School, garage, warehouse or similar facility'];
    if (!supported && permits.length && !large) {
      if (units || stories) return ['drop', 'Under 20 units and under 4 stories'];
      // Most permits without a size are for sheds, solar canopies, houses and revisions.
      if (of('conversion_permit').length || APARTMENTS.test(text)) return ['check', 'Permit for a conversion or apartment building that gives no size'];
      return ['drop', 'New-building permit that gives no size'];
    }
    if (finished.length && !active.length && !pending && !newerCase) return ['done', 'Listed as completed'];
    if (occupied.length && (units ? occupiedUnits >= 0.8 * units : permits.length)) return ['done', 'New occupancy certificate covers the project'];
    if (occupied.length) return ['check', 'Occupancy certificates issued for part of it: may be finished or partly open'];
    if (permits.length && large) {
      if (!active.length && !pending && permitDates.at(-1)! < yearsBefore(fetchedAt, 3.5))
        return ['check', 'Permit is over 3.5 years old with nothing newer: may be finished or abandoned'];
      return ['keep', 'Building permit issued and meets the size cutoff'];
    }
    if (listedUnderConstruction) return large ? ['keep', 'Listed as under construction'] : ['check', 'Listed as under construction; size not given'];
    if (campusOnly) return ['watch', 'Campus plan only'];
    if ((planCases.length || board) && !active.length && !pending && lastCase < yearsBefore(fetchedAt, 3.5))
      return ['check', 'Zoning approval is over 3.5 years old with no permit or extension found: may have lapsed'];
    if (planCases.length || board) return large ? ['keep', 'Zoning case that meets the size cutoff'] : ['check', 'Zoning case; size not in the description'];
    if (active.length) return ['watch', `In a pipeline list only: no permit or zoning case with plans since ${ZONING_SINCE.slice(0, 4)}`];
    return ['watch', 'Rezoning only'];
  };
  const [decision, reason] = decide();

  const lead = of('inventory')[0] ?? of('affordable')[0] ?? permits[0] ?? group[0];
  const place = permits[0] ?? listed[0] ?? group[0];
  const at = place.at ?? group.find((e) => e.at)?.at;
  if (!at) flags.push('no location in the source');
  const linked = [...new Set(ids.flatMap((i) => linkedCases.get(i) ?? []))];
  const plans: (typeof PLAN_SOURCES)[number] = planCases.length || linked.length ? 'zoning_commission' : board ? 'zoning_board' : 'none_found';
  return {
    name: lead.name || lead.address || lead.ref,
    address: place.address ?? group.find((e) => e.address)?.address,
    decision,
    reason,
    stage,
    kind: of('conversion_permit').length && !of('permit').length ? 'conversion' : 'new',
    units,
    stories,
    /** Where drawings should be. `zoning_commission` includes sites inside a larger case, listed in `linkedCases`. */
    plans,
    flags,
    lon: at && Number(at.lon.toFixed(6)),
    lat: at && Number(at.lat.toFixed(6)),
    lots: [...new Set(group.flatMap((e) => e.lots))].sort(),
    linkedCases: linked.length ? linked : undefined,
    evidence: group.map((e) => ({ source: e.source, ref: e.ref, status: e.status, date: e.date, units: e.units, stories: e.stories, text: e.text.slice(0, 300) })),
  };
}

const all = [...sites.values()].map(judge);
all.sort(
  (a, b) =>
    DECISIONS.indexOf(a.decision) - DECISIONS.indexOf(b.decision) ||
    STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage) ||
    (b.units ?? 0) - (a.units ?? 0) ||
    a.name.localeCompare(b.name),
);
// One project can have different addresses in different sources (1999 I St is listed as 1990 K St).
const open = all.filter((c) => ['keep', 'check', 'watch'].includes(c.decision));
for (const a of open) {
  const twins = open.filter(
    (b) => a !== b && a.lon && b.lon && metres({ lon: a.lon, lat: a.lat! }, { lon: b.lon, lat: b.lat! }) < 120 && a.units && b.units && Math.abs(a.units - b.units) <= 0.1 * a.units,
  );
  if (twins.length) a.flags.push(`may be the same project as ${twins.map((b) => b.name).join(', ')}`);
}

const tally = (keys: readonly string[], values: string[]) => Object.fromEntries(keys.map((k) => [k, values.filter((v) => v === k).length]));
const kept = all.filter((c) => c.decision === 'keep');
const counts = {
  decisions: tally(DECISIONS, all.map((c) => c.decision)),
  keptByStage: tally(STAGES, kept.map((c) => c.stage)),
  keptByPlans: tally(PLAN_SOURCES, kept.map((c) => c.plans)),
  keptConversions: kept.filter((c) => c.kind === 'conversion').length,
};
// Dropped sites are mostly single houses, so they are counted but not written.
const candidates = all.filter((c) => c.decision !== 'drop');
mkdirSync('data/watch', { recursive: true });
writeFileSync('data/watch/dc.json', JSON.stringify({ fetchedAt, permitsSince: PERMITS_SINCE, zoningSince: ZONING_SINCE, inventoryEdition: EDITION, counts, candidates }, null, 2) + '\n');
console.log('Wrote data/watch/dc.json');
console.log(JSON.stringify(counts, null, 2));
