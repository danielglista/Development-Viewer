# Arlington Development Viewer — Feature Spec: "Future Arlington" 3D Viewer

**Status:** Draft v0.1 · **Last updated:** 2026-12-12
**Related:** [ARCHITECTURE.md](ARCHITECTURE.md)

## 1. Summary

A full-screen 3D map of Arlington built on photorealistic imagery. You switch between **Today** (the real city) and **Future** (planned buildings shown in place of what's there now), browse and filter projects, and get close enough to a neighborhood to see how it would feel.

## 2. Who it's for and why

| User | Wants to |
|---|---|
| **Curious resident** | Type their address and see what's planned within a few blocks. |
| **Development follower** (the owner, local bloggers) | Browse every project by status and timeline, open the staff report, compare heights. |
| **Prospective buyer or renter** | See how a block will change over the next 5 years. |

**Core scenarios**
1. *"What's going up near me?"* Search an address → camera flies there → Future mode shows nearby projects → click one for details.
2. *"How tall is it really?"* Pick a project → drop to street level next to it → look up.
3. *"Show me Ballston in 2030."* Filter to approved and under construction → drag the timeline to 2030.

## 3. Scope

| Feature | MVP (Phase 1–2) | Later |
|---|---|---|
| Photorealistic 3D base map with standard navigation | ✅ | |
| Today / Future toggle with site cut-outs | ✅ | Split-screen swipe compare |
| Project massing, colored by status | ✅ | Facade textures, penthouses (Phase 3) |
| Project list and filters (status, neighborhood) | ✅ | Filters by use and height |
| Project detail card | ✅ | Image gallery |
| Address search | ✅ | |
| Shareable URL (camera, mode, selection) | ✅ | |
| Timeline slider (expected completion year) | ✅ | Animated playback |
| Street-level mode | ✅ (basic) | Street View before/after photo composites |
| Shadows / time of day | | ✅ |
| Fallback base map when the quota is used up | ✅ | |

## 4. Layout

```
┌───────────────────────────────────────────────────────────────────────┐
│ [≡] Future Arlington   [ Search address…        ]   ( Today | Future ) │  ← top bar
├──────────────┬────────────────────────────────────────────────────────┤
│ FILTERS      │                                                        │
│ ☑ Proposed   │                                                        │
│ ☑ Approved   │                 3D MAP (full bleed)                    │
│ ☑ Under cons.│                                                        │
│ Neighborhood▾│                                      ┌───────────────┐ │
│──────────────│                                      │ PROJECT CARD  │ │
│ PROJECTS (42)│                                      │ (on select)   │ │
│ • Name  22fl │                                      └───────────────┘ │
│ • Name  12fl │                                                        │
│   …          │  [👁 Street level]  [⌂ Reset view]   Legend: ■ ■ ■     │
├──────────────┴────────────────────────────────────────────────────────┤
│ Timeline:  Today ──●───────────────────────── 2035   (built by: 2028) │
└───────────────────────────────────────────────────────────────────────┘
```

- The left panel can be collapsed. On narrow screens (under 768 px) it becomes a bottom sheet.
- The project card is a right-side panel on desktop and a bottom sheet on mobile.
- Google credits sit bottom-right and are never covered by UI.

## 5. Feature details

### 5.1 Base map and navigation
- The map loads centered on Arlington (about 38.88, −77.10) at an oblique angle from about 1,500 m.
- Standard Cesium mouse and touch controls: left-drag pans, right-drag or Ctrl-drag tilts and rotates, scroll zooms.
- The camera is limited to roughly the Arlington bounding box plus a margin, and to a height between ~5 m and ~30 km, so users don't wander off and load tiles needlessly.
- **Reset view** flies back to the starting camera.

**Acceptance:** first meaningful frame in under 5 s on a decent broadband connection; at least 30 fps while panning over Ballston on a mid-range laptop.

### 5.2 Today / Future toggle
- **Today:** the Google mesh untouched, no massing, no clipping.
- **Future** (default): for every project that passes the current filters and timeline, cut out its demolition polygons and draw its masses.
- Switching is instant (under 200 ms) and doesn't move the camera or reload tiles.
- Keyboard shortcut: `T`.

**Acceptance:** toggling at a project site shows the existing building in Today and none of it in Future; the street around the site stays intact.

### 5.3 Project massing
- Masses are drawn as solid extrusions colored by status: Proposed (yellow), Approved (blue), Under construction (orange). Colors are chosen to stay readable against photo imagery and for color-blind users, and the legend also labels them with text.
- Black edges are strongest within 1.5 km of the camera, lighter to 3.5 km, then off, because at a distance they would hide the status color.
- Zoomed out, each project is a dot in its status color with a white ring. Dots fade in between 6 and 8 km from the camera, and the masses stop being drawn at 8 km. Clicking a dot selects the project, like clicking its building.
- The simplified street map is drawn pale and mostly gray so the status colors stand out.
- They're slightly translucent (about 85% opaque) by default. A setting switches them to fully solid.
- Hovering highlights the outline and shows a tooltip with the name and height.
- Clicking selects the project: it gets an outline and the project card opens.

**Acceptance:** each mass's top, measured in the viewer, is within ±1 m of `groundElevationM + topM`, and the footprint is within about 2 m of the parcel it belongs to.

### 5.4 Filters and project list
- Status checkboxes (all on by default except Complete and Expired).
- Neighborhood dropdown (All, or a neighborhood from the data).
- The list shows the projects that match the filters, sorted by expected completion: name, stories, status chip.
- Clicking a list item flies to the project and selects it. The list can be used with the keyboard (arrow keys + Enter).
- The project count shows in the panel header.

### 5.5 Timeline slider
- Runs from today's year to the latest expected completion year in the data, in one-year steps.
- In Future mode, only projects with `expectedCompletion` on or before the selected year are shown. Projects without a date only show when the slider is at its far right ("all").
- The label reads "Built by: 2028".

### 5.6 Project card
- Contents: name, address, neighborhood, status chip with date, height (ft and stories), program (units, office, retail and hotel space), key dates, developer and architect, the "last verified" date from the review, and links to source documents (open in a new tab).
- Optional rendering thumbnail with an image credit. It's left out if there's no credited image.
- Actions: **Fly to**, **Street level here**, **Copy link**.
- If a stage of a multi-phase plan is selected, the card lists the plan's other stages with their status.

### 5.7 Address search
- Free-text input; results limited to Arlington County; Enter takes the top result.
- Flies to the result at about 300 m altitude, oblique, and drops a temporary pin.
- Shows "no results in Arlington" if nothing is found. Requests are debounced to save quota.

### 5.8 Street-level mode
- Entering it from the button or a project card places the camera at about 1.7 m above grade, at a point just outside the selected project's footprint (or at the screen center), looking toward it.
- Controls: drag to look around, `W A S D` or arrow keys to walk (about 1.5 m/s, Shift to run), Esc to leave and return to the previous camera.
- A small dismissible note on first use: "Imagery is lower quality at street level."

**Acceptance:** the camera stays above ground and doesn't pass through masses.

### 5.9 Shareable URL
- The URL hash holds camera position and orientation, mode, filters, timeline year and the selected project, e.g. `#v=38.882,-77.111,250,h45,p-20&m=future&s=ballston-quarter-2&y=2030`.
- Opening the link restores that exact view.
- The hash is updated with `replaceState` (debounced) so the browser history doesn't fill up.

### 5.10 Quota and fallback behavior
- If the Google root tileset request fails (quota, key error or network), switch to the fallback base map (terrain + OSM or plain buildings) and show a banner: "Photorealistic view unavailable right now — showing simplified map." Everything else keeps working.
- Dev builds use the fallback base map unless Google tiles are explicitly turned on (see ARCHITECTURE §9).

### 5.11 About and attribution
- An About dialog (from ≡) covering: what the map shows, how buildings are modeled ("approximate massing from public staff reports"), a disclaimer that it's not official and plans change, data credits (Google, Arlington County GIS, OSM) and a contact address for corrections.

## 6. Edge cases

| Case | Behavior |
|---|---|
| Project already partly built in the Google imagery | Still clipped and replaced by its massing in Future mode. |
| Two projects with overlapping demolition areas (e.g. phases) | Union the polygons; if needed, show phases selected by the timeline. |
| Project has no geometry yet (written but not reviewed) | Hidden from the map; listed with a "location pending" chip if `extraction.reviewedAt` is missing (dev builds only). |
| Withdrawn or denied project | Kept in the data with that status, never shown in the viewer. |
| Very tall towers next to the camera limits | Camera height limits don't apply to masses; picking still works. |
| Slow device | Lower tile detail (`maximumScreenSpaceError`), turn off translucency. |

## 7. Non-functional requirements
- **Performance:** see 5.1; `projects.json` under 500 KB for about 100 projects.
- **Browsers:** current Chrome, Edge, Firefox and Safari with WebGL2.
- **Accessibility:** every control reachable by keyboard; status shown with text as well as color; visible focus outlines; contrast at WCAG AA for UI text.
- **Privacy:** no analytics or cookies in the MVP; searches go only to the geocoder.

## 8. Out of scope for this spec
- How projects are added (see [ADDING_A_PROJECT.md](ADDING_A_PROJECT.md)).
- Accounts, comments or user contributions.

## 9. Open questions
- Starting camera: all of Arlington, or the proof-of-concept neighborhood?
- Should Complete projects show at all? (Google's imagery may already include them.)
- Status colors: final palette to be decided during implementation.
- Do we want a "height comparison" helper, e.g. showing the Washington Monument's height beside a tower?
