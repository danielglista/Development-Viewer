// Writes data/projects/rfk-stadium.json: the new Commanders stadium and its two parking garages.
// Usage: node pipeline/dc/rfk.ts
//
// Shapes come from the NCPC final review drawings (file 8721, dated 2026-10-30). Points are pixels of the page rendered
// 1800 px wide. Page 29 (floor plan, north up) was tied to the city's aerial photo at 0.691 m per pixel. Page 19 (campus
// map, east down) is only used for garage G2 and was tied to page 29 by the stadium and garage G1.
// The curved roof is stacked thin slices read from the section (page 37) and elevations (pages 32 and 34): highest
// along the north and south sides, lower over the middle and lowest at the east and west ends.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

type XY = [number, number];
const round = (v: number) => Number(v.toFixed(6));
const page29 = ([x, y]: XY): XY => [round(-76.979934 + (x * 0.691) / 86650), round(38.893554 - (y * 0.691) / 111000)];
/** Page 19 pixels to page 29 pixels: turned a quarter turn, 1.34 m per pixel, about the stadium's centre. */
const page19 = ([x, y]: XY): XY => page29([997 + ((y - 547) * 1.34) / 0.691, 606 - ((x - 1126) * 1.34) / 0.691]);
const polygon = (points: XY[]) => ({ type: 'Polygon' as const, coordinates: [[...points, points[0]]] });
const metres = (ft: number) => Number((ft * 0.3048).toFixed(2));

// Stadium walls, with the recessed north and south entrances.
const walls: XY[] = [
  [855, 455], [868, 441], [915, 439], [937, 430], [943, 473], [995, 470], [1047, 474], [1051, 428], [1110, 442],
  [1130, 452], [1165, 475], [1192, 502], [1207, 535], [1199, 548], [1201, 600], [1201, 660], [1210, 668], [1195, 692],
  [1175, 718], [1145, 746], [1105, 768], [1052, 785], [1046, 740], [995, 737], [944, 740], [938, 785], [890, 770],
  [850, 750], [815, 722], [800, 697], [790, 650], [788, 600], [790, 555], [800, 522], [822, 488],
];

// Roof: a rounded oval (u east, v north, each -1 to 1) with a height in feet at every point.
const CENTRE: XY = [997, 606];
const [HALF_EW, HALF_NS, POWER] = [212.5, 186, 2.3];
const edge = (u: number) => Math.max(0, 1 - Math.abs(u) ** POWER) ** (1 / POWER);
function roofFt(u: number, v: number) {
  const dome = 105 + (55 + 45 * v * v) * (1 - u * u);
  const wallTop = 105 + 45 * (1 - u * u);
  return Math.min(dome, wallTop + 400 * (1 - Math.abs(v) / edge(u)));
}

/** The north (side 1) or south (side -1) half of the area where the roof is at least `level` feet. */
function half(level: number, side: 1 | -1): XY[] {
  const near: XY[] = [];
  const far: XY[] = [];
  for (let i = 1; i < 80; i++) {
    const u = -Math.cos((Math.PI * i) / 80);
    let from: number | undefined;
    let to = 0;
    for (let j = 0; j <= 400; j++) {
      const v = (edge(u) * j) / 400;
      if (roofFt(u, v) >= level - 0.01) {
        from ??= v;
        to = v;
      }
    }
    if (from === undefined) continue;
    const at = (v: number): XY => page29([CENTRE[0] + u * HALF_EW, CENTRE[1] - side * v * HALF_NS]);
    near.push(at(from));
    far.push(at(to));
  }
  return [...near, ...far.reverse()];
}

const WALL_FT = 100;
const slices = [108, 116, 124, 132, 140, 148, 156, 164, 172, 180, 188, 195];
const roof = slices.flatMap((top, i) => {
  const base = slices[i - 1] ?? WALL_FT;
  const level = Math.min((base + top) / 2, 192);
  return ([1, -1] as const).map((side) => ({
    name: `Stadium roof, ${side > 0 ? 'north' : 'south'} half, to ${top} ft`,
    footprint: polygon(half(level, side)),
    baseM: metres(base),
    topM: metres(top),
    use: 'civic' as const,
    roof: 'flat' as const,
    outline: false,
  }));
});

const g1 = polygon(([[1127, 883], [1255, 737], [1332, 810], [1200, 951]] as XY[]).map(page29));
const g2 = polygon(([[1375, 519], [1424, 467], [1527, 569], [1477, 614]] as XY[]).map(page19));
// The stadium site as outlined in red on page 29; it covers the old RFK stadium.
const site = polygon(
  ([
    [745, 440], [800, 450], [860, 405], [960, 335], [995, 270], [1055, 300], [1130, 395], [1240, 510], [1322, 575],
    [1337, 592], [1335, 625], [1300, 660], [1200, 750], [1100, 860], [1000, 925], [895, 945], [860, 890], [745, 690],
    [780, 690], [780, 517], [745, 517],
  ] as XY[]).map(page29),
);

const file = 'data/projects/rfk-stadium.json';
const previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const retrieved = '2026-12-22';
const ncpc = 'https://www.ncpc.gov';

const project = {
  id: 'rfk-stadium',
  jurisdiction: 'dc',
  batch: previous.batch ?? 21,
  draft: true,
  name: 'RFK Stadium',
  caseNumbers: ['NCPC 8721', 'NCPC 8812'],
  address: '2400 East Capitol St SE',
  neighborhood: 'RFK Campus',
  kind: 'new',
  status: 'under_construction',
  statusHistory: [
    { status: 'approved', date: '2026-12-03', note: 'National Capital Planning Commission approved the final stadium plans' },
    {
      status: 'under_construction',
      date: '2026-04',
      note: "Early site work (utility relocation) is reported under way since April 2026; six early site work contracts were announced 2026-12-22. Stadium groundbreaking is expected in spring 2027. Marked under construction at the owner's direction.",
    },
  ],
  dates: { approved: '2026-12-03', expectedCompletion: '2030' },
  program: { parkingSpaces: 6000 },
  heightFt: 195,
  stories: 9,
  structures: [
    { name: 'Stadium', heightFt: 195 },
    { name: 'Garage G1 (south, 2,400 spaces)', heightFt: 110, stories: 9 },
    { name: 'Garage G2 (north, 3,600 spaces)', heightFt: 110, stories: 8 },
  ],
  masses: [
    { name: 'Stadium', footprint: polygon(walls.map(page29)), baseM: 0, topM: metres(WALL_FT), use: 'civic', roof: 'flat' },
    ...roof,
    { name: 'Garage G1', footprint: g1, baseM: 0, topM: metres(110), use: 'parking', roof: 'flat' },
    { name: 'Garage G2', footprint: g2, baseM: 0, topM: metres(110), use: 'parking', roof: 'flat' },
  ],
  demolition: [site, g1, g2],
  groundElevationM: -26.7,
  sources: [
    {
      kind: 'rendering',
      title: 'NCPC final review submission, RFK Campus Stadium (2026-10-30)',
      url: `${ncpc}/files/projects/2026/8721_New_Stadium_at_RFK_Campus_Submission_Materials_Dec2026.pdf`,
      retrieved,
    },
    {
      kind: 'staff_report',
      title: 'NCPC staff report, final review (December 2026)',
      url: `${ncpc}/docs/actions/2026December/8721_New_Stadium_at_RFK_Campus_Staff_Report_Dec2026.pdf`,
      retrieved,
    },
    {
      kind: 'staff_report',
      title: 'NCPC staff report, preliminary review (April 2026): 110 ft garages',
      url: `${ncpc}/docs/actions/2026April/8721_New_Stadium_at_RFK_Campus_Staff_Report_Apr2026.pdf`,
      retrieved,
    },
    {
      kind: 'other',
      title: 'NCPC release on the garage concept plans (2026-10-02)',
      url: `${ncpc}/news/item/270/1/`,
      retrieved,
    },
    {
      kind: 'other',
      title: "Clark | Mortenson | SmootDC release: early site work contracts, groundbreaking expected spring 2027 (2026-12-22)",
      url: 'https://finance.yahoo.com/small-business/articles/dc-trade-contractors-score-contract-162600957.html',
      retrieved: '2026-12-23',
    },
  ],
  credits: { architect: 'HKS', developer: 'Washington Commanders' },
  extraction: {
    model: 'Claude Sonnet 5.6 (claude-sonnet-5-6)',
    extractedAt: retrieved,
    lowConfidenceFields: ['masses', 'stories', 'groundElevationM'],
  },
  notes:
    '65,000-seat roofed stadium. The roof is approximated with flat slices and the colonnade is not shown; the drawings ' +
    'are marked conceptual. Height is to the top of the dome structure. The garages are concept plans: NCPC asked for ' +
    'changes, a preliminary filing is expected in early 2027, and G2 may shrink or move. The story count is the taller ' +
    'garage. The campus districts and the cooling tower are not modeled.',
};

writeFileSync(file, JSON.stringify(project, null, 2) + '\n');
console.log(`${file}: ${project.masses.length} masses`);
