# DC Area Development Tracker

A 3D map of planned development in Arlington County, plus Alexandria ([docs/ALEXANDRIA.md](docs/ALEXANDRIA.md)), with Washington, DC next ([docs/DC.md](docs/DC.md)). See `docs/` for the feature and architecture specs.

## Run

    npm install
    npm run dev          # simplified map, no API keys
    npm run dev:google   # Google photorealistic tiles; needs .env.local (see .env.example)

## Data

Each project has a `kind`: `new` (default) or `conversion` (an existing building reused, e.g. office to residential).

One file per project in `data/projects/`. `npm run data` validates them and writes `public/projects.json`.
To add one, follow [docs/ADDING_A_PROJECT.md](docs/ADDING_A_PROJECT.md).

Existing buildings come from one footprint file per area, `public/buildings-<area>.json` (not committed). `npm run dev` downloads
them once; `npm run data:buildings` refreshes them. `npm run data` then turns them into map tiles (`public/tiles/`), so the
browser loads only what is in view. The first run takes under a minute; later runs rebuild only the tiles that changed.
Run it after adding a project, or the old building will still show on its site.

Footprints are approximations placed inside county parcel outlines, not traced site plans.
Fields that still need checking are listed in each file under `extraction.lowConfidenceFields`.
No record has been human-reviewed yet (`extraction.reviewedAt` is unset).

## Not built yet

Timeline slider, address search, street-level mode, shareable URLs, neighborhood filter and About dialog. Harris Teeter
phases 2 and 3 use heights from the 2019 first-review presentation.
