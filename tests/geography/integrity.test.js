import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { checkGeography } from "../../scripts/check-data.js";

function collection(properties, geometry) {
  return {
    type: "FeatureCollection",
    features: [{ type: "Feature", properties, geometry }],
  };
}

test("validates paired geography and rejects duplicate IDs and invalid geometries", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "dashboard-geography-"));
  t.after(() => rm(directory, { force: true, recursive: true }));
  const stations = collection(
    { stationId: "test-station" },
    { type: "Point", coordinates: [-74, 40] },
  );
  const routes = collection(
    { routeId: "test-route" },
    {
      type: "MultiLineString",
      coordinates: [
        [
          [-74, 40],
          [-73, 41],
        ],
      ],
    },
  );
  const write = (name, data) =>
    writeFile(join(directory, name), JSON.stringify(data));
  assert.equal(await checkGeography(directory), false);
  await write("stations.geojson", stations);
  await assert.rejects(checkGeography(directory), /routes.geojson/);
  await write("routes.geojson", routes);
  assert.equal(await checkGeography(directory), true);

  stations.features.push(stations.features[0]);
  await write("stations.geojson", stations);
  await assert.rejects(checkGeography(directory), /Duplicate stationId/);
  stations.features.pop();
  stations.features[0].geometry.coordinates[1] = 95;
  await write("stations.geojson", stations);
  await assert.rejects(
    checkGeography(directory),
    /Invalid geometry for stationId/,
  );

  stations.features[0].geometry.coordinates[1] = 40;
  await write("stations.geojson", stations);
  routes.features[0].geometry.coordinates = [
    [
      [-74, 40],
      [-74, 40],
    ],
  ];
  await write("routes.geojson", routes);
  await assert.rejects(
    checkGeography(directory),
    /Invalid geometry for routeId/,
  );
});
