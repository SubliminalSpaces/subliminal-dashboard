import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { URL } from "node:url";
import {
  boroughOrder,
  filterStations,
  matchResearch,
  researchMapping,
  routeOrder,
} from "../../src/data.js";

const readGeo = async (path) =>
  JSON.parse(
    await readFile(new URL(`../../public/${path}`, import.meta.url), "utf8"),
  );

test("the shipped atlas has all five boroughs and service geometry for every station service", async () => {
  const [stations, routes, boroughs] = await Promise.all([
    readGeo("geography/stations.geojson"),
    readGeo("geography/routes.geojson"),
    readGeo("cartography/boroughs.geojson"),
  ]);
  assert(stations.features.length >= 450);
  assert.deepEqual(
    new Set(boroughs.features.map(({ properties }) => properties.name)),
    new Set(boroughOrder),
  );
  assert.deepEqual(
    new Set(stations.features.map(({ properties }) => properties.borough)),
    new Set(boroughOrder),
  );
  assert.deepEqual(
    new Set(stations.features.flatMap(({ properties }) => properties.services)),
    new Set(routeOrder),
  );
  const serviceGeometry = new Set(
    routes.features.map(({ properties }) => properties.routeId),
  );
  for (const route of routeOrder) {
    if (route === "S")
      assert(["SF", "SR", "ST"].every((id) => serviceGeometry.has(id)));
    else
      assert(serviceGeometry.has(route), `Missing route geometry for ${route}`);
  }
});

test("Canal Street search and research mappings preserve separate nearby station groups", async () => {
  const { features } = await readGeo("geography/stations.geojson");
  const results = filterStations(features, "Canal Street", "Manhattan", "6");
  assert.deepEqual(
    results.map(({ properties }) => properties.stationId),
    ["410"],
  );
  const eligible = [
    ["atlantic-dnr", "D/N/R"],
    ["canal-broadway-nq", "N/Q"],
    ["canal-lex-6", "6"],
    ["dekalb-bqr", "B/Q/R"],
    ["seventh-ebd", "E/B/D"],
    ["spring-ce", "C/E"],
  ].map(([groupId, lineGroup]) => ({ groupId, lineGroup }));
  const { mapped, unresolved } = matchResearch(
    [...eligible, { groupId: "unknown", lineGroup: "J/Z" }],
    features,
  );
  assert.equal(mapped.get("410")[0].groupId, "canal-lex-6");
  assert.equal(mapped.get("19")[0].groupId, "canal-broadway-nq");
  assert(!mapped.has("104"));
  assert.equal(mapped.size, Object.keys(researchMapping).length);
  assert.deepEqual(
    unresolved.map(({ groupId }) => groupId),
    ["unknown"],
  );
});
