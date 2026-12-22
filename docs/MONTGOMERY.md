# Montgomery County (Bethesda and Silver Spring)

**Status:** batches 1 and 2 drafted (10 and 5 projects, batches 11 and 14), awaiting owner review · **Last updated:** 2026-12-22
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

## Next

- Silver Spring is still thin. Look at Woodside Place (1,340 units, filed 2026), the
  Ellsworth Place tower, The Blairs and the rest of the `keep` and `check` rows in the watch list.
- Bracken Square (715 Sligo Ave) and The Guardian (8605 Cameron St) are finished, so they were left out.
