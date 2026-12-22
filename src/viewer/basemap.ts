// Two base maps: Google photorealistic tiles (opt-in) or a keyless fallback built from
// OpenStreetMap imagery and each area's buildings (heights estimated; see pipeline/tiles.ts).
import * as Cesium from 'cesium';
import type { Project, Polygon } from '../shared/schema.ts';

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

// The buildings on project sites, by project id, written by pipeline/tiles.ts.
interface Footprint {
  height: number; // metres
  ring: [number, number][]; // [lon, lat]
}

function extrude(features: Footprint[]): Cesium.Primitive {
  const color = Cesium.ColorGeometryInstanceAttribute.fromColor(Cesium.Color.fromCssColorString('#c9ced4'));
  return new Cesium.Primitive({
    geometryInstances: features.map(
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
    ),
    appearance: new Cesium.PerInstanceColorAppearance({ translucent: false, closed: true }),
  });
}

/** Returns at once; the existing buildings stream in afterwards, so they never hold up the projects. */
export function fallbackBasemap(viewer: Cesium.Viewer, onError: (message: string) => void): Basemap {
  // Multisampling halves the frame rate on integrated graphics once tiles are drawn; FXAA smooths edges for far less.
  viewer.scene.msaaSamples = 1;
  viewer.scene.postProcessStages.fxaa.enabled = true;

  let cleared = new Set<string>();
  const sitePrimitives = new Map<string, Cesium.Primitive>();
  const update = () => {
    for (const [id, primitive] of sitePrimitives) primitive.show = !cleared.has(id);
  };

  async function loadTiles() {
    const tileset = await Cesium.Cesium3DTileset.fromUrl('/tiles/tileset.json', { maximumScreenSpaceError: 8 });
    viewer.scene.primitives.add(tileset);
  }
  async function loadSites() {
    const response = await fetch('/site-buildings.json');
    if (!response.ok) throw new Error('site-buildings.json is missing.');
    const sites: Record<string, Footprint[]> = await response.json();
    for (const [id, features] of Object.entries(sites)) {
      sitePrimitives.set(id, viewer.scene.primitives.add(extrude(features)));
    }
    update();
  }
  Promise.all([loadTiles(), loadSites()]).catch((error) => {
    console.error(error);
    onError('Existing buildings could not be loaded. Run "npm run data".');
  });

  return {
    groundFor: () => 0,
    clear(projects) {
      cleared = new Set(projects.map((p) => p.id));
      update();
    },
  };
}
