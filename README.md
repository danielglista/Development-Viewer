# Arlington Development Viewer

A 3D map of planned development, starting with Ballston. See `docs/` for the feature and architecture specs.

## Run

    npm install
    npm run dev          # simplified map, no API keys
    npm run dev:google   # Google photorealistic tiles; needs .env.local (see .env.example)

## Data

One file per project in `data/projects/`. `npm run data` validates them and writes `public/projects.json`.
To add one, follow [docs/ADDING_A_PROJECT.md](docs/ADDING_A_PROJECT.md).

Footprints are approximations placed inside county parcel outlines, not traced site plans.
Fields that still need checking are listed in each file under `extraction.lowConfidenceFields`.
No record has been human-reviewed yet (`extraction.reviewedAt` is unset).

## Not built yet

Timeline slider, address search, street-level mode, shareable URLs, neighborhood filter and About dialog. Harris Teeter
phases 2 and 3 are not included
because no building heights were found.
