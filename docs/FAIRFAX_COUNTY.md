# Fairfax County

**Status:** eight batches drafted (54 projects, batches 10, 12, 13, 16, 19, 20, 22 and 24), awaiting owner review · **Last updated:** 2026-12-22
**Related:** [ADDING_A_PROJECT.md](ADDING_A_PROJECT.md), [ALEXANDRIA.md](ALEXANDRIA.md#1-rules) (the rules carry over)

## Sources

| Need | Source |
|---|---|
| Planned building outlines, floors, heights, units | County GIS `Buildings_Planned_and_Buildings_Use_GFA`. Its status lags: finished buildings still read "Plan Approved", so check status elsewhere. |
| Existing buildings | County GIS `Buildings` (height in feet; blank for all 23,124 footprints from its 2022-2023 photos) |
| Missing heights and newer towers | The planned-buildings layer, then `data/fairfax-county-heights.json` (OpenStreetMap, taken 2026-12-22; coverage is complete only around the high-rise areas), then a typical height by type. See `pipeline/fairfax-county/footprints.ts`. |
| Rezonings | County GIS `PLUS_Zoning_Applications` |
| Status and dates | News (FFXnow and others), developer and housing authority pages |

All are under `services1.arcgis.com/ioennV6PpG5Xodq0`. The first pull is in `data/watch/fairfax-county.json`.

`node pipeline/fairfax-county/draft.ts` turns `data/fairfax-county-spec.json` into project files. Batch 2 is in
`data/fairfax-county-batch2-spec.json`; pass it as the argument,
as are batches 3 to 8 (`data/fairfax-county-batch3-spec.json`, `...-batch4-spec.json`,
`...-batch5-spec.json`, `...-batch6-spec.json`,
`...-batch7-spec.json`, `...-batch8-spec.json`).

## Batch 1

Midline at Reston Station, West Falls Church Metro (Rushmark apartments), Alexandria Crossing, Hunters Branch,
Isaac Newton Square Block N2, Woodland Park East Block E, Kindred Crossing, Mora and Prose at The Boro,
Converge West Falls, The Exchange at Spring Hill Station.

## Batch 2

Elms Dunn Loring, Elms Mount Vernon, East Gate (Annandale), Flats at Tysons, Scotts Run Johnson Building D,
Nell at 555 (Town of Herndon), Cavalier Club's new building, 1950 Old Gallows Road, Corso Tysons, 2550 Huntington
Avenue. The last five have no county outline, so their massing is placed or traced by hand.

## Batch 3

Tysons Concourse (889 units), 575 Herndon Parkway (Town of Herndon, 525), High Ridge at 3877 Fairfax Ridge Road (400),
Franconia Governmental Center (120), McLean Office Center at 1368 Beverly Road (56). All are approved and none has a
county outline, so every shape is a placeholder. Heights are estimates.

## Batch 4

8250 Greensboro Drive (two towers, 652 units), Kingstowne Towne Center office conversion (280), MetroWest Building 18
(269), Columbia Crossroads at Bailey's Crossroads (160) and Astoria of McLean (130). All are approved, none has a
county outline, so shapes are placeholders (the Kingstowne office uses its existing outline).

## Batch 5

Valley Drive Village near Innovation Center Metro (444 homes), Lake Fairfax Business Center in Reston (904), Parkway
Woods at Fair Lakes (up to 380), Worldgate Drive in the Town of Herndon (458) and the office conversion at 8221 Old
Courthouse Road (55). All are approved. Only apartment buildings are drawn, not townhouses, and every new shape is a
placeholder (the conversion uses its existing outline). Heights are estimates.

To recheck: Parkway Woods' story count comes from its 2023 application; Lake Fairfax has no published story count;
Worldgate's offices are torn down but no start of new construction was found.

## Batch 6

13595 Dulles Technology Drive (348 units), Park East at Westfields in Chantilly (313 homes), Agape House Chantilly
(101 senior units), 1477 Chain Bridge Road in McLean (104 condos) and Silverstone senior living on Route 7 in Reston
(130 units). All are approved and unbuilt in the latest county aerials. Park East uses the county's outlines; the other
four shapes are placeholders.

To recheck: Agape's unit count (101 in a 2026 county notice, 228 at approval) and whether its deadline to start was
extended; which Park East buildings hold its 96 apartment-style units, and whether the plan changed (a 2026 report of
Pulte's purchase gives 183 units); no news of the Board votes for Park East; 1477 Chain Bridge Road may switch to a
145-unit senior living plan (applied September 2026).

## Batch 7

MetroWest Square condos (236 units, under construction), Innovation Center South (six towers), the last phase of
Woodleigh Chase (under construction), City House in Tysons (410), Lofts at Reston Station phase 2 (158), the
conversion at 6400 Beulah Street (30), the Ritz-Carlton condos in Tysons (102), Park Crest Building 3 (206), Westpark
Plaza (1,300 approved) and Reston Midline at 1831 Wiehle Avenue (452). MetroWest, Innovation Center South and
Woodleigh use the county's outlines and Beulah its existing outline; the other six shapes are placeholders.

To recheck: whether Woodleigh's last buildings have started; no recent news on the Innovation Center South towers;
City House's position and story count; no start found for the Ritz-Carlton or Park Crest; Westpark Plaza's pending
redesign (up to 1,681 units); Reston Midline is stalled.

## Batch 8

Piazza at Tysons (three towers, conceptual plan approved), Tysons West Building C (265 units), Aura at Arrowbrook Centre
(435 units) and Parkline at Woodland Park (230-unit apartment building). All are approved, none has a current county
outline, so every shape is a placeholder.

To recheck: which Piazza tower is 30 stories and where each sits; no start found for Tysons West C; whether Aura is one
435-unit building or the 290-unit building and 140-unit tower of the 2022 application; whether Parkline's developer
picks the townhouse-only option, which has no qualifying building.

## Other sites found

Not yet drafted: Reston Station Block D condos (Elm Street, 82 units, site plan under review in December 2026).

## Remaining: screened as likely to fit

Aerial photos (undated, winter) and searches on 2026-12-22. Nothing here has been fully checked.

| Name | Size | What the check showed |
|---|---|---|
| The Lodge at Autumn Willow | 150 units, 3 stories | Appears built or nearly so. |
| Capital One East Park | 4 stories | Site under construction; may not be housing. |
| Public Storage | 5 stories | Old buildings still standing. Self storage, not housing. |
| 2769-SP-002 "Multi-family residential", McLean | 44 units, 9 stories | Could not tell. |

Missing from the county screening, found while researching:

| Name | Size | Note |
|---|---|---|
| Fairfax Crossing, Fair Oaks Business Park | 420 apartments and 286 townhouses | Plan amendment approved late 2025; no rezoning approval found |
| Prosperity Business Campus, Merrifield | about 1,700 to 1,900 homes | Plans approved September 2026. Building sizes not found; the first phase is townhouses |
| Dulles Greene, near Innovation Center Metro | 437 affordable units, 4 to 7 stories | Plan amendment approved 2026-12-08; rezoning expected early 2027 |

## Remaining: dropped or probably finished

| Name | Why |
|---|---|
| Reston Station Promenade A to D | Built as Reston Row |
| The Trillium at The Boro | Opened August 2024 |
| Alta Crossroads | Built in the aerial photo |
| Brightview | Built or nearly so in the aerial photo |
| Little River Glen IV (Redbud Glen) | Listed as leasing |
| Somos (Indigo at McLean Station) | Phase A open, phase B due late 2026 |
| Chain Bridge Estates, Towns at Dulles, Parkside Square | Townhouses |

Also found while researching batch 2 (checked 2026-12-22):

| Name | Size | Note |
|---|---|---|
| Riverside Apartments new buildings, Huntington | 767 units in five buildings | Unbuilt. Approved in 2017, before the 2019 cutoff |
| Innovation Center South | several towers | Unbuilt. The county housing authority bought two vacant parcels nearby in August 2026; check whether the plan stands |
| Herndon downtown (Blocks A and C) | 4 stories | Stalled: the town sued the developer to get the site back in 2025 |

The aerial photos show these as built, so they were taken off the list below: Hanover Tysons, Penn Daw Plaza, Trinity
Centre, Kings Crossing, One University, Preserve at Westfields, Arrowbrook D2, the Reston Crescent apartments,
Roland Clarke Place, Lincoln at Wiehle, Reston Section 911, Lake Anne House, Highland District, Arbor Row, The Mile,
the Capital One blocks, Section 93, Aventon Huntington, Passport, Huntington Crossing, Woodland Park East B and C,
Springfield Town Center Building 4 (the Hanover building, finished) and Sunrise of Fairfax. The Dominion Square
towers are The Exchange at Spring Hill Station, in batch 1.

## Remaining: need a status check

A quick screen on 2026-12-22 (footprints, some aerial photos and a few searches) found most older entries already built
or out of scope. Trinity Centre in Centreville (737 to 1,098 homes, filed September 2026) belongs on the watch list.
Still unchecked: Reston Heights, One Reston, the Chantilly mixed-use cases (Buchanan Partners, EB Albemarle), TPC
Freedom, and the Pulte and Regency mixed-use filings.

| Name | Units | Stories | Screening note |
|---|---|---|---|
| SCOTTS RUN STATION SOUTH JOHNSON BUILDING C | 410 | 29 | Status is from before 2022; may already be built or lapsed |
| RIVERSIDE 2000 HUNTINGTON AVENUE BLDG D | 298 | 7 | No status given |
| MOUNT VERNON GATEWAY | 280 | 5 | No status given |
| Redwood Propco LLC | 254 |  | Rezoning approved since 2019; check for a matching site plan above |
| RIVERSIDE 2000 HUNTINGTON AVENUE BLDG B | 169 | 8 | No status given |
| WOODLEIGH CHASE PHASE 1B RB 1.1 | 159 | 5 | Status is from before 2022; may already be built or lapsed |
| INNOVATION CENTER SOUTH BLDG D1 | 125 | 7 | Status is from before 2022; may already be built or lapsed |
| RIVERSIDE 2000 HUNTINGTON AVENUE BLDG C | 125 | 5 | No status given |
| BP Kingstowne Office Building T LLC | 124 |  | Rezoning approved since 2019; check for a matching site plan above |
| Pulte Home Company, LLC | 124 |  | Rezoning approved since 2019; check for a matching site plan above |
| Flint Hill Propco LLC | 111 |  | Rezoning approved since 2019; check for a matching site plan above |
| METROWEST SEC 6 BLDG 2 | 110 | 7 | Status is from before 2022; may already be built or lapsed |
| WOODLEIGH CHASE PHASE 1B RB 1.2 | 103 | 5 | Status is from before 2022; may already be built or lapsed |
| ARROWBROOK CENTRE LANDBAY C2 | 96 |  | Status is from before 2022; may already be built or lapsed |
| HERNDON DOWNTOWN CENTER BLOCK A | 94 | 4 | No status given |
| RIVERSIDE 2000 HUNTINGTON AVENUE BLDG A-1 | 93 | 5 | No status given |
| WOODLAND PARK WEST TOWNS & CONDOMINIUMS | 88 | 4 | Status is from before 2022; may already be built or lapsed |
| LEWINSVILLE CENTER | 82 | 2 | Status is from before 2022; may already be built or lapsed |
| RIVERSIDE 2000 HUNTINGTON AVENUE BLDG A-2 | 82 | 5 | No status given |
| THE KENSINGTON AT RESTON | 75 | 3 | Status is from before 2022; may already be built or lapsed |
| Integrity Capital Management LLC | 74 |  | Rezoning approved since 2019; check for a matching site plan above |
| METROWEST SEC 6 BLDG 3 | 48 | 6 | Status is from before 2022; may already be built or lapsed |
| METROWEST SEC 6 BLDG 4 | 48 | 7 | Status is from before 2022; may already be built or lapsed |
| ARROWBROOK CENTRE LANDBAY D1 | 40 |  | Status is from before 2022; may already be built or lapsed |
| TALL OAKS AT NORTH SHORE BUILDING A | 35 | 5 | Status is from before 2022; may already be built or lapsed |
| TALL OAKS AT NORTH SHORE BUILDING B | 35 | 5 | Status is from before 2022; may already be built or lapsed |
| FOSTERS GLEN BUILDING F3 | 20 | 4 | Status is from before 2022; may already be built or lapsed |
| FOSTERS GLEN BUILDING F1 | 16 | 4 | Status is from before 2022; may already be built or lapsed |
| FOSTERS GLEN BUILDING F4 | 16 | 4 | Status is from before 2022; may already be built or lapsed |
| PENDER OAKS B2 | 16 | 4 | Status is from before 2022; may already be built or lapsed |
| FOSTERS GLEN BUILDING F7 | 14 | 4 | Status is from before 2022; may already be built or lapsed |
| PENDER OAKS B3 | 14 | 4 | Status is from before 2022; may already be built or lapsed |
| PENDER OAKS B4 | 14 | 4 | Status is from before 2022; may already be built or lapsed |
| FOSTERS GLEN BUILDING F2 | 12 | 4 | Status is from before 2022; may already be built or lapsed |
| FOSTERS GLEN BUILDING F6 | 12 | 4 | Status is from before 2022; may already be built or lapsed |
| MAGNOLIA OAKS BLDG B | 12 | 4 | No status given |
| PENDER OAKS B1 | 12 | 4 | Status is from before 2022; may already be built or lapsed |
| TALL OAKS AT NORTH SHORE BUILDING E | 12 | 4 | Status is from before 2022; may already be built or lapsed |
| TALL OAKS AT NORTH SHORE BUILDING L | 12 | 4 | Status is from before 2022; may already be built or lapsed |
| FOSTERS GLEN BUILDING F5 | 10 | 4 | Status is from before 2022; may already be built or lapsed |
| TALL OAKS AT NORTH SHORE BUILDING C | 10 | 4 | Status is from before 2022; may already be built or lapsed |
| McLean Garden Homes LLC | 8 |  | Deferred indefinitely |
| TALL OAKS AT NORTH SHORE BUIDLING D | 8 | 4 | Status is from before 2022; may already be built or lapsed |
| MAGNOLIA OAKS BLDG A | 6 | 4 | No status given |
| 2311 Dulles Station Blvd LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| 2722 Merrilee Drive |  | 7 | No status given |
| 8221 Old Courthouse Road, L.C. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| APA Properties No. 6, L.P. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| Amir J. Filipour, Trustee and Sharon V. Filipour, Trustee |  |  | Rezoning approved since 2019; check for a matching site plan above |
| BORO BASE A3 |  | 16 | Status is from before 2022; may already be built or lapsed |
| BORO BASE B3 |  | 9 | Status is from before 2022; may already be built or lapsed |
| BORO C3 |  | 20 | Status is from before 2022; may already be built or lapsed |
| BORO TOWER A1 |  | 34 | Status is from before 2022; may already be built or lapsed |
| BORO TOWER A2 |  | 31 | Status is from before 2022; may already be built or lapsed |
| BORO TOWER A3 |  | 16 | Status is from before 2022; may already be built or lapsed |
| BRENTFORD JV, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| BUCHANAN PARTNERS, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| Beazer Homes, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| Boston Properties Limited Partnership |  |  | Rezoning approved since 2019; check for a matching site plan above |
| CENTERPOINTE BLDG A |  | 4 | No status given |
| CENTERPOINTE BLDG B |  | 4 | No status given |
| CENTERPOINTE BLDG C |  | 4 | No status given |
| CENTERPOINTE BLDG D |  | 4 | No status given |
| CENTERPOINTE BLDG E |  | 4 | No status given |
| CENTERPOINTE BLDG F |  | 4 | No status given |
| CENTERPOINTE BLDG G |  | 4 | No status given |
| CENTERPOINTE BLDG H |  | 4 | No status given |
| CENTERPOINTE BLDG I |  | 4 | Status is from before 2022; may already be built or lapsed |
| CFC WOODLAND PARK BUILDING #3 |  | 5 | Status is from before 2022; may already be built or lapsed |
| CM Vantage LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| CORESITE VA3 INFRASTRUCTURE BLDG |  | 4 | Status is from before 2022; may already be built or lapsed |
| CPA Coppermine 3 Lender, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| CRS Midline I, LC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| Cityline Partners LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| Converge Building B |  | 14 | No status given |
| Converge West Falls, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| DOMINION SQUARE C5/C6 |  | 1 | No status given |
| DSVO Dulles, LP |  |  | Rezoning approved since 2019; check for a matching site plan above |
| DULLES CORNER COMMERCIAL |  | 9 | No status given |
| DULLES DESCOVERY SOUTH BLD C |  | 6 | No status given |
| DULLES STATION BUILDING D |  | 8 | No status given |
| DULLES TECHNOLOGY CENTER - MULTIFAMILY RESIDENTIAL |  | 4 | No status given |
| EASTGATE ANNANDALE |  | 6 | No status given |
| EB ALBEMARLE, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| Eastgate JV, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| FCGP-Metro Development LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| FLATS AT TYSONS CORNER A1 |  | 4 | No status given |
| FLATS AT TYSONS CORNER B1 |  | 4 | No status given |
| Federal Realty OP LP formerly known as Federal Realty Investment Trust |  |  | Deferred indefinitely |
| GACM 2019-FL1 REO (7600 Leesburg), LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| H/F Techpointe, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| HAMAKER COURT BUILDING B |  | 6 | No status given |
| HANIMP JV Springfield VA, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| HERNDON DOWNTOWN CENTER BLOCK C |  | 4 | No status given |
| HILLTOP VILLAGE CENTER OFFICE |  | 4 | No status given |
| Hanover R.S. Limited Partnership |  |  | Rezoning approved since 2019; check for a matching site plan above |
| INOVA SCHAR CANCER INSTITUTE BLDG A |  | 4 | Status is from before 2022; may already be built or lapsed |
| JACo-TMG Halley Rise, L.L.C. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| JAG Partners LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| JBG Tysons Hotel L.L.C. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| JLB Realty, LLC |  |  | Deferred indefinitely |
| K Hovnanian Homes at the Gallery Park at Westfields, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| KAISER PERMANENTE |  | 4 | Status is from before 2022; may already be built or lapsed |
| LIBERTY PARK PHASE I BLDG M10 |  | 4 | Status is from before 2022; may already be built or lapsed |
| LIBERTY PARK PHASE I BLDG M11 |  | 4 | Status is from before 2022; may already be built or lapsed |
| LIBERTY PARK PHASE I BLDG M6 |  | 4 | Status is from before 2022; may already be built or lapsed |
| LIBERTY PARK PHASE I BLDG M7 |  | 4 | Status is from before 2022; may already be built or lapsed |
| LIBERTY PARK PHASE I BLDG M8 |  | 4 | Status is from before 2022; may already be built or lapsed |
| LIBERTY PARK PHASE I BLDG M9 |  | 4 | Status is from before 2022; may already be built or lapsed |
| LINCOLN PARK II |  | 5 | Status is from before 2022; may already be built or lapsed |
| MAKERS RISE - BUILDING B |  | 7 | Status is from before 2022; may already be built or lapsed |
| MCP Dulles Tech Center LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| MERRILEE VENTURES, L.C. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| METRO CENTER II |  | 9 | Status is from before 2022; may already be built or lapsed |
| METROPARK AT ARROWBROOK CONDOMINIUM |  | 4 | Status is from before 2022; may already be built or lapsed |
| METROWEST SECTION 6 BUILDING 5 |  | 7 | Status is from before 2022; may already be built or lapsed |
| MF2 Owner, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| MITRE 5 |  | 14 | Status is from before 2022; may already be built or lapsed |
| MONUMENT DRIVE COMMUTER PARKING GARAGE |  | 9 | Status is from before 2022; may already be built or lapsed |
| Maple Multi-Family Land East Coast, L.P. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| NORTH HILL MULTI-FAMILY - BLDG 1A |  | 4 | Status is from before 2022; may already be built or lapsed |
| NORTH HILL MULTI-FAMILY - BLDG 1B |  | 4 | Status is from before 2022; may already be built or lapsed |
| NORTH HILL MULTI-FAMILY - BLDG 2A |  | 4 | Status is from before 2022; may already be built or lapsed |
| NORTH HILL MULTI-FAMILY - BLDG 3A |  | 4 | Status is from before 2022; may already be built or lapsed |
| NORTH HILL MULTI-FAMILY - BLDG 3B |  | 4 | Status is from before 2022; may already be built or lapsed |
| NORTHPOINT - BREN MAR DRIVE |  | 4 | Status is from before 2022; may already be built or lapsed |
| ONE RESTON CO. LLC AND TWO RESTON CO. LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| PARCEL 39 AT WESTFIELDS BLDG F |  | 5 | Status is from before 2022; may already be built or lapsed |
| PARCEL 39 AT WESTFIELDS BLDG G |  | 5 | Status is from before 2022; may already be built or lapsed |
| PARK CENTER OFFICE BLDG C |  | 8 | Status is from before 2022; may already be built or lapsed |
| PARKRIDGE VI |  | 6 | No status given |
| PATRIOT RIDGE BUILDING II |  | 8 | Status is from before 2022; may already be built or lapsed |
| PATRIOT RIDGE BUILDING lll |  | 8 | Status is from before 2022; may already be built or lapsed |
| PENDER OAKS |  | 4 | Status is from before 2022; may already be built or lapsed |
| PENROSE II |  | 5 | Status is from before 2022; may already be built or lapsed |
| PM Homes Associates LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| PS BUSINESS PARKS, L.P. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| Pulte Home Company LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| REGENCY CENTERS ACQUISITION, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| RESIDENCES AT GOVERNMENT CENTER II |  | 5 | No status given |
| RESTON EXECUTIVE CENTER 3 |  | 6 | No status given |
| RESTON HEIGHTS RESIDENTIAL I, L.L.C. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| RESTON STATION BLDG 2 |  | 8 | Status is from before 2022; may already be built or lapsed |
| RESTON STATION BLDG 3 |  | 14 | Status is from before 2022; may already be built or lapsed |
| SAFSTOR - GENERAL WASHINGTON DR. |  | 6 | Status is from before 2022; may already be built or lapsed |
| SCOTTS RUN SOUTH ARCHER HOTEL |  | 8 | Status is from before 2022; may already be built or lapsed |
| SECURESPACE-SELFSTORAGE |  | 7 | No status given |
| SEM Fairfax Land Associates, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| SPRINGFIELD CBC COMMUTER PARKING GARAGE |  | 6 | Status is from before 2022; may already be built or lapsed |
| STONEBROOK AT WESTFIELDS |  | 4 | No status given |
| Somos at Tysons LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| Stanley Martin Homes, LLC and JLB Trinity 2 LLC |  |  | Rezoning under review; may be townhouses only |
| T & M Mclean Venture, LLC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| THE ARDEN |  | 7 | Status is from before 2022; may already be built or lapsed |
| TMG 8400 WESTPARK DRIVE, L.P. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| TMG-JACO BORO, L.L.C. |  |  | Rezoning approved since 2019; check for a matching site plan above |
| TPC Freedom I LC and TPC Freedom II LC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| TPC Hornbaker LC |  |  | Rezoning approved since 2019; check for a matching site plan above |
| TYSONS CENTRAL BUILDING A |  | 21 | Status is from before 2022; may already be built or lapsed |
| TYSONS TECHNOLOGY CENTER |  | 5 | Status is from before 2022; may already be built or lapsed |
| The Boro II Developer, L.P. |  |  | Rezoning under review; may be townhouses only |
| Toll Mid-Atlantic LP Company, Inc. |  |  | Rezoning under review; may be townhouses only |
| WEST MAC PHASE V |  | 7 | No status given |

## Watch list: proposed, no site plan yet (23)

| Name | Units | Stories | Screening note |
|---|---|---|---|
| Rushmark Scotts Run, LLC | 375 |  | Rezoning under review; no site plan yet |
| 6824 Elm Dev LLC | 115 |  | Rezoning under review; no site plan yet |
| CWP-ASR FAIRLAKES I LLC and CWP-ASR FAIRLAKES II LLC | 114 |  | Rezoning under review; no site plan yet |
| CWP-ASR Dulles I LLC, d/b/a Sonesta ES Suites Dulles Airport | 112 |  | Rezoning under review; no site plan yet |
| JB 1821 Michael Faraday LLC | 92 |  | Rezoning under review; no site plan yet |
| 7901 Westpark LLC |  |  | Rezoning under review; no site plan yet |
| Alexandria MF LLC |  |  | Rezoning under review; no site plan yet |
| BDC Reston LLC and BDC Reston Summit LLC |  |  | Rezoning under review; no site plan yet |
| CB Oakton Associates, LLC |  |  | Rezoning under review; no site plan yet |
| CIA-Huntington, LLC |  |  | Rezoning under review; no site plan yet |
| Cornerstones Housing Corporation |  |  | Rezoning under review; no site plan yet |
| Eakin Properties, Inc. |  |  | Rezoning under review; no site plan yet |
| Fairfax Merrifield Associates II L.L.C. |  |  | Rezoning under review; no site plan yet |
| Fairfax Towers Financing L.P. |  |  | Rezoning under review; no site plan yet |
| Federal Realty OP LP formerly known as Federal Realty Investment Trust |  |  | Rezoning under review; no site plan yet |
| JBG Tysons Hotel L.L.C. |  |  | Rezoning under review; no site plan yet |
| K. Hovnanian at Lincoln Park, LLC |  |  | Rezoning under review; no site plan yet |
| Saqer-Almanar USA, LLC |  |  | Rezoning under review; no site plan yet |
| TYSONS A, LLC |  |  | Rezoning under review; no site plan yet |
| Timber Ridge Management, LLC |  |  | Rezoning under review; no site plan yet |
| True Ground Housing Partners Acquisition, LLC |  |  | Rezoning under review; no site plan yet |
| Tysons Dulles Holdings, L.L.C. |  |  | Rezoning under review; no site plan yet |
| Victor Vienna R35 LC |  |  | Rezoning under review; no site plan yet |
