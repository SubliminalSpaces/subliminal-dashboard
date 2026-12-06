import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import Ajv from "ajv";
import {
  artifactSchemas,
  publicationManifestV2,
} from "./publication-schema.js";

const ajv = new Ajv({
  allErrors: true,
  formats: {
    "date-time": (value) =>
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) &&
      Number.isFinite(Date.parse(value)),
  },
});
const manifestSchema = ajv.compile(publicationManifestV2);
const artifactValidators = new Map(
  Object.entries(artifactSchemas).map(([file, schema]) => [
    file,
    ajv.compile(schema),
  ]),
);
const releaseId = new RegExp(
  publicationManifestV2.properties.releaseId.pattern,
);
const mediaPath =
  /^media\/[1-9][0-9]*-[a-f0-9]{64}-(?:(?:thumbnail|display)\.webp|audio\.mp3)$/;
const activeFile = "active-release.json";
const manifestFile = "manifest.json";

async function entries(directory, optional = false) {
  const info = await lstat(directory).catch((error) => {
    if (optional && error.code === "ENOENT") return null;
    throw error;
  });
  if (!info) return [];
  assert(info.isDirectory(), `Expected a real directory: ${directory}`);
  return readdir(directory, { withFileTypes: true });
}

async function files(directory) {
  const names = [];
  for (const entry of await entries(directory)) {
    if (entry.isFile()) {
      names.push(entry.name);
    } else if (entry.isDirectory()) {
      const nested = await files(join(directory, entry.name));
      names.push(...nested.map((name) => `${entry.name}/${name}`));
    } else {
      throw new Error(`Unexpected file type: ${join(directory, entry.name)}`);
    }
  }
  return names;
}

function parseDocument(bytes, validator, file) {
  const data = JSON.parse(bytes);
  assert(validator(data), `${file}: ${ajv.errorsText(validator.errors)}`);
  return data;
}

export async function validateRelease(directory, expectedId) {
  const bundleFiles = new Set(await files(directory));
  assert(bundleFiles.delete(manifestFile), "Missing publication manifest");
  const manifest = parseDocument(
    await readFile(join(directory, manifestFile)),
    manifestSchema,
    manifestFile,
  );
  assert.equal(
    manifest.releaseId,
    expectedId,
    "Release ID must match its directory",
  );
  assert.equal(
    manifest.publicationStatus,
    "approved",
    "Publication must be approved",
  );
  assert(manifest.approvedAt, "Missing publication approval timestamp");

  const artifacts = new Map(
    manifest.artifacts.map(({ path, sha256 }) => [path, sha256]),
  );
  assert.equal(
    artifacts.size,
    manifest.artifacts.length,
    "Duplicate artifact path",
  );
  for (const file of artifactValidators.keys()) {
    assert(artifacts.has(file), `Missing required artifact: ${file}`);
  }

  let stimuli;
  const media = new Set();
  for (const [file, expectedHash] of artifacts) {
    const validator = artifactValidators.get(file);
    assert(
      validator || mediaPath.test(file),
      `Unexpected artifact path: ${file}`,
    );
    assert(bundleFiles.delete(file), `Missing artifact: ${file}`);
    const bytes = await readFile(join(directory, file));
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      expectedHash,
      `Checksum mismatch: ${file}`,
    );
    if (validator) {
      const document = parseDocument(bytes, validator, file);
      if (file === "stimuli.json") stimuli = document.stimuli;
    } else {
      media.add(file);
    }
  }
  assert.equal(
    bundleFiles.size,
    0,
    `Unlisted publication files: ${[...bundleFiles].join(", ")}`,
  );
  const referencedMedia = new Set(
    stimuli.flatMap(({ id, media, modality, mediaVerification }) => {
      if (!media) return [];
      assert.equal(
        mediaVerification,
        "verified",
        `Unverified media for stimulus ${id}`,
      );
      assert.equal(
        Boolean(media.audio),
        modality === "audio",
        `Media modality mismatch for stimulus ${id}`,
      );
      const paths = [media.thumbnail, media.display, media.audio].filter(
        Boolean,
      );
      assert(
        paths.every((path) => path.startsWith(`media/${id}-`)),
        `Media path does not match stimulus ${id}`,
      );
      return paths;
    }),
  );
  assert.deepEqual(
    referencedMedia,
    media,
    "Media files must match the stimulus references",
  );
}

export async function checkPublications(directory) {
  const root = await entries(directory, true);
  if (!root.length) return 0;
  assert.equal(
    root.length,
    2,
    "Public data must contain only the active pointer and releases",
  );
  assert(
    root.some((entry) => entry.name === activeFile && entry.isFile()),
    "Missing active release pointer",
  );
  const pointer = JSON.parse(
    await readFile(join(directory, activeFile), "utf8"),
  );
  assert(
    pointer &&
      Object.keys(pointer).length === 1 &&
      typeof pointer.releaseId === "string" &&
      releaseId.test(pointer.releaseId),
    "Invalid active release pointer",
  );

  const releasesDirectory = join(directory, "releases");
  const releases = await entries(releasesDirectory);
  assert(
    releases.some(({ name }) => name === pointer.releaseId),
    "Active release is missing",
  );
  for (const release of releases) {
    assert(
      release.isDirectory() &&
        releaseId.test(release.name) &&
        !/^synthetic[-_]/i.test(release.name),
      `Invalid release entry: ${release.name}`,
    );
    await validateRelease(join(releasesDirectory, release.name), release.name);
  }
  return releases.length;
}

function validPosition(position) {
  if (!Array.isArray(position) || position.length !== 2) return false;
  const [longitude, latitude] = position;
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  );
}

function validLine(line) {
  return (
    Array.isArray(line) &&
    line.length >= 2 &&
    line.every(validPosition) &&
    line.some(([x, y]) => x !== line[0][0] || y !== line[0][1])
  );
}

function checkFeatures(collection, key, validGeometry) {
  assert(
    collection?.type === "FeatureCollection" &&
      Array.isArray(collection.features) &&
      collection.features.length > 0,
    `Expected a nonempty GeoJSON FeatureCollection for ${key}`,
  );
  const ids = new Set();
  for (const feature of collection.features) {
    const id = feature?.properties?.[key];
    assert(
      feature?.type === "Feature" && typeof id === "string" && id.trim(),
      `Invalid ${key}`,
    );
    assert(!ids.has(id), `Duplicate ${key}: ${id}`);
    assert(
      validGeometry(feature.geometry),
      `Invalid geometry for ${key} ${id}`,
    );
    ids.add(id);
  }
}

export async function checkGeography(directory) {
  const root = await entries(directory, true);
  if (!root.length) return false;
  assert(
    root.every((entry) => entry.isFile()),
    "Expected regular geography files",
  );
  assert.deepEqual(root.map(({ name }) => name).sort(), [
    "routes.geojson",
    "stations.geojson",
  ]);
  const stations = JSON.parse(
    await readFile(join(directory, "stations.geojson"), "utf8"),
  );
  const routes = JSON.parse(
    await readFile(join(directory, "routes.geojson"), "utf8"),
  );
  checkFeatures(
    stations,
    "stationId",
    (geometry) =>
      geometry?.type === "Point" && validPosition(geometry.coordinates),
  );
  checkFeatures(routes, "routeId", (geometry) => {
    if (geometry?.type === "LineString") return validLine(geometry.coordinates);
    return (
      geometry?.type === "MultiLineString" &&
      Array.isArray(geometry.coordinates) &&
      geometry.coordinates.length > 0 &&
      geometry.coordinates.every(validLine)
    );
  });
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));
  await entries(publicDirectory, true);
  switch (process.argv[2]) {
    case "publication": {
      const count = await checkPublications(join(publicDirectory, "data"));
      process.stdout.write(
        count
          ? `Validated ${count} approved publication bundle(s).\n`
          : "No public research bundles present.\n",
      );
      break;
    }
    case "geography": {
      const present = await checkGeography(join(publicDirectory, "geography"));
      assert(
        present,
        "The atlas requires verified station and route geography",
      );
      const basemap = JSON.parse(
        await readFile(
          join(publicDirectory, "cartography/boroughs.geojson"),
          "utf8",
        ),
      );
      checkFeatures(
        basemap,
        "name",
        (geometry) =>
          geometry?.type === "MultiPolygon" &&
          geometry.coordinates.length &&
          geometry.coordinates.every(
            (polygon) =>
              polygon.length &&
              polygon.every(
                (ring) => ring.length >= 4 && ring.every(validPosition),
              ),
          ),
      );
      assert.equal(
        basemap.features.length,
        5,
        "The basemap must cover all five boroughs",
      );
      process.stdout.write(
        "Validated static geography and shoreline basemap.\n",
      );
      break;
    }
    default:
      throw new Error(
        "Usage: node scripts/check-data.js publication|geography",
      );
  }
}
