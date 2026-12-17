// Two base maps: Google photorealistic tiles (opt-in) or a keyless fallback built from
// OpenStreetMap imagery and Arlington County building-height polygons.
import * as Cesium from 'cesium';
import * as turf from '@turf/turf';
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

const BUILDINGS =
  'https://arlgis.arlingtonva.us/arcgis/rest/services/Open_Data/od_Building_Height_Polygons/MapServer/0/query';
// Ballston to Rosslyn along the Wilson/Clarendon corridor (west, south, east, north).
const CORRIDOR_BBOX = '-77.1235,38.8735,-77.0640,38.9025';

type Footprint = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon, { Est_Building_Height_ft: number | null }>;

async function fetchBuildings(): Promise<Footprint[]> {
  const all: Footprint[] = [];
  for (let offset = 0; ; ) {
    const query = new URLSearchParams({
      geometry: CORRIDOR_BBOX,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      outSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      where: '1=1',
      outFields: 'Est_Building_Height_ft',
      orderByFields: 'OBJECTID',
      resultOffset: String(offset),
      f: 'geojson',
    });
    const response = await fetch(`${BUILDINGS}?${query}`);
    if (!response.ok) throw new Error(`County building service returned ${response.status}`);
    const page = await response.json();
    if (!page.features) throw new Error('County building service returned no features');
    all.push(...page.features);
    offset += page.features.length;
    const more = page.exceededTransferLimit ?? page.properties?.exceededTransferLimit;
    if (!more || page.features.length === 0) return all;
  }
}

function extrude(features: Footprint[]): Cesium.Primitive {
  const instances = features.flatMap((f) => {
    const height = (f.properties.Est_Building_Height_ft ?? 0) * 0.3048;
    if (height < 2) return [];
    const polygons = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    return polygons.map(
      (rings) =>
        new Cesium.GeometryInstance({
          geometry: new Cesium.PolygonGeometry({
            polygonHierarchy: new Cesium.PolygonHierarchy(
              rings[0].map(([lon, lat]) => Cesium.Cartesian3.fromDegrees(lon, lat)),
            ),
            height: 0,
            extrudedHeight: height,
            vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
          }),
          attributes: {
            color: Cesium.ColorGeometryInstanceAttribute.fromColor(Cesium.Color.fromCssColorString('#c9ced4')),
          },
        }),
    );
  });
  return new Cesium.Primitive({
    geometryInstances: instances,
    appearance: new Cesium.PerInstanceColorAppearance({ translucent: false, closed: true }),
  });
}

export async function fallbackBasemap(
  viewer: Cesium.Viewer,
  projects: Project[],
  onError: (message: string) => void,
): Promise<Basemap> {
  let buildings: Footprint[] = [];
  try {
    buildings = await fetchBuildings();
  } catch (error) {
    console.error(error);
    onError('Existing buildings could not be loaded from Arlington County GIS.');
  }

  const onSite = new Map<string, Footprint[]>(projects.map((p) => [p.id, []]));
  const rest: Footprint[] = [];
  for (const building of buildings) {
    const center = turf.centroid(building);
    const site = projects.find((p) => p.demolition.some((d) => turf.booleanPointInPolygon(center, d)));
    (site ? onSite.get(site.id)! : rest).push(building);
  }
  if (rest.length) viewer.scene.primitives.add(extrude(rest));
  const sitePrimitives = new Map<string, Cesium.Primitive>();
  for (const [id, features] of onSite) {
    if (features.length) sitePrimitives.set(id, viewer.scene.primitives.add(extrude(features)));
  }

  return {
    groundFor: () => 0,
    clear(cleared) {
      const ids = new Set(cleared.map((p) => p.id));
      for (const [id, primitive] of sitePrimitives) primitive.show = !ids.has(id);
    },
  };
}
