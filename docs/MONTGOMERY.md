# Montgomery County (Bethesda and Silver Spring)

**Status:** batches 1 to 4 drafted (10, 5, 5 and 5 projects, batches 11, 14, 15 and 18), awaiting owner review · **Last updated:** 2026-12-22
**Related:** [ADDING_A_PROJECT.md](ADDING_A_PROJECT.md), [ALEXANDRIA.md](ALEXANDRIA.md#1-rules) (the rules carry over)

## Sources

| Need | Source |
|---|---|
| Candidates, approval and permit status | `mcmaps.org` PipelineWithDPS (first pull in `data/watch/montgomery.json`) |
| Heights, units, site shape | Planning staff reports and resolutions on `montgomeryplanningboard.org`. No planned-building outlines are published. |
| Site outlines | MCAtlas Development Review, site plan layer |
| Existing buildings | County `Building_Landuse` footprints (no heights); heights from OpenStreetMap (`data/montgomery-heights.json`), else a typical height by use |
| Construction status | Developer and local news. `bethesdamagazine.com` refuses automated page fetches. |

`node pipeline/montgomery/draft.ts` turns `data/montgomery-spec.json` into project files.
`node pipeline/montgomery/heights.ts` refreshes the OpenStreetMap heights.

## Batch 1

Westbard Square apartments, Bethesda Crescent, 7201 Wisconsin, 7126 Wisconsin, 7749 Old Georgetown Road,
7025 Strathmore, 4861 Battery Lane, Bethesda Lot 25, 8001 Wisconsin, 8676 Georgia Ave (Silver Spring).

## Batch 2

4901 Battery Lane, Battery District Site C, 4702 Chevy Chase Drive, 831 University Blvd E (Long Branch), Elizabeth House IV
(Silver Spring). Spec: `data/montgomery-batch2-spec.json`, built with
`node pipeline/montgomery/draft.ts data/montgomery-batch2-spec.json`.

Left out: The Claiborne (site sold in late 2025, condo project dead) and 9801 Georgia Ave (developer reported to have
dropped it). The watch list still shows both.

## Batch 3

8000 Wisconsin (Artena), 8008 Wisconsin, Washington Episcopal School senior apartments, 4725 Cheltenham (The Dax) and
The Blairs Blocks F2/G (Silver Spring). Spec: `data/montgomery-batch3-spec.json`. Footprints come from plan drawings.

To recheck: 8008's extended preliminary plan runs to 31 December 2026; The Dax may be finished; 8000 Wisconsin and the
Blairs are proposals awaiting new applications.

Left out: 4824 Edgemoor Lane and Hampden East (the county lists their preliminary plans as expired; Hampden East has a
new, smaller proposal at 4719 Hampden Lane), Ellsworth Place (only a sketch plan found), 8787 Georgia Ave and the
Guardian Building (built or apparently built), The Seasons (changes to an existing building).

## Batch 4

4719 Hampden Lane, Montgomery Pearl, 4702 West Virginia Ave (Parking Lot 44), 7070 Arlington Road and the Ellsworth
Place tower (Silver Spring). Spec: `data/montgomery-batch4-spec.json`. Footprints come from plan drawings, except
Hampden Lane, which fills the county's plan outline.

Weakest points: Hampden Lane has no drawings read (the story count is from a news headline); Ellsworth's unit count is
from the press and its tower heights from a section marked not to scale.

To recheck: the county lists 7070 Arlington Road as valid to January 2027; the Ellsworth Place mall loan is reported in
special servicing.

Left out: Urby's second phase (county pipeline status "Removed"), 4 Bethesda Metro Center (approval ran to 15 December
2026), 801 Roeder Road (self-storage, not housing), Woodside Place, formerly Falkland Chase (no site layout found),
Silver Spring United Methodist Church (no drawings filed yet), 7820 Wisconsin (no readable current filing) and The
Seasons (as in batch 3).

## Next

- Silver Spring is still thin. Look again at Woodside Place, the Methodist church site (preliminary plan expected around
  March 2027) and the rest of the `keep` and `check` rows in the watch list.
- Bracken Square (715 Sligo Ave) is finished, so it was left out.
