# Fairfax City

**Status:** six drafts, 2026-12-21. Related: [ALEXANDRIA.md](ALEXANDRIA.md#1-rules) (the rules carry over),
[ADDING_A_PROJECT.md](ADDING_A_PROJECT.md).

## Sources

| Need | Source |
|---|---|
| Projects and documents | [City project pages](https://www.fairfaxva.gov/Property-Business/Development/Projects), one per project, with plan PDFs and meeting links. The first pull is in `data/watch/fairfax-city.json`. |
| Decisions | Meeting minutes on [Granicus](https://fairfax.granicus.com/ViewPublisher.php?view_id=13). The project page and map can lag a vote by weeks. |
| Lots and buildings | `Parcels` and `Buildings` layers under `services2.arcgis.com/DANcyjLcCCpGk8Ri`. Buildings have no heights and few story counts, so heights are assumed from the building type. |
| Construction | News reports. The city map status is not enough: it still showed finished buildings as under construction. |

## Drafting

`node pipeline/fairfax-city/draft.ts` turns `data/fairfax-city-spec.json` into project files. Outlines are traced from the
site plans: the spec holds drawing coordinates, plus a few points that tie each drawing to lot corners.

## Screened out on 2026-12-21

| Project | Why |
|---|---|
| Gallery at City Center | City Council denied it on 2026-12-08, 4-2. |
| Northfax West | The 200-unit senior building opened in July 2026. What remains is townhouses. |
| Paul VI | The condominium building was finished by January 2023. What remains is not multifamily. |
| Circle Gateway, Democracy Lane, Mosby Building, Farr House, Northfax Chain Bridge, Northfax Concept Phase IV | No filed application yet, or pre-application: watch list. |
| 2019 City Centre West approval | Site plan expired; the December 2026 amendment is drafted instead. |
