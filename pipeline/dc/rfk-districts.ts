// Writes the RFK Campus district projects (data/projects/rfk-*-district.json and rfk-kingman-commons.json).
// Usage: node pipeline/dc/rfk-districts.ts
//
// Footprints are traced from the illustrative plan in the RFK Campus Master Plan (Figure 2.37, the image on PDF page 87).
// Heights are the maximums in the Building Heights Diagram (Figure 2.44), so the blocks are envelopes, not designs.
// Points are pixels of a crop of the plan: [crop origin, zoom] on the plan scaled to 1553 px wide. The plan is north up,
// 0.728 m per pixel, tied to the aerial photo at the DC Armory.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

type XY = [number, number];
type Crop = [x: number, y: number, zoom: number];
type Block = { name: string; ft: number; crop: Crop; ring: XY[]; hole?: XY[]; use?: 'mixed' | 'residential' | 'civic' };

const KING: Crop = [290, 340, 3];
const PLAZA: Crop = [100, 650, 3];
const RIVER: Crop = [590, 1240, 2.8];
const SOUTH: Crop = [420, 1380, 4];
const NORTH: Crop = [890, 20, 3];

const lonLat = ([ox, oy, zoom]: Crop, [x, y]: XY): XY => [
  Number((-76.975569 + ((ox + x / zoom - 248) * 0.728) / 86650).toFixed(6)),
  Number((38.888566 - ((oy + y / zoom - 1378) * 0.728) / 111000).toFixed(6)),
];
const close = (crop: Crop, points: XY[]) => [...points, points[0]].map((p) => lonLat(crop, p));
const metres = (ft: number) => Number((ft * 0.3048).toFixed(2));

const plaza: Block[] = [
  { name: 'C St block, north', ft: 90, crop: PLAZA, ring: [[655, 90], [980, 170], [908, 368], [655, 365]], hole: [[725, 190], [875, 225], [820, 365], [725, 365]] },
  { name: 'Constitution Ave block, north side', ft: 90, crop: PLAZA, ring: [[652, 418], [722, 418], [722, 515], [818, 515], [818, 418], [897, 418], [897, 595], [652, 592]] },
  { name: 'C St block, middle', ft: 90, crop: PLAZA, ring: [[1090, 240], [1260, 312], [1263, 462], [1140, 592], [1020, 592], [1022, 405]], hole: [[1133, 342], [1255, 395], [1262, 455], [1205, 515], [1098, 515], [1098, 425]] },
  { name: 'C St block, east', ft: 110, crop: PLAZA, ring: [[1412, 397], [1628, 563], [1630, 590], [1350, 590], [1350, 465]], hole: [[1425, 485], [1530, 562], [1530, 590], [1425, 590]] },
  { name: 'Stadium-side L building', ft: 110, crop: PLAZA, ring: [[1018, 752], [1078, 700], [1267, 700], [1267, 775], [1120, 775], [1097, 800], [1097, 930], [1018, 930]] },
  { name: 'Stadium-side bar building', ft: 110, crop: PLAZA, ring: [[1345, 695], [1630, 695], [1630, 773], [1345, 773]] },
  { name: 'West triangle block', ft: 90, crop: PLAZA, ring: [[42, 697], [180, 697], [388, 1053], [42, 1053]], hole: [[120, 770], [135, 770], [255, 978], [120, 978]] },
  { name: 'Middle wedge block', ft: 110, crop: PLAZA, ring: [[325, 695], [600, 695], [600, 775], [470, 775], [575, 980], [600, 980], [600, 1053], [520, 1053]] },
  { name: 'Courtyard block', ft: 110, crop: PLAZA, ring: [[652, 697], [895, 697], [895, 1053], [652, 1053]], hole: [[728, 772], [820, 772], [820, 980], [728, 980]] },
  { name: 'Festival Plaza block, west', ft: 90, crop: PLAZA, ring: [[23, 1147], [195, 1147], [195, 1385], [23, 1385], [23, 1320], [130, 1320], [130, 1212], [23, 1212]] },
  { name: 'Festival Plaza block, middle', ft: 90, crop: PLAZA, ring: [[243, 1147], [413, 1147], [413, 1212], [310, 1212], [310, 1320], [413, 1320], [413, 1385], [243, 1385]] },
  { name: 'Festival Plaza block, east', ft: 110, crop: PLAZA, ring: [[590, 1147], [892, 1147], [892, 1387], [718, 1387]], hole: [[722, 1222], [820, 1222], [820, 1303], [770, 1303]] },
];

const stadiumBlocks: Block[] = [
  { name: 'Block beside the Armory', ft: 110, crop: SOUTH, ring: [[65, 62], [180, 62], [443, 500], [66, 503]], hole: [[163, 185], [295, 410], [163, 410]] },
  { name: 'Block south of the stadium', ft: 110, crop: SOUTH, ring: [[415, 153], [533, 90], [790, 222], [875, 353], [620, 503]], hole: [[540, 212], [692, 285], [765, 336], [652, 402]] },
];

const riverfront: Block[] = [
  { name: 'Bridge corner block', ft: 130, crop: RIVER, ring: [[928, 183], [1128, 47], [1273, 292], [1207, 458]], hole: [[1045, 190], [1155, 112], [1222, 213], [1182, 332]] },
  { name: 'River edge block, north', ft: 130, crop: RIVER, ring: [[978, 655], [1132, 493], [1177, 537], [1090, 765]] },
  { name: 'River edge block, middle', ft: 130, crop: RIVER, ring: [[778, 855], [947, 685], [1077, 803], [980, 1048]], hole: [[883, 860], [928, 815], [990, 880], [955, 920]] },
  { name: 'River Street block, east', ft: 130, crop: RIVER, ring: [[540, 1007], [752, 882], [870, 1002], [618, 1155]], hole: [[602, 980], [688, 928], [748, 995], [640, 1052]] },
  { name: 'River edge block, south', ft: 130, crop: RIVER, ring: [[642, 1190], [903, 1037], [960, 1095], [892, 1282], [742, 1362]], hole: [[747, 1215], [885, 1140], [933, 1165], [890, 1280], [800, 1322]] },
  { name: 'Block west of garage G1', ft: 130, crop: RIVER, ring: [[358, 712], [478, 618], [675, 812], [480, 925]], hole: [[415, 790], [480, 722], [565, 818], [460, 875]] },
  { name: 'Independence Ave block', ft: 130, crop: RIVER, ring: [[22, 845], [248, 772], [385, 975], [180, 1108]], hole: [[138, 900], [228, 868], [278, 970], [200, 1008]] },
  { name: 'River Street block, west', ft: 130, crop: RIVER, ring: [[228, 1190], [430, 1077], [597, 1368], [322, 1368]], hole: [[332, 1215], [385, 1190], [455, 1295], [385, 1295]] },
  { name: 'South block', ft: 130, crop: RIVER, ring: [[385, 1458], [657, 1455], [737, 1600], [560, 1755]], hole: [[507, 1535], [590, 1535], [640, 1605], [580, 1660]] },
];

const townhouses: XY[][] = [
  [[290, 462], [392, 345], [430, 378], [328, 495]],
  [[165, 628], [252, 503], [297, 535], [208, 660]],
  [[125, 755], [155, 662], [202, 675], [175, 775]],
  [[88, 885], [95, 830], [196, 848], [185, 903]],
];
const kingman: Block[] = [
  { name: 'Oklahoma Ave block, north', ft: 90, crop: KING, ring: [[852, 112], [1122, 20], [1228, 122], [972, 385], [822, 240]], hole: [[925, 172], [1112, 118], [975, 270], [915, 213]] },
  { name: 'Middle block, north', ft: 110, crop: KING, ring: [[583, 443], [677, 347], [912, 447], [752, 612], [640, 498]], hole: [[697, 443], [770, 478], [693, 550], [640, 495]] },
  { name: 'Middle block, south', ft: 110, crop: KING, ring: [[447, 572], [552, 470], [722, 637], [620, 745], [510, 630]], hole: [[566, 572], [603, 525], [668, 585], [620, 632]] },
  { name: 'C St block', ft: 90, crop: KING, ring: [[322, 632], [400, 655], [552, 818], [462, 992], [233, 932]], hole: [[370, 748], [445, 825], [412, 890], [332, 870]] },
  ...townhouses.map((ring, i): Block => ({ name: `Townhouses ${i + 1}`, ft: 45, crop: KING, ring, use: 'residential' })),
  { name: 'Sportsplex', ft: 50, crop: NORTH, ring: [[272, 50], [740, 97], [722, 265], [308, 692], [77, 467], [250, 215]], use: 'civic' },
];

const retrieved = '2026-12-22';
const districts = [
  { id: 'rfk-plaza-district', name: 'RFK Campus: Plaza District', address: 'East Capitol St at 19th to 22nd St NE', blocks: plaza, program: { residentialUnits: 2200, hotelRooms: 700, retailSqFt: 150000 } },
  { id: 'rfk-riverfront-district', name: 'RFK Campus: Riverfront District', address: 'Independence Ave SE at the Anacostia River', blocks: riverfront, program: { residentialUnits: 3100, hotelRooms: 500, retailSqFt: 92000 } },
  { id: 'rfk-kingman-commons', name: 'RFK Campus: Kingman Commons', address: 'Oklahoma Ave NE, C St to Benning Rd', blocks: kingman, program: { residentialUnits: 1200, retailSqFt: 20000 } },
  { id: 'rfk-stadium-district', name: 'RFK Campus: Stadium District blocks', address: '22nd St SE at Independence Ave', blocks: stadiumBlocks, program: { retailSqFt: 25000 } },
];

for (const { id, name, address, blocks, program } of districts) {
  const file = `data/projects/${id}.json`;
  const previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const tallest = Math.max(...blocks.map((b) => b.ft));
  const masses = blocks.map((b) => ({
    name: b.name,
    footprint: { type: 'Polygon', coordinates: [close(b.crop, b.ring), ...(b.hole ? [close(b.crop, b.hole)] : [])] },
    baseM: 0,
    topM: metres(b.ft),
    use: b.use ?? 'mixed',
    roof: 'flat',
  }));
  const project = {
    id,
    jurisdiction: 'dc',
    batch: previous.batch ?? 21,
    draft: true,
    name,
    caseNumbers: ['PR26-0810'],
    address,
    neighborhood: 'RFK Campus',
    kind: 'new',
    status: 'proposed',
    statusHistory: [{ status: 'proposed', date: '2026-06-30', note: 'Master plan released in draft; no zoning or building designs yet' }],
    dates: {},
    program,
    heightFt: tallest,
    stories: Math.floor(tallest / 11),
    structures: blocks.map((b) => ({ name: b.name, heightFt: b.ft })),
    masses,
    demolition: masses.map((m) => ({ type: 'Polygon', coordinates: [m.footprint.coordinates[0]] })),
    groundElevationM: -26.7,
    sources: [
      { kind: 'other', title: 'RFK Campus Master Plan, DC Office of Planning (Figures 2.37 and 2.44)', url: 'https://dcgov.app.box.com/file/2483635681656?s=pu6kjd93amfpaw2uk1post9he0sys0zp', retrieved },
      { kind: 'other', title: 'DC Office of Planning: RFK Campus Master Plan page', url: 'https://planning.dc.gov/page/rfk-campus-master-plan-0', retrieved },
      { kind: 'news', title: 'UrbanTurf: where RFK and Hill East development stands (2026-12-08)', url: 'https://dc.urbanturf.com/articles/blog/plans_approved_shovels_pending_where_rfk_and_hill_east_development_stands/25250', retrieved },
    ],
    credits: {},
    extraction: {
      model: 'Claude Sonnet 5.6 (claude-sonnet-5-6)',
      extractedAt: retrieved,
      lowConfidenceFields: ['masses', 'heightFt', 'stories', 'groundElevationM'],
    },
    notes:
      'Master plan concept, not a building proposal. Footprints follow the illustrative plan and each block is drawn at ' +
      'the maximum height the plan allows, so real buildings will likely be smaller and more varied. Unit, hotel and ' +
      'retail figures are approximate district targets. The story count is estimated from the height.' +
      (id === 'rfk-kingman-commons'
        ? ' The 1,200 homes are a maximum. Townhouse and Sportsplex heights are assumed. The north garage is under RFK Stadium.'
        : ''),
  };
  writeFileSync(file, JSON.stringify(project, null, 2) + '\n');
  console.log(`${file}: ${masses.length} masses`);
}
