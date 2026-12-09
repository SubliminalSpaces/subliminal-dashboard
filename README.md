# Subliminal Spaces

An interactive research atlas of the New York City subway. The static dashboard serves subway geography directly and reads versioned, approved Subliminal Engine publications when available.

## Local use

Use Node.js 22, run `npm ci`, then run `npm run dev`. Vite prints the local address. Explore the network, search stations, filter by borough or service, and switch between network, satisfaction, and research coverage. Analytics, Research, Contribute, and About are available from the navigation. For deployment and the CI gate, see [Deployment](docs/DEPLOYMENT.md).

## Geography

The checked-in snapshot uses three official MTA datasets and the NYC Department of City Planning shoreline-clipped borough boundaries. In the December 2026 source snapshot there were 496 station records and 29 service-line features. The preprocessing script combines duplicate MTA station IDs at identical coordinates and combines service geometries by route ID, including the 5 peak variant. Three shuttles retain their source line geometries and share the S service filter. The resulting atlas contains 493 station locations and 26 service geometries, including Staten Island Railway. It preserves station complexes and their separate station IDs.

- [MTA Subway Stations](https://data.ny.gov/Transportation/MTA-Subway-Stations/39hk-dx4f)
- [MTA Subway Stations and Complexes](https://data.ny.gov/Transportation/MTA-Subway-Stations-and-Complexes/5f5g-n3cz)
- [MTA Subway Service Lines](https://catalog.data.gov/dataset/mta-subway-service-lines)
- [NYC DCP shoreline-clipped borough boundaries](https://www.nyc.gov/content/planning/pages/resources/datasets/borough-boundaries)

Turn on **Streets & boroughs** in the lower-right corner of the map to show borough names and outlines. Highways have the widest lines, with progressively thinner lines for arterial roads, collector roads, neighborhood streets, and service roads. Smaller streets and their names appear as you zoom in. The toggle starts off and only requests street tiles and label glyphs when enabled. The local subway map and borough geography remain available if the tile provider is unreachable. [OpenFreeMap](https://openfreemap.org/) · [OpenMapTiles](https://openmaptiles.org/) · [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

Run `npm run prepare:geography` to refresh the sources or run `npm run prepare:geography -- <directory>` with archived copies named `stations.json`, `complexes.json`, `routes.geojson`, and `boroughs.geojson`. The script retains source positions, simplifies source linework at a small tolerance, and writes the local assets. Review the resulting diff before release. Run `npm run test:geography` to verify the snapshot. The map is a static research reference. Live service and accessibility can change.

## Research publications

In the Subliminal Engine, validate and approve the release after reviewing privacy thresholds and media redistribution permissions. Then run `npm run import:publication -- <approved-release-directory>` in this repository. The importer verifies the v2 schema, approval state, file inventory, checksums and media references before staging and activating the release. It preserves the exact artifact bytes. Run `npm run validate:publication` before submitting the release PR.

The browser reads the active pointer, manifest, station groups and summaries. Station stimuli, approved media, feelings, and model artifacts load on demand. Groups use official IDs when provided and verified against the geography. Six legacy groups have a checked crosswalk, including Canal Street Broadway N/Q (MTA station 19) and Lexington Avenue 6 (station 410) within complex 623. Any unmatched groups remain labeled in Analytics. Suppressed and missing cells are displayed as unavailable.

The Phase I gallery uses the checked-in release for observations and a pinned copy of the public GitHub stimuli for missing gallery media. Canal photographs originally labeled “Lex” appear in the N/Q gallery per the researcher’s correction. Audio is identified as provisional where the release has no verified recording. Never add engine databases or participant data to this public repository. [Public stimuli repository](https://github.com/Airbus-A330/stimuli-repo)

## Contributions

The production form is opt-in through Vercel. It requires a private Blob token, a Turnstile widget and secret, the production hostname, and a rate-limit salt. The upload endpoint verifies origin, IP, station, size, photo signature, consent and the Turnstile result. It limits requests per IP with private Blob counters. The Preview function stays disabled.

Submissions use random IDs under `pending/`. A photograph becomes available for review once its sibling `metadata.json` exists. With the private Blob token available in your local environment, run `npm run submissions:review -- list`, then `npm run submissions:review -- download <id> <private-directory>` to export the metadata and verify the photograph’s SHA-256 before saving it. Record a private decision with `npm run submissions:review -- mark <id> <approved|rejected>`. Use `npm run submissions:review -- delete <id> --confirm` when the project’s retention process calls for permanent deletion. Check for unfinished uploads before removing any orphan photographs through the private Blob dashboard.

A review decision records a private disposition. Public redistribution still requires the contributor’s separate permission and the engine’s release review. Submissions do not enter the analytics publication automatically.
