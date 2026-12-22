import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { URL } from "node:url";
import {
  platformAngles,
  platformFootprints,
  platformTransfers,
} from "../../src/map-platforms.js";

async function geography(name) {
  return JSON.parse(
    await readFile(
      new URL(`../../public/geography/${name}.geojson`, import.meta.url),
      "utf8",
    ),
  ).features;
}

test("schematic platform connections follow official complex membership", async () => {
  const stations = await geography("stations");
  const atlantic = stations.filter(
    ({ properties }) => properties.complexId === "617",
  );
  assert.equal(atlantic.length, 3);
  assert.equal(platformTransfers(atlantic).features.length, 2);
  assert.equal(platformTransfers(atlantic.slice(0, 1)).features.length, 0);
  const unrelated = stations.find(
    ({ properties }) => properties.complexId !== "617",
  );
  assert.deepEqual(platformTransfers([atlantic[0], unrelated]).features, []);
  const angles = platformAngles(stations, await geography("routes"));
  assert.equal(angles.size, stations.length);
  assert.ok([...angles.values()].every(Number.isFinite));
  const footprints = platformFootprints(atlantic, angles).features;
  assert.equal(footprints.length, 3);
  for (const footprint of footprints) {
    assert.equal(footprint.geometry.type, "Polygon");
    const [ring] = footprint.geometry.coordinates;
    assert.equal(ring.length, 5);
    assert.deepEqual(ring[0], ring[4]);
  }
});
