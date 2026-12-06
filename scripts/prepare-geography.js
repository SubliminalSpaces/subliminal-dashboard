import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { URL } from "node:url";

const root = new URL("../public/", import.meta.url);
const input = process.argv[2];
const sources = {
  stations: [
    "stations.json",
    "https://data.ny.gov/resource/39hk-dx4f.json?$limit=5000",
  ],
  complexes: [
    "complexes.json",
    "https://data.ny.gov/resource/5f5g-n3cz.json?$limit=5000",
  ],
  routes: [
    "routes.geojson",
    "https://data.ny.gov/resource/s692-irgq.geojson?$limit=5000",
  ],
  boroughs: [
    "boroughs.geojson",
    "https://services7.arcgis.com/HDgMIJDCbHtnomY9/ArcGIS/rest/services/NYC_Borough_Boundaries/FeatureServer/0/query?where=1%3D1&outFields=BoroName&outSR=4326&f=geojson",
  ],
};

async function get([name, url]) {
  if (input) return JSON.parse(await readFile(join(input, name), "utf8"));
  const response = await globalThis.fetch(url, {
    signal: globalThis.AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
  return response.json();
}

const borough = {
  M: "Manhattan",
  Bk: "Brooklyn",
  Q: "Queens",
  Bx: "Bronx",
  SI: "Staten Island",
};
const aliases = { "5 Peak": "5" };
const position = (pair) =>
  pair.slice(0, 2).map((value) => Number(Number(value).toFixed(6)));
const collection = (features) => ({ type: "FeatureCollection", features });
const feature = (properties, type, coordinates) => ({
  type: "Feature",
  properties,
  geometry: { type, coordinates },
});

function distanceSquared([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length
    ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length))
    : 0;
  return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2;
}

function simplify(points, tolerance) {
  const last = points.length - 1;
  const keep = new Set([0, last]);
  const pending = [[0, last]];
  while (pending.length) {
    const [start, end] = pending.pop();
    let farthest = -1;
    let error = tolerance ** 2;
    for (let index = start + 1; index < end; index += 1) {
      const distance = distanceSquared(
        points[index],
        points[start],
        points[end],
      );
      if (distance > error) {
        error = distance;
        farthest = index;
      }
    }
    if (farthest !== -1) {
      keep.add(farthest);
      pending.push([start, farthest], [farthest, end]);
    }
  }
  return points.filter((_, index) => keep.has(index)).map(position);
}

const [stations, complexes, routes, boroughs] = await Promise.all(
  Object.values(sources).map(get),
);
if (
  stations.length < 450 ||
  complexes.length < 400 ||
  routes.features.length < 25 ||
  boroughs.features.length !== 5
) {
  throw new Error("An official source returned an incomplete snapshot");
}
const complexesById = new Map(complexes.map((item) => [item.complex_id, item]));
const stationById = new Map();
for (const row of stations) {
  const complex = complexesById.get(row.complex_id);
  if (!complex || !borough[row.borough] || !row.georeference?.coordinates) {
    throw new Error(
      `Unrecognized station data for MTA station ${row.station_id}`,
    );
  }
  const candidate = feature(
    {
      stationId: row.station_id,
      complexId: row.complex_id,
      gtfsId: row.gtfs_stop_id,
      name: row.stop_name,
      complexName: complex.stop_name,
      borough: borough[row.borough],
      services: row.daytime_routes.trim().split(/\s+/),
      line: row.line,
      accessibility: Number(row.ada),
      structure: row.structure,
    },
    "Point",
    position(row.georeference.coordinates),
  );
  const existing = stationById.get(row.station_id);
  if (existing) {
    const p = existing.properties;
    if (
      p.complexId !== candidate.properties.complexId ||
      p.name !== candidate.properties.name ||
      existing.geometry.coordinates.some(
        (value, index) => value !== candidate.geometry.coordinates[index],
      )
    ) {
      throw new Error(
        `Conflicting positions for MTA station ${row.station_id}`,
      );
    }
    p.services = [
      ...new Set([...p.services, ...candidate.properties.services]),
    ];
    p.gtfsId += ` / ${candidate.properties.gtfsId}`;
    p.line += ` / ${candidate.properties.line}`;
    if (p.accessibility !== candidate.properties.accessibility)
      p.accessibility = 2;
  } else {
    stationById.set(row.station_id, candidate);
  }
}
const stationFeatures = [...stationById.values()];

const routeLines = new Map();
for (const { properties, geometry } of routes.features) {
  const routeId = aliases[properties.service] ?? properties.service;
  if (!routeLines.has(routeId)) routeLines.set(routeId, []);
  if (!["LineString", "MultiLineString"].includes(geometry.type)) {
    throw new Error(`Unexpected geometry for service ${routeId}`);
  }
  const lines =
    geometry.type === "LineString"
      ? [geometry.coordinates]
      : geometry.coordinates;
  for (const line of lines) {
    const coordinates = simplify(line, 0.000032);
    if (
      coordinates.length >= 2 &&
      coordinates.some(
        ([x, y]) => x !== coordinates[0][0] || y !== coordinates[0][1],
      )
    ) {
      routeLines.get(routeId).push(coordinates);
    }
  }
}
const routeFeatures = [...routeLines].map(([routeId, coordinates]) =>
  feature({ routeId }, "MultiLineString", coordinates),
);
const boroughFeatures = boroughs.features.map(({ properties, geometry }) => {
  const polygons =
    geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const simplified = polygons.map((polygon) =>
    polygon
      .map((ring) => simplify(ring, 0.00009))
      .map((ring, index) =>
        index === 0 && ring.length < 4 ? polygon[0].map(position) : ring,
      )
      .filter((ring) => ring.length >= 4),
  );
  return feature({ name: properties.BoroName }, "MultiPolygon", simplified);
});
const outputs = [
  ["geography/stations.geojson", stationFeatures],
  ["geography/routes.geojson", routeFeatures],
  ["cartography/boroughs.geojson", boroughFeatures],
];
for (const directory of ["geography/", "cartography/"])
  await mkdir(new URL(directory, root), { recursive: true });
for (const [name, features] of outputs)
  await writeFile(
    new URL(name, root),
    JSON.stringify(collection(features)) + "\n",
  );
process.stdout.write(
  `Prepared ${stationFeatures.length} stations and ${routeFeatures.length} MTA services.\n`,
);
