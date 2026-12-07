export const routes = {
  1: "#ee352e",
  2: "#ee352e",
  3: "#ee352e",
  4: "#00933c",
  5: "#00933c",
  6: "#00933c",
  7: "#b933ad",
  A: "#0039a6",
  C: "#0039a6",
  E: "#0039a6",
  B: "#ff6319",
  D: "#ff6319",
  F: "#ff6319",
  M: "#ff6319",
  G: "#6cbe45",
  J: "#996633",
  Z: "#996633",
  L: "#a7a9ac",
  N: "#fccc0a",
  Q: "#fccc0a",
  R: "#fccc0a",
  W: "#fccc0a",
  S: "#808183",
  SIR: "#0039a6",
};

export const routeOrder = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "A",
  "C",
  "E",
  "B",
  "D",
  "F",
  "M",
  "G",
  "J",
  "Z",
  "L",
  "N",
  "Q",
  "R",
  "W",
  "S",
  "SIR",
];
export const boroughOrder = [
  "Manhattan",
  "Brooklyn",
  "Queens",
  "Bronx",
  "Staten Island",
];
export const satisfactionColors = [
  "#90aabc",
  "#658eae",
  "#416d9c",
  "#2d5180",
  "#23385c",
];
export const researchMapping = {
  "atlantic-dnr": { stationId: "27", complexId: "617" },
  "canal-broadway-nq": { stationId: "19", complexId: "623" },
  "canal-lex-6": { stationId: "410", complexId: "623" },
  "dekalb-bqr": { stationId: "26", complexId: "26" },
  "seventh-ebd": { stationId: "277", complexId: "277" },
  "spring-ce": { stationId: "168", complexId: "168" },
};

const localBase = import.meta.env?.BASE_URL ?? "/";
const requests = new Map();
const releaseIdPattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,62}[a-zA-Z0-9_-]$/;
const artifactPattern =
  /^(?:[a-z0-9-]+\.json|analytics\/[a-z0-9-]+\.json|media\/[1-9][0-9]*-[a-f0-9]{64}-(?:(?:thumbnail|display)\.webp|audio\.mp3))$/;

async function getAsset(path, optional = false) {
  const response = await globalThis.fetch(`${localBase}${path}`, {
    headers: { Accept: "application/json" },
  });
  if (
    optional &&
    (response.status === 404 ||
      (response.ok &&
        response.headers.get("content-type")?.includes("text/html")))
  )
    return null;
  if (!response.ok) throw new Error(`Could not load ${path}`);
  return response;
}

function cached(key, loader) {
  if (!requests.has(key))
    requests.set(
      key,
      loader().catch((error) => {
        requests.delete(key);
        throw error;
      }),
    );
  return requests.get(key);
}

export function getStations() {
  return cached("stations", async () =>
    (await getAsset("geography/stations.geojson")).json(),
  );
}

export function getGeography() {
  return cached("geography", async () => {
    const [stations, tracks, boroughs] = await Promise.all([
      getStations(),
      cached("tracks", async () =>
        (await getAsset("geography/routes.geojson")).json(),
      ),
      cached("boroughs", async () =>
        (await getAsset("cartography/boroughs.geojson")).json(),
      ),
    ]);
    return { stations, tracks, boroughs };
  });
}

async function hexHash(bytes) {
  const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (number) =>
    number.toString(16).padStart(2, "0"),
  ).join("");
}

export function getPublication() {
  return cached("publication", async () => {
    const response = await getAsset("data/active-release.json", true);
    if (!response) return null;
    const { releaseId } = await response.json();
    if (typeof releaseId !== "string" || !releaseIdPattern.test(releaseId))
      throw new Error("Invalid release pointer");
    const prefix = `data/releases/${releaseId}/`;
    const manifest = await (await getAsset(`${prefix}manifest.json`)).json();
    if (
      manifest.publicationSchemaVersion !== "2.0.0" ||
      manifest.publicationStatus !== "approved" ||
      manifest.releaseId !== releaseId ||
      !manifest.approvedAt ||
      !Array.isArray(manifest.artifacts)
    ) {
      throw new Error("An approved publication could not be loaded");
    }
    const artifacts = new Map();
    for (const { path, sha256 } of manifest.artifacts) {
      if (
        !artifactPattern.test(path) ||
        !/^[a-f0-9]{64}$/.test(sha256) ||
        artifacts.has(path)
      ) {
        throw new Error("Invalid release artifact inventory");
      }
      artifacts.set(path, sha256);
    }
    const json = (path) =>
      cached(`${releaseId}:${path}`, async () => {
        if (!artifacts.has(path))
          throw new Error(`Missing release artifact ${path}`);
        const bytes = await (await getAsset(prefix + path)).arrayBuffer();
        if (
          globalThis.crypto?.subtle &&
          (await hexHash(bytes)) !== artifacts.get(path)
        ) {
          throw new Error(`Checksum mismatch for ${path}`);
        }
        const document = JSON.parse(new globalThis.TextDecoder().decode(bytes));
        if (document.schemaVersion !== "2.0.0")
          throw new Error(`Invalid artifact schema ${path}`);
        return document;
      });
    const media = (path) =>
      path?.startsWith("media/") && artifacts.has(path)
        ? `${localBase}${prefix}${path}`
        : null;
    const [groups, summaries] = await Promise.all([
      json("stations.json"),
      json("station-summaries.json"),
    ]);
    return {
      manifest,
      json,
      media,
      groups: groups.stationGroups,
      summaries: summaries.summaries,
    };
  });
}

export function matchResearch(groups, stations) {
  const byStation = new Map(
    stations.map((station) => [
      station.properties.stationId,
      station.properties,
    ]),
  );
  const mapped = new Map();
  const unresolved = [];
  for (const group of groups) {
    const fallback = researchMapping[group.groupId];
    const station = byStation.get(
      group.officialStationId ?? fallback?.stationId,
    );
    const expectedComplex =
      group.officialComplexId ??
      (!group.officialStationId ? fallback?.complexId : null);
    const groupRoutes = group.lineGroup.split(/[\s/]+/).filter(Boolean);
    const compatible = (candidate) =>
      (!expectedComplex || expectedComplex === candidate.complexId) &&
      groupRoutes.every((route) => candidate.services.includes(route));
    const candidates =
      !station && !group.officialStationId && expectedComplex
        ? [...byStation.values()].filter(compatible)
        : [];
    const match =
      station && compatible(station)
        ? station
        : candidates.length === 1
          ? candidates[0]
          : null;
    if (match) {
      if (!mapped.has(match.stationId)) mapped.set(match.stationId, []);
      mapped.get(match.stationId).push(group);
    } else {
      unresolved.push(group);
    }
  }
  return { mapped, unresolved };
}

export function filterStations(features, query, borough, service) {
  const matches = stationSearch(query);
  return features.filter(
    ({ properties: p }) =>
      (!borough || p.borough === borough) &&
      (!service || p.services.includes(service)) &&
      matches(p),
  );
}

export function stationSearch(query) {
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  return (station) => {
    if (!terms.length) return true;
    const text = normalizeSearch(
      [
        station.name,
        station.complexName,
        station.borough,
        station.line,
        station.stationId,
        station.gtfsId,
      ].join(" "),
    );
    return terms.every((term) => text.includes(term));
  };
}

export function stationOptions(features = []) {
  return features.map(({ properties }) => ({
    ...properties,
    id: properties.stationId,
  }));
}

function normalizeSearch(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(
      /\b(street|avenue|boulevard)\b/g,
      (full) => ({ street: "st", avenue: "av", boulevard: "blvd" })[full],
    )
    .trim();
}

export function score(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : "—";
}

export function coverageStatus(rows) {
  if (!rows.length) return "unobserved";
  if (
    rows.some(
      (row) =>
        Number.isFinite(row.comfort) ||
        Number.isFinite(row.safety) ||
        Number.isFinite(row.satisfaction),
    )
  )
    return "observed";
  if (rows.some((row) => row.exposureCount > 0)) return "suppressed";
  if (rows.some((row) => row.hasApprovedPredictions)) return "predicted";
  return "registered";
}
