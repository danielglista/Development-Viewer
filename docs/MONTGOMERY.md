# Montgomery County

**Status:** batches 1 to 7 drafted (10, 5, 5, 5, 10, 4 and 8 projects, batches 11, 14, 15, 18, 23, 25 and 27), awaiting owner review · **Last updated:** 2026-12-22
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

Existing buildings cover longitude -77.16 to -76.96 and latitude 38.93 to 39.07 (widened in batch 5; the box is set in
both `footprints.ts` and `heights.ts`). The project schema rejects latitudes above 39.07.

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

## Batch 5

The first batch from beyond Bethesda and Silver Spring's downtowns: Wheaton Gateway, MHP Amherst, 12500 Ardennes,
Democracy Center, Springvale Terrace, Tevis Place, 5500 Wisconsin, Hillandale Gateway, Chevy Chase Lake Block A and the
Loehmann's Plaza apartments. Spec: `data/montgomery-batch5-spec.json`. Footprints are traced from plan drawings and
lined up with county plan outlines or street corners. A footprint can carry `$holes` for courtyards.

Weakest points: Chevy Chase Lake and Loehmann's have only preliminary plans, so their shapes are schematic; Springvale's
placement may be off by about 5 m and its west-end step is a guess; garage heights (MHP, Hillandale) and 5500
Wisconsin's shoulder height are estimates.

To recheck: UrbanTurf lists 5500 Wisconsin as under construction, but the county shows no building permit (kept as
approved). The county shows permits for Democracy Center and Springvale from early 2026 with no construction confirmed.

## Batch 6

The Reserve at Strathmore Square, the second phase of The Grandview at Rock Spring (ELP Bethesda), the Park Potomac
apartments and Sumner Place Apartments. Spec: `data/montgomery-batch6-spec.json`. Footprints are traced from site
plans. The Reserve's is placed from the plan's Maryland State Plane grid ticks; the others are fitted to county
outlines or streets.

Weakest points: Rock Spring's story counts are estimates from the approved heights; the Reserve is one mass at an
estimated 250 ft with a rooftop block to 271 ft, without the stepped floors its renderings show; Sumner Place may be off
by about 4 m.

To recheck: whether Rock Spring's second phase has started. The Reserve's report gives 97 assisted living and memory
care beds in its summary and 110 in its conditions, and the press reports 207 or 220 units (the record has 129
independent living units).

## Batch 7

The eight planned Montgomery projects in [URBANTURF_COMPARISON.md](URBANTURF_COMPARISON.md): Rose Village, Pike
Center, Farm Women's Market, Friendship Commons, 2101 East Jefferson, 6610 Rockledge Drive, Metro Plaza at Wheaton and
The Flats at Columbia. The active-permit rule was waived. Spec: `data/montgomery-batch7-spec.json`. Footprints are
traced from plan figures and lined up with street intersections, except 2101 East Jefferson and The Flats, which are
placed by eye from perspective views.

Weakest points: Metro Plaza rests on drawings from about 2014 with no county filing found; 2101 East Jefferson's and
Metro Plaza's heights are estimates; Rose Village's buildings A and B are placeholders.

To recheck: the appeal against Friendship Commons; whether the Farm Women's Market sketch plan (2019) is still valid;
site plans for Pike Center, Rose Village and The Flats.

## Next

- The Bethesda and Silver Spring watch list is nearly used up. Pick further projects from the county pipeline for the
  whole area covered by existing buildings.

- Silver Spring is still thin. Look again at Woodside Place, the Methodist church site (preliminary plan expected around
  March 2027) and the rest of the `keep` and `check` rows in the watch list.
- Bracken Square (715 Sligo Ave) is finished, so it was left out.
