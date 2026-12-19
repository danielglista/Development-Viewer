// Reads sizes, addresses and lots out of the text in DC permits and zoning cases.
import type { Value } from './dcgis.ts';

const WORDS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen'.split(' ');
const toNumber = (s: string) => {
  const word = WORDS.indexOf(s.toLowerCase());
  return word >= 0 ? word + 1 : Number(s.replace(/,/g, ''));
};
// Allows "14 stories", "10-story", "five (5) story" and "(5)-story".
const NUMBER = `\\b(\\d[\\d,]*|${WORDS.join('|')})\\b\\)?(?:\\s*\\(\\d+\\))?[\\s-]*`;
const STORIES = new RegExp(`${NUMBER}(?:(?:new|residential|office)\\s+)?(?:stor(?:y|ies|ty)|levels? above|floors above)`, 'gi');
const UNITS = new RegExp(
  `${NUMBER}(?:(?:new|residential|dwelling|apartment|multi-?family|rental|total|affordable|condominium|condo|senior)[\\s-]+){0,3}(?:units?|apartments|dwellings)\\b`,
  'gi',
);
// "Proposed dwelling units: 299"
const UNITS_LABEL = /(?:units?|apartments)\s*:\s*(\d[\d,]*)/gi;

const largest = (values: number[], max: number) => {
  const ok = values.filter((v) => v > 0 && v <= max);
  return ok.length ? Math.max(...ok) : undefined;
};

/**
 * The largest story and unit counts in the text. More than 20 stories is a misread: DC's height limit rules it out.
 * A "unit count" equal to a number in the address ("1541 unit 1") is ignored.
 */
export function sizeOf(text: string, address = ''): { stories?: number; units?: number } {
  const inAddress = new Set([...address.split(',')[0].matchAll(/\d+/g)].map((m) => Number(m[0])));
  return {
    stories: largest([...text.matchAll(STORIES)].map((m) => toNumber(m[1])), 20),
    units: largest([...text.matchAll(UNITS), ...text.matchAll(UNITS_LABEL)].map((m) => toNumber(m[1])).filter((n) => !inAddress.has(n)), 3000),
  };
}

const SHORT: Record<string, string> = {
  AVENUE: 'AVE', STREET: 'ST', ROAD: 'RD', PLACE: 'PL', COURT: 'CT', DRIVE: 'DR', LANE: 'LN', TERRACE: 'TER',
  BOULEVARD: 'BLVD', CIRCLE: 'CIR', SQUARE: 'SQ', PARKWAY: 'PKWY', HIGHWAY: 'HWY', NORTHWEST: 'NW', NORTHEAST: 'NE',
  SOUTHWEST: 'SW', SOUTHEAST: 'SE',
};

/** "2250 8th Street NW, Washington, DC 20001" -> "2250 8TH ST NW"; undefined without a street number and quadrant. "815 - 817 X ST NW" gives 815. */
export function addressKey(address: Value) {
  const words = String(address ?? '').toUpperCase().split(',')[0].replace(/\./g, '').trim().replace(/^(\d+)\s*-\s*\d+(?= )/, '$1').split(/\s+/);
  const key = words.map((w, i) => (i >= words.length - 2 ? (SHORT[w] ?? w) : w)).join(' ');
  return /^\d+ .+ (NW|NE|SW|SE)$/.test(key) ? key : undefined;
}

/** Square and lot with single spacing, so "0483 0009" and "0483    0009" match. */
export const lotKeys = (ssl: Value) =>
  String(ssl ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter((s) => /\d/.test(s));
