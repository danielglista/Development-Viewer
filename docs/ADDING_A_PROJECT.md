# Adding a project

Projects are added by asking Claude Code to write the file, then checking its facts yourself. There is no
extraction script or editor.

This page covers Arlington. Alexandria will use the same record and review steps with its own sources; see
[ALEXANDRIA.md](ALEXANDRIA.md) (pilot built).

## 1. Gather sources (you)

Download the county staff report or presentation into `data/pdfs/` (not committed) and note the page you got it
from. Then ask:

> Add a project from `data/pdfs/<file>.pdf`, source URL `<url>`, following docs/ADDING_A_PROJECT.md.

## 2. Write the record (Claude)

Write `data/projects/<id>.json`. `src/shared/schema.ts` defines the fields; an existing file is the best example.

**Facts**

- Take values from the county documents first. Check news and the county's
  [Development Tracking layer][tracking] for later changes, and say where they disagree.
- A report often gives several figures (existing and proposed, one building and the whole site, base and bonus
  density). Record which one each value is.
- PDF tables can extract with labels and values misaligned. Confirm table values against the page image or a
  second mention in the text.
- Leave out optional values that no source gives. List anything estimated or doubtful in
  `extraction.lowConfidenceFields`.

**Geometry** (approximate, not traced from site plans)

- Get the parcel outlines from the county's [property layer][parcels], querying by a point on the site with
  `outSR=4326` and `f=geojson`.
- Place each mass inside the parcel using the drawings and setbacks in the report. A step-back is a second mass
  that starts where the first one ends.
- `demolition` is the site's parcels buffered by 1 m.
- The tallest mass must be within 5% of `heightFt`, or the build fails.

**Ground elevation** (`groundElevationM`, used only on the Google view)

1. Get the elevation at a few points on the street just outside the site from the
   [USGS point query service][epqs]: `?x=<lon>&y=<lat>&units=Meters&wkid=4326`. Take the median.
2. Add the geoid height from [NOAA GEOID18][geoid]: `?lat=<lat>&lon=<lon>`. It is negative, about -32 m in
   Ballston.

For example, at 685 N. Glebe Rd, 80.8 + (-32.0) = 48.8 m.

**Review fields**

Set `extraction.model` and `extraction.extractedAt`. Leave `reviewedAt` and `reviewer` unset.

Run `npm run data`, then give the owner a table for step 3:

| Field | Value | Source and PDF page | Confidence |
|---|---|---|---|

## 3. Check it (you)

- [ ] Name, address and status match the sources, and the status is still current.
- [ ] Height, stories and units match the cited pages.
- [ ] `npm run dev`: the massing is on the right block and roughly the right shape.
- [ ] `npm run dev:google`: in Future mode the old building is gone, the street is intact, and the new one
      neither floats nor sinks.

Say what's wrong in plain words ("the tower should sit further north"). When it all passes, ask Claude to set
`reviewedAt` and `reviewer`.

[tracking]: https://arlgis.arlingtonva.us/arcgis/rest/services/Open_Data/od_Development_Tracking_Points/MapServer/0
[parcels]: https://arlgis.arlingtonva.us/arcgis/rest/services/Open_Data/od_REA_Property_Polygons/MapServer/0
[epqs]: https://epqs.nationalmap.gov/v1/json
[geoid]: https://geodesy.noaa.gov/api/geoid/ght
