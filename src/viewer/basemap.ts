// Two base maps: Google photorealistic tiles (opt-in) or a keyless fallback built from
// OpenStreetMap imagery and each area's building polygons (heights estimated).
import * as Cesium from 'cesium';
import * as turf from '@turf/turf';
import type { Project, Polygon } from '../shared/schema.ts';
import { AREAS } from '../shared/areas.ts';

export interface Basemap {
  /** Height that "grade" sits at on this base map. */
  groundFor(project: Project): number;
  /** Remove the existing buildings on these sites; show all others. */
  clear(projects: Project[]): void;
}

const toPositions = (polygon: Polygon) =>
  polygon.coordinates[0].map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat));

export async function googleBasemap(viewer: Cesium.Viewer, key: string): Promise<Basemap> {
  const tileset = await Cesium.createGooglePhotorealistic3DTileset({ key, onlyUsingWithGoogleGeocoder: true });
  viewer.scene.primitives.add(tileset);
  viewer.scene.globe.show = false;
  const clipping = new Cesium.ClippingPolygonCollection();
  tileset.clippingPolygons = clipping;

  // Clipping removes the ground along with the building and the globe is hidden, so a
  // cleared site would show as a black hole. Fill each one with a flat slab, top just
  // below grade, deep enough to close the sides where the surrounding ground is lower.
  let pads: Cesium.Entity[] = [];

  return {
    groundFor: (p) => p.groundElevationM,
    clear(projects) {
      clipping.removeAll();
      for (const pad of pads) viewer.entities.remove(pad);
      pads = [];
      for (const p of projects) {
        for (const d of p.demolition) {
          const positions = toPositions(d);
          clipping.add(new Cesium.ClippingPolygon({ positions }));
          pads.push(
            viewer.entities.add({
              polygon: {
                hierarchy: new Cesium.PolygonHierarchy(positions),
                height: p.groundElevationM - 0.2,
                extrudedHeight: p.groundElevationM - 8,
                material: Cesium.Color.fromCssColorString('#8b8a82'),
              },
            }),
          );
        }
      }
    },
  };
}

// Footprints for every area, downloaded by `npm run data:buildings` (see pipeline/buildings.ts).
interface Footprint {
  height: number; // metres
  ring: [number, number][]; // [lon, lat]
}

async function loadArea(area: string): Promise<Footprint[]> {
  const response = await fetch(`/buildings-${area}.json`);
  if (!response.ok) throw new Error(`buildings-${area}.json is missing. Run "npm run data:buildings".`);
  const data: { scale: number; heights: number[]; rings: number[][] } = await response.json();
  return data.rings.map((deltas, i) => {
    const ring: [number, number][] = [];
    let x = 0;
    let y = 0;
    for (let j = 0; j < deltas.length; j += 2) {
      x += deltas[j];
      y += deltas[j + 1];
      ring.push([x / data.scale, y / data.scale]);
    }
    return { height: data.heights[i] * 0.3048, ring };
  });
}

async function loadBuildings(): Promise<Footprint[]> {
  return (await Promise.all(Object.keys(AREAS).map(loadArea))).flat();
}

const CHUNK = 6000;

function extrude(features: Footprint[]): Cesium.Primitive[] {
  const color = Cesium.ColorGeometryInstanceAttribute.fromColor(Cesium.Color.fromCssColorString('#c9ced4'));
  const primitives: Cesium.Primitive[] = [];
  for (let start = 0; start < features.length; start += CHUNK) {
    const instances = features.slice(start, start + CHUNK).map(
      (f) =>
        new Cesium.GeometryInstance({
          geometry: new Cesium.PolygonGeometry({
            polygonHierarchy: new Cesium.PolygonHierarchy(
              f.ring.map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
            ),
            height: 0,
            extrudedHeight: f.height,
            vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
          }),
          attributes: { color },
        }),
    );
    primitives.push(
      new Cesium.Primitive({
        geometryInstances: instances,
        appearance: new Cesium.PerInstanceColorAppearance({ translucent: false, closed: true }),
      }),
    );
  }
  return primitives;
}

export async function fallbackBasemap(
  viewer: Cesium.Viewer,
  projects: Project[],
  onError: (message: string) => void,
): Promise<Basemap> {
  let buildings: Footprint[] = [];
  try {
    buildings = await loadBuildings();
  } catch (error) {
    console.error(error);
    onError('Existing buildings could not be loaded. Run "npm run data:buildings".');
  }

  // Cheap bounding-box test first; the exact polygon test only runs for buildings near a site.
  const sites = projects.map((p) => ({
    project: p,
    boxes: p.demolition.map((d) => ({ d, box: turf.bbox(d) })),
  }));
  const onSite = new Map<string, Footprint[]>(projects.map((p) => [p.id, []]));
  const rest: Footprint[] = [];
  for (const building of buildings) {
    let lon = 0;
    let lat = 0;
    for (const [x, y] of building.ring) {
      lon += x;
      lat += y;
    }
    const center: [number, number] = [lon / building.ring.length, lat / building.ring.length];
    const site = sites.find((s) =>
      s.boxes.some(
        ({ d, box }) =>
          center[0] >= box[0] &&
          center[0] <= box[2] &&
          center[1] >= box[1] &&
          center[1] <= box[3] &&
          turf.booleanPointInPolygon(center, d),
      ),
    );
    (site ? onSite.get(site.project.id)! : rest).push(building);
  }
  for (const primitive of extrude(rest)) viewer.scene.primitives.add(primitive);
  const sitePrimitives = new Map<string, Cesium.Primitive[]>();
  for (const [id, features] of onSite) {
    if (features.length) sitePrimitives.set(id, extrude(features).map((p) => viewer.scene.primitives.add(p)));
  }

  return {
    groundFor: () => 0,
    clear(cleared) {
      const ids = new Set(cleared.map((p) => p.id));
      for (const [id, primitives] of sitePrimitives) for (const p of primitives) p.show = !ids.has(id);
    },
  };
}
