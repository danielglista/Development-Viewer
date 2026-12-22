# Arlington Development Viewer — Architecture & Technology Spec

**Status:** Draft v0.1 · **Last updated:** 2026-12-19

## 1. Purpose

A browser-based 3D map of Arlington, VA that shows what neighborhoods would look like if every approved and proposed development were built. Users fly over (or drop down into) photorealistic 3D imagery and toggle between **Today** and **Future**. In Future mode the existing buildings on each development site are cut out and replaced with models of the planned buildings.

This document covers the technology choices, system structure, data model and data pipeline. The user-facing behavior is in [FEATURE_SPEC.md](FEATURE_SPEC.md).

### Goals
- Runs entirely in a modern desktop browser with no install.
- Each planned building is at the right location and height, and close to the right shape (setbacks, step-backs).
- A non-artist can add a new project in under ~30 minutes, starting from a staff report PDF.
- Hosting is free and the base map stays within the free tier for hobby-level traffic.

### Non-goals (for now)
- Architectural detail (windows, balconies, materials) beyond optional facade images.
- By-right and small infill projects that don't go through site plan review.
- Native mobile apps. Mobile browsers should work, but they aren't a design target.
- Scraping Arlington County's website, which refuses scripted requests: the owner downloads its PDFs by hand. Other areas may use scripts where the source allows it (see [ALEXANDRIA.md](ALEXANDRIA.md)).
- Making money from the project.

## 2. System overview

```
┌──────────────────────── OFFLINE (owner's machine) ────────────────────────┐
│                                                                            │
│  Staff report PDFs ──► [1] Claude Code ──► data/projects/*.json            │
│  (downloaded by hand)     writes record     (source of truth)              │
│                           owner checks it                                  │
│                                                                            │
│                        [2] Build ── validates + merges ──► public/projects.json
│                             └─ (Phase 3) builds glTF models ──► public/models/*.glb
└────────────────────────────────────────────────────────────────────────────┘
                                        │  static deploy
                                        ▼
┌────────────────────────────── ONLINE (browser) ────────────────────────────┐
│  Viewer (Vite + TypeScript + CesiumJS)                                      │
│   ├─ Google Photorealistic 3D Tiles (streamed from Google, never stored)    │
│   ├─ Clipping polygons cut out the existing buildings on each site          │
│   ├─ Massing drawn from projects.json (Phase 1–2) or GLB models (Phase 3)   │
│   └─ UI: Today/Future toggle, filters, timeline, project cards, search      │
└─────────────────────────────────────────────────────────────────────────────┘
```

There is no backend server. The deployed site is static files plus API calls from the browser to Google.

## 3. Technology choices

| Concern | Choice | Notes / alternatives considered |
|---|---|---|
| Language | **TypeScript** everywhere (viewer, pipeline) | One language for the whole project; Node runs the build script. |
| Build tool | **Vite** | Fast dev server and static build. |
| 3D globe engine | **CesiumJS** | Native 3D Tiles support, `createGooglePhotorealistic3DTileset()`, **clipping polygons** (`ClippingPolygonCollection`), first-person cameras, shadows and sun position. *Rejected:* Google Maps JS 3D (can't hide existing buildings); three.js + `3d-tiles-renderer` (we'd have to rebuild globe navigation ourselves). |
| Base imagery | **Google Map Tiles API — Photorealistic 3D Tiles** | Billed per root tileset request (one per session of up to 3 hours). 1,000 free per month, then about $6 per 1,000 (check current pricing). |
| Fallback / dev base map | Cesium World Terrain or ellipsoid + **OSM Buildings** or plain extrusions | Used in dev mode and when the quota is used up, so it doesn't spend Google quota. Cesium ion services need a free ion token (non-commercial use is fine). |
| Address search | **Google Geocoding API** (separate SKU and free allowance) *or* Nominatim | Results restricted to the Arlington bounding box. Nominatim's usage policy requires debouncing and attribution. Pick one in implementation. |
| Adding projects | **Claude Code**, following [ADDING_A_PROJECT.md](ADDING_A_PROJECT.md) | No extraction script, editor or API key. *Deferred:* a Claude API script and a drag-the-corners editor, worth it only if there are many more projects or other contributors. |
| Polygon math | **@turf/turf** | Area, centroid, buffering clip polygons, checking that a footprint sits inside its parcel. |
| glTF building (Phase 3) | **@gltf-transform/core** + **earcut** | Extrude footprints into meshes, add facade textures, write `.glb`. Node only; no Blender required. |
| Schema validation | **zod** | One schema shared by the viewer and the build step. |
| Hosting | **Cloudflare Pages** (or GitHub Pages) | Free static hosting. The Google API key is restricted by HTTP referrer to the production domain. |
| Version control | git + GitHub | PDFs are **not** committed (too large); only their metadata and source URLs are. |

## 4. Repository layout

```
/docs                    specs (this file, FEATURE_SPEC.md)
/src
  /viewer                viewer app (index.html entry)
  /shared                zod schema
/pipeline
  build.ts               validate + merge → public/projects.json (+ GLBs in Phase 3)
  tiles.ts               building footprints → public/tiles, public/site-buildings.json; skipped when nothing changed
  elevation.ts           ground elevation for the draft scripts; answers saved in data/cache/elevation.json
/data
  /pdfs                  local staff reports (gitignored)
  /projects              reviewed source-of-truth JSON, one file per project
/public
  projects.json          generated; what the viewer loads
  /tiles                 generated 3D Tiles of existing buildings, for the fallback base map
  site-buildings.json    generated; existing buildings on project sites, hidden and shown by the filters
  /models                generated GLBs (Phase 3)
  /images                licensed or credited thumbnails, if any
```

## 5. Data model

There is one JSON file per project in `data/projects/`. The zod schema in `src/shared/schema.ts` is the definitive version; this is an outline:

```ts
Project {
  id: string                    // slug, e.g. "ballston-quarter-phase-2"
  name: string
  caseNumbers: string[]         // county site plan numbers, e.g. "SP-123"
  address: string
  neighborhood: string          // e.g. "Ballston", "Rosslyn", "Crystal City"
  status: "proposed" | "approved" | "under_construction" | "complete" | "expired"
  statusHistory: { status, date, note? }[]
  dates: { filed?, approved?, constructionStart?, expectedCompletion? }  // ISO dates; year-only OK
  program: {                    // as stated in the staff report
    residentialUnits?, officeSqFt?, retailSqFt?, hotelRooms?, parkingSpaces?, totalGfaSqFt?
  }
  heightFt: number              // maximum height as stated
  stories: number
  masses: Mass[]                // one or more volumes (podium, tower, wings)
  demolition: Polygon[]         // areas to cut out of the Google mesh (usually the parcel or site)
  groundElevationM: number      // WGS84 ellipsoidal height of grade at the site (see §7)
  phase?: { group: string, index: number }   // for multi-phase plans
  sources: { kind: "staff_report" | "rendering" | "news" | "other",
             title, url, localFile?, retrieved: date, pages?: string }[]
  credits: { architect?, developer?, imageCredit? }
  extraction: { model, extractedAt, reviewedAt?, reviewer?, lowConfidenceFields: string[] }
  notes?: string
}

Mass {
  name: string                  // "podium", "tower A"
  footprint: Polygon            // GeoJSON lon/lat (WGS84)
  baseM: number                 // height above grade where this mass starts
  topM: number                  // height above grade where it ends
  use?: "residential" | "office" | "retail" | "hotel" | "mixed" | "parking" | "civic"
  roof?: "flat" | "mechanical_penthouse"     // penthouse = smaller box on top (Phase 2)
  facadeTexture?: string        // Phase 3: path to an image in /public/images
}
```

**Conventions**
- Store heights in meters relative to grade. Keep the original feet values from the report too (`heightFt`) so they can be audited.
- Coordinates are GeoJSON `[lon, lat]` in WGS84.
- A step-back is two masses stacked on top of each other: a podium with `baseM 0, topM 18`, then a tower with `baseM 18, topM 70`.

## 6. Pipeline

### 6.1 Add a project
The owner downloads a staff report into `data/pdfs/`, and Claude Code writes `data/projects/<id>.json` from it: facts from the county documents, footprints placed inside county parcel outlines. The owner checks the facts and the result in the viewer before the record is marked reviewed. The steps are in [ADDING_A_PROJECT.md](ADDING_A_PROJECT.md).

For Alexandria, scripts will find the cases and fetch the PDFs, and records are labeled as drafts until reviewed. This is planned, not built: see [ALEXANDRIA.md](ALEXANDRIA.md).

### 6.2 Build — `pipeline/build.ts`
- Validates every project against the schema and checks geometry: footprints are valid polygons inside or near the demolition area, and heights are in range. The checked numbers must match the report: if the tallest mass's `topM` differs from `heightFt` by more than 5%, it fails with a warning.
- Merges everything into `public/projects.json` for the viewer.
- Phase 3: builds one `.glb` per project from its masses and facade textures.

## 7. Coordinates and heights (high-risk area)

- Google 3D Tiles and Cesium use **WGS84 ellipsoidal heights**. In Arlington the geoid sits about **32 m below** the ellipsoid. A building placed using sea-level heights would sink about 32 m into the ground.
- **Approach:** store heights relative to grade, and store the ellipsoidal grade height once per project (`groundElevationM`). It is the USGS ground elevation (NAVD88) on the street beside the site plus the NOAA GEOID18 height, which is about -32 m in Ballston.
- If a building floats or sinks on the Google tiles, compare with `scene.sampleHeightMostDetailed` at points **just outside** the footprint. Sampling inside it would hit the roof of the building being demolished.
- In the viewer, each mass becomes a polygon whose bottom and top are set from `groundElevationM` plus `baseM` and `topM` (Phase 1–2), or a GLB placed at an east-north-up frame on the footprint centroid (Phase 3).

## 8. Viewer rendering approach

- **Phases 1–2:** draw masses at runtime as Cesium extruded polygon primitives, read straight from `projects.json`. No model files and no build tooling for geometry. Batch them by status color for speed.
- **Phase 3:** load GLBs with `Cesium.Model.fromGltfAsync` for projects that have them; otherwise fall back to the extrusions.
- **Clipping:** in Future mode, put every visible project's `demolition` polygons into a `ClippingPolygonCollection` on the Google tileset. Toggling to Today clears it. If performance drops, limit clipping to projects near the camera.
- **Existing buildings (fallback base map):** about 400,000 across the three areas, far too many to extrude in the browser, so `pipeline/tiles.ts` prebuilds them as 3D Tiles: ~1 km cells, each with three detail levels (large, medium, small buildings). Projects never wait for them. Multisampling is off on this map (FXAA instead) because it halved the frame rate on integrated graphics.
- **Shadows and lighting (later):** Cesium `shadows` plus `JulianDate` time of day, to show how much sun streets lose.

## 9. Cost and quota controls

| Control | Detail |
|---|---|
| Dev mode | `VITE_BASEMAP=dev` uses the fallback base map. It's the default in `npm run dev`; Google tiles are opt-in with `npm run dev:google`. |
| Hard cap | Lower the Map Tiles API quota for *3D Tiles root requests per day* in the Cloud Console (target about 30 a day for the free tier). |
| Key restrictions | Browser key restricted by HTTP referrer (production domain + localhost) and to the Map Tiles and Geocoding APIs only. |
| Budget alert | A Cloud Billing alert at $5. Alerts only notify; they don't stop spending. |
| Quota exhausted | When the root request fails, show a notice and switch to the fallback base map (see FEATURE_SPEC). |
| Session reuse | One Cesium viewer per page load. Don't rebuild the tileset on route or mode changes. |

## 10. Licensing and attribution

- Show Google's logo and data credits the way Cesium and Google require. Never cache, download or modify the tile files themselves. Cutting holes at render time with clipping polygons doesn't change the stored data.
- Massing models are our own work, built from facts in public documents.
- Each project card links to its source report. Any official rendering shown is credited to its architect or applicant, shown at thumbnail size and removed on request.
- Arlington GIS data: follow the county's open data terms and credit the county.

## 11. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Height or position errors (geoid, footprints placed by eye) | Buildings float, sink or drift | §7 elevation method; visual check in the viewer |
| Clipping cuts too much or too little | Gaps in the street, or old buildings poking through | Buffered parcel default; adjusted by hand if needed |
| Google pricing or terms change | Cost or loss of the base map | Fallback base map already built for dev mode |
| Staff report formats vary | Values missed or misread | Low-confidence fields recorded; page citations; a person checks every project |
| Projects change after approval (amendments, deferrals) | Out-of-date map | `statusHistory`, "last verified" date on cards, a recheck list sorted by age |
| Ground-level views look poor (melted photogrammetry) | Street-level mode disappoints | Set expectations in the UI; consider Street View photo compositing later |
| Many clipping polygons slow down rendering | Low frame rate | Clip only nearby projects; measure early |

## 12. Phases

1. **Proof of concept:** viewer with Google tiles, 3–5 hand-written project JSONs in one neighborhood, clipping, the Today/Future toggle, extruded masses.
2. **Coverage:** add projects with the written process; cover one full neighborhood, then decide whether going county-wide needs more tooling.
3. **Fidelity:** GLB builder, mechanical penthouses, facade textures, shadows and time of day.
4. **Extras:** Street View before/after composites, phase timelines.
5. **Expansion:** other DC-area jurisdictions, starting with [Alexandria](ALEXANDRIA.md), and a monthly status check. This doesn't wait for phases 3 and 4.

## 13. Open questions
- Which neighborhood is the proof of concept? (Ballston and Rosslyn have the most site plan activity.)
- Should "proposed" include projects mentioned only in news coverage or early conversations with the county, or only formally filed site plans?
- Geocoding provider: Google or Nominatim.
