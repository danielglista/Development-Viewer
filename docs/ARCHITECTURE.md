# Arlington Development Viewer — Architecture & Technology Spec

**Status:** Draft v0.1 · **Last updated:** 2026-12-12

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
- Automatically scraping county websites. The owner downloads PDFs by hand.
- Making money from the project.

## 2. System overview

```
┌──────────────────────── OFFLINE (owner's machine) ────────────────────────┐
│                                                                            │
│  Staff report PDFs ──► [1] Extract ──► draft JSON ──► [2] Review Editor ──►│──► data/projects/*.json
│  (downloaded by hand)   (Claude API)   (per project)   (browser, dev only) │        (source of truth)
│                                                                            │
│                         [3] Build ── validates + merges ──► public/projects.json
│                              └─ (Phase 3) builds glTF models ──► public/models/*.glb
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
| Language | **TypeScript** everywhere (viewer, editor, pipeline) | One language for the whole project; Node runs the pipeline scripts. |
| Build tool | **Vite** | Fast dev server; multi-page build gives the viewer and editor separate entry points. A Vite middleware plugin lets the editor save files. |
| 3D globe engine | **CesiumJS** | Native 3D Tiles support, `createGooglePhotorealistic3DTileset()`, **clipping polygons** (`ClippingPolygonCollection`), first-person cameras, shadows and sun position. *Rejected:* Google Maps JS 3D (can't hide existing buildings); three.js + `3d-tiles-renderer` (we'd have to rebuild globe navigation ourselves). |
| Base imagery | **Google Map Tiles API — Photorealistic 3D Tiles** | Billed per root tileset request (one per session of up to 3 hours). 1,000 free per month, then about $6 per 1,000 (check current pricing). |
| Fallback / dev base map | Cesium World Terrain or ellipsoid + **OSM Buildings** or plain extrusions | Used in dev mode and when the quota is used up, so it doesn't spend Google quota. Cesium ion services need a free ion token (non-commercial use is fine). |
| Address search | **Google Geocoding API** (separate SKU and free allowance) *or* Nominatim | Results restricted to the Arlington bounding box. Nominatim's usage policy requires debouncing and attribution. Pick one in implementation. |
| PDF extraction | **Claude API** (`@anthropic-ai/sdk`, model `claude-opus-5-5`) | PDF document input plus structured outputs (`output_config.format`) for schema-valid JSON. Adaptive thinking, `effort: "high"`. Optionally the Batch API (50% off) for bulk runs. |
| Polygon math | **@turf/turf** | Area, centroid, buffering clip polygons, checking that a footprint sits inside its parcel. |
| glTF building (Phase 3) | **@gltf-transform/core** + **earcut** | Extrude footprints into meshes, add facade textures, write `.glb`. Node only; no Blender required. |
| Schema validation | **zod** | One schema shared by the extraction output, editor and build step. Also generates the JSON Schema for Claude's structured output. |
| Hosting | **Cloudflare Pages** (or GitHub Pages) | Free static hosting. The Google API key is restricted by HTTP referrer to the production domain. |
| Version control | git + GitHub | PDFs are **not** committed (too large); only their metadata and source URLs are. |

## 4. Repository layout

```
/docs                    specs (this file, FEATURE_SPEC.md)
/src
  /viewer                viewer app (index.html entry)
  /editor                review editor (editor.html entry; dev server only, never deployed)
  /shared                zod schemas, geometry helpers, Cesium setup used by both
/pipeline
  extract.ts             PDF → draft project JSON (Claude API)
  build.ts               validate + merge → public/projects.json (+ GLBs in Phase 3)
  prompts/               extraction prompt text
/data
  /pdfs                  local staff reports (gitignored)
  /drafts                raw extraction output, one file per project
  /projects              reviewed source-of-truth JSON, one file per project
  /gis                   cached Arlington GIS layers (parcels, footprints) as GeoJSON
/public
  projects.json          generated; what the viewer loads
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
  status: "proposed" | "approved" | "under_construction" | "complete"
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

### 6.1 Ingest (manual)
The owner downloads staff reports from the County Board agenda or site plan pages into `data/pdfs/`, named `<case>_<yyyy-mm>_<doc>.pdf`. They write down each source URL and download date in `data/pdfs/index.csv`.

### 6.2 Extract — `pipeline/extract.ts <pdf> [--project <id>]`
- Sends the PDF to Claude as a `document` block, with an extraction prompt and a JSON schema generated from zod (structured outputs).
- What it pulls out: name, case numbers, address, status, dates, program numbers, height and stories, a list of masses described in words (e.g. "7-story podium, 22-story tower set back 15 ft from N. Glebe Rd"), setbacks, step-backs, architect, developer, the page numbers each value came from, and a confidence flag for each field.
- **It does not try to produce coordinates.** Site plan drawings aren't georeferenced, so placing the footprint is the editor's job.
- Output goes to `data/drafts/<id>.json`.
- **Limits:** requests are capped at 32 MB and 600 pages. Bigger reports are uploaded with the Files API, or split so only the narrative and key drawing pages are sent.
- **Cost estimate:** a 100–150 page report is roughly 150–400k input tokens, so about $1–2 per report on Opus 5.5 ($4 per million input tokens), or half that with the Batch API. To be confirmed by measuring the first few reports.
- **Auth:** run `ant auth login` once, or set `ANTHROPIC_API_KEY`. Keys are never committed.

### 6.3 Review editor (dev-only browser tool)
- Opens a draft next to a Cesium map centered on the address, with Arlington parcel and building-footprint layers on top.
- The owner traces each mass footprint by clicking corners. Snapping to parcel edges is optional. They set base and top height for each mass, then draw or accept the demolition polygon (by default the parcel, buffered 1 m).
- The owner can open the PDF next to the map at the cited page, to check values flagged as low confidence.
- Saving writes `data/projects/<id>.json` through a Vite dev-server endpoint and fills in `extraction.reviewedAt`.
- Grade elevation is computed when you save (see §7).

### 6.4 Build — `pipeline/build.ts`
- Validates every project against the schema and checks geometry: footprints are valid polygons inside or near the demolition area, and heights are in range. The checked numbers must match the report: if the tallest mass's `topM` differs from `heightFt` by more than 5%, it fails with a warning.
- Merges everything into `public/projects.json` for the viewer.
- Phase 3: builds one `.glb` per project from its masses and facade textures.

## 7. Coordinates and heights (high-risk area)

- Google 3D Tiles and Cesium use **WGS84 ellipsoidal heights**. In Arlington the geoid sits about **33 m below** the ellipsoid. A building placed using sea-level heights would sink about 33 m into the ground.
- **Approach:** store heights relative to grade, and store the ellipsoidal grade height once per project (`groundElevationM`). The editor samples it with `scene.sampleHeightMostDetailed` on the Google tileset at several points **just outside** the footprint, on sidewalk or street, and takes the median. Sampling inside the footprint would hit the roof of the building being demolished.
- A fallback that doesn't depend on Google: the county or state LiDAR ground model (NAVD88) plus a geoid conversion. Use it if the sampled values look noisy.
- In the viewer, each mass becomes a polygon whose bottom and top are set from `groundElevationM` plus `baseM` and `topM` (Phase 1–2), or a GLB placed at an east-north-up frame on the footprint centroid (Phase 3).

## 8. Viewer rendering approach

- **Phases 1–2:** draw masses at runtime as Cesium extruded polygon primitives, read straight from `projects.json`. No model files and no build tooling for geometry. Batch them by status color for speed.
- **Phase 3:** load GLBs with `Cesium.Model.fromGltfAsync` for projects that have them; otherwise fall back to the extrusions.
- **Clipping:** in Future mode, put every visible project's `demolition` polygons into a `ClippingPolygonCollection` on the Google tileset. Toggling to Today clears it. If performance drops, limit clipping to projects near the camera.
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
| Height or position errors (geoid, sampling the roof of the old building) | Buildings float, sink or drift | §7 sampling approach; visual QA checklist in the editor |
| Clipping cuts too much or too little | Gaps in the street, or old buildings poking through | Buffered parcel default; adjustable in the editor |
| Google pricing or terms change | Cost or loss of the base map | Fallback base map already built for dev mode |
| Staff report formats vary | Extraction misses values | Per-field confidence and page citations; a person reviews every project |
| Projects change after approval (amendments, deferrals) | Out-of-date map | `statusHistory`, "last verified" date on cards, a recheck list sorted by age |
| Ground-level views look poor (melted photogrammetry) | Street-level mode disappoints | Set expectations in the UI; consider Street View photo compositing later |
| Many clipping polygons slow down rendering | Low frame rate | Clip only nearby projects; measure early |

## 12. Phases

1. **Proof of concept:** viewer with Google tiles, 3–5 hand-written project JSONs in one neighborhood, clipping, the Today/Future toggle, extruded masses.
2. **Pipeline:** extract script, review editor, build step; cover one full neighborhood, then the county.
3. **Fidelity:** GLB builder, mechanical penthouses, facade textures, shadows and time of day.
4. **Extras:** Street View before/after composites, phase timelines.

## 13. Open questions
- Which neighborhood is the proof of concept? (Ballston and Rosslyn have the most site plan activity.)
- Should "proposed" include projects mentioned only in news coverage or early conversations with the county, or only formally filed site plans?
- Geocoding provider: Google or Nominatim.
- Should the editor be good enough to share with other contributors later, or stay a single-user tool?
