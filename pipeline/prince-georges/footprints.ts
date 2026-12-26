// Existing buildings inside the Beltway and north to College Park and New Carrollton, plus Largo and Oxon Hill, from the
// county's 2023 building layer, which has a height in feet for nearly every building. The whole county is over 400,000
// buildings, so widen or add a box in BOXES when a project falls outside them. Boxes must not overlap.
const LAYER = 'https://gis.pgatlas.com/pgatlas/rest/services/Administrative/MapServer/2/query';
const BOXES = [
  '-77.02,38.795,-76.82,39.02',
  '-76.885,38.665,-76.855,38.695', // Brandywine
  '-76.89,38.71,-76.87,38.73', // Brandywine, north
  '-76.75,38.815,-76.725,38.835', // Upper Marlboro
  '-76.72,38.95,-76.695,38.975', // Melford
];

type Feature = { attributes: Record<string, number | string | null>; geometry?: { rings: number[][][] } };

async function get(params: Record<string, string>) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`${LAYER}?${new URLSearchParams({ f: 'json', ...params })}`);
      const body: any = await response.json();
      if (body.error) throw new Error(JSON.stringify(body.error));
      return body;
    } catch (error) {
      if (attempt === 4) throw error;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

export async function loadPrinceGeorgesFootprints(): Promise<Feature[]> {
  const buildings: Feature[] = [];
  for (const box of BOXES) {
    let offset = 0;
    for (;;) {
      const body = await get({
        where: '1=1', geometry: box, geometryType: 'esriGeometryEnvelope', inSR: '4326', outSR: '4326', outFields: 'HEIGHT',
        orderByFields: 'OBJECTID', resultOffset: String(offset), resultRecordCount: '1000', geometryPrecision: '6',
        maxAllowableOffset: '0.000003',
      });
      buildings.push(...body.features);
      offset += body.features.length;
      process.stdout.write(`\rprince-georges: ${buildings.length}`);
      if (!body.features.length || !body.exceededTransferLimit) break;
    }
  }
  console.log();
  return buildings;
}
