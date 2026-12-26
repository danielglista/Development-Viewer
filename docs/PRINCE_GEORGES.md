# Prince George's County

Five-project pilot (batch 31, drafted 2026-12-22, unreviewed): Riverfront at West Hyattsville's second apartment phase, Rambler College Park, RST New Carrollton, The Mark at College Park and The Flats at Glenridge Station.

Second batch (batch 32, ten projects, 3,327 units, drafted 2026-12-22, unreviewed): The Promenade at Lottsford, Largo Station, Landover Metro apartments, The Marion, Largo Park lot 6, New Carrollton station affordable apartments, Addison Park Senior Residences, EcoGrads, Penn Place 1 and Alta Woodmore.

Third batch (batch 33, ten projects, 4,441 units, drafted 2026-12-22, unreviewed): The Promise, Metro Grove, Allora Brandywine, The Herman Apartments, Hampton Park, East Pines, Highland Park Senior Housing, The Cassidy, Beltway Plaza phase 1 and National View phase 1.

Fourth batch (batch 34, seven projects, 1,905 units, drafted 2026-12-23, unreviewed): Harmony at Brandywine, Marlboro Gateway, Metro City's senior buildings, Park Place at Addison Road Metro, The Mansions at Melford, Dewey Property Parcels 2 and 3, and the Glenwood Hills mixed-use buildings.

## Sources

- **Site plan outlines and case attributes:** [DevelopmentActivities, layer 1](https://gis.pgatlas.com/pgatlas/rest/services/DevelopmentActivities/MapServer/1) (detailed site plans, with multifamily units and status).
- **Staff reports, plan sets and resolutions:** County Council Legistar. Find the matter with `https://webapi.legistar.com/v1/princegeorgescountymd/matters?$filter=substringof('DSP-23009',MatterFile)`, then `/matters/{id}/attachments`. Reports run 30 to 170 MB. `curl` was refused; Node's `fetch` worked. The PDFs are kept in `data/pdfs/pg-<case>/` (not in git).
- **Existing buildings:** county "Building (2023)" layer, `Administrative/MapServer/2`, height in feet. Only the boxes in `pipeline/prince-georges/footprints.ts` are downloaded.
- **Permits:** the county layers carry no unit counts, so status comes from resolutions, press and aerial checks.

## Method

`node pipeline/prince-georges/draft.ts` turns `data/prince-georges-spec.json` into project files; for the second and third batches, pass `data/prince-georges-batch2-spec.json` `data/prince-georges-batch3-spec.json` or `data/prince-georges-batch4-spec.json`. In the fourth batch, outlines are placed by matching each drawing to the county's site plan boundary or to roofs on the aerial. Outlines were traced from the drawings in each report and fitted to property corners on the county's aerial imagery (used for checking only).

## Weak points to recheck

- **All five:** outlines are hand traced; expect a few metres of error. Roofs are flat blocks without penthouses.
- **West Hyattsville:** parking garage height is an estimate.
- **Rambler:** no dated report of construction starting; framing was seen on the March 2026 aerial. The plan says 299 units, 2025 press says 288.
- **New Carrollton:** the outline was shrunk 4% to sit inside the property lines; step locations on the south wing are read from an elevation.
- **The Mark:** garage and pool-deck heights are estimates.
- **Flats:** the site falls about 40 ft; the drawn base is about 9 ft below level 1, and garage levels below are not drawn.
- **Penn Place:** outlines come from the conceptual site plan, not the detailed site plan sheets.
- **Promenade:** retail pavilion heights are estimates. It was announced in June 2026 with construction reported for spring 2027, so it is marked approved.
- **The Marion:** parking deck height is an estimate.
- **Largo Station and Largo Park:** one mass each, at the tallest height; lower wings are not stepped down.
- **EcoGrads:** approved in 2022 and the lot was still empty in March 2026; whether the approval is still valid was not checked.
- **Second-batch status:** only Addison Park and New Carrollton have a dated construction report. The others are marked approved from their resolutions.

### Third batch

- **All ten:** outlines are hand traced; expect a few metres of error. Roofs are flat.
- **Metro Grove:** marked proposed while the District Council reviews the Planning Board approval (oral argument January 25, 2027).
- **Allora and Highland Park:** marked under construction from the March 2026 aerial only; no dated report of the start.
- **Highland Park:** traced from footings on the aerial, not the site plan; height is approximate.
- **Beltway Plaza:** traced from the illustrative site plan; height is an estimate; the hotel and recreation space are not drawn.
- **The Promise:** heights are estimates.
- **National View:** heights are measured from points on a sloping site and drawn from one ground level.
- **East Pines:** fitted on only two control points.
- **Hampton Park and East Pines:** 2021 approvals with no construction visible; whether they are still valid or active was not checked.

### Fourth batch

- **Marlboro Gateway:** Building 2's height is an estimate.
- **Metro City:** traced from the small overview sheet; Parcel G's height is an estimate; the townhouses are not drawn.
- **Park Place:** traced from the first-floor slab on the March 2026 aerial.
- **Glenwood Hills:** the roughest of the batch, expect 10 m errors; which building is 76 ft and which 87 ft is inferred.
- **Harmony:** graded on the March 2026 aerial with no foundations, so marked approved; the DSP-20014-01 amendment was not checked.

## Remaining candidates: 2

Both are pending, with no County Council file and so no staff report or drawings: Largo Town Center (DSP-25008, 532 units, wooded on the March 2026 aerial) and The Boulevard at 9091 (DSP-2025-0025, 243 units, vacant lot).

Ruled out on 2026-12-23: Addison Row and Carrollton Station look finished on the March 2026 aerial, Calm Retreat's approved plan is townhouses, and Mill Branch Crossing is a restaurant.

The screen behind this list was county site plan cases with 100 or more multifamily units, accepted 2019 or later, checked by eye. Smaller and pre-2019 cases were not screened.
