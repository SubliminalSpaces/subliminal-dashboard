import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { checkPublications } from "../../scripts/check-data.js";

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "dashboard-publication-"));
  t.after(() => rm(root, { force: true, recursive: true }));
  const releaseId = "synthetic-test-release";
  const approvedAt = "2026-01-01T00:00:00Z";
  const release = join(root, "releases", releaseId);
  const manifest = {
    publicationSchemaVersion: "2.0.0",
    releaseId,
    generatedAt: approvedAt,
    approvedAt,
    phase: "test",
    datasetVersion: null,
    scoreAlgorithmVersion: "test",
    nlpExtractorVersion: "test",
    approvedModelVersion: null,
    publicationStatus: "approved",
    artifacts: [],
    privacy: {
      minParticipants: 3,
      minWordResponses: 3,
      wordPolicy: "phase1-taxonomy-keywords-only",
    },
    aggregation: {
      stationWeighting: "pooled-exposures",
      sisMethod: "legacy-population-z",
      stimulusSisPopulation: [],
      stationSisPopulation: [],
      scoreScales: {
        comfort: "test",
        safety: "test",
        satisfaction: "test",
        phase1Stress: "test",
        sis: "test",
      },
    },
  };
  const artifacts = {
    "stations.json": { stationGroups: [] },
    "station-summaries.json": { summaries: [] },
    "stimuli.json": { stimuli: [] },
    "observed-scores.json": { scoreAlgorithmVersion: "test", scores: [] },
    "predictions.json": { predictions: [] },
    "model-metadata.json": { approvedModels: [] },
    "analytics/feelings.json": {
      nlpExtractorVersion: "test",
      stimuli: [],
      stationGroups: [],
    },
    "analytics/score-distributions.json": {
      stimulusCount: 0,
      satisfaction: [],
    },
    "analytics/model-performance.json": { metrics: [] },
    "analytics/feature-importance.json": { models: [] },
  };

  await mkdir(release, { recursive: true });
  await writeFile(
    join(root, "active-release.json"),
    JSON.stringify({ releaseId }),
  );
  const saveManifest = () =>
    writeFile(join(release, "manifest.json"), JSON.stringify(manifest));
  async function writeArtifact(path, data) {
    const file = join(release, path);
    await mkdir(dirname(file), { recursive: true });
    const bytes = JSON.stringify({ schemaVersion: "2.0.0", ...data });
    await writeFile(file, bytes);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    manifest.artifacts = manifest.artifacts.filter(
      (artifact) => artifact.path !== path,
    );
    manifest.artifacts.push({ path, sha256 });
  }
  for (const [path, data] of Object.entries(artifacts))
    await writeArtifact(path, data);
  await saveManifest();
  return { root, release, manifest, saveManifest, writeArtifact };
}

test("accepts a complete, approved engine-schema bundle", async (t) => {
  const { root } = await fixture(t);
  assert.equal(await checkPublications(root), 1);
});

test("rejects previews and an invalid release pointer", async (t) => {
  const { root, manifest, saveManifest } = await fixture(t);
  manifest.publicationStatus = "preview";
  delete manifest.approvedAt;
  await saveManifest();
  await assert.rejects(checkPublications(root), /must be approved/);
  await writeFile(
    join(root, "active-release.json"),
    '{"releaseId":"../escape"}',
  );
  await assert.rejects(
    checkPublications(root),
    /Invalid active release pointer/,
  );
});

test("rejects changed bytes, schema violations with valid hashes, and undeclared files", async (t) => {
  const { root, release, saveManifest, writeArtifact } = await fixture(t);
  await writeFile(join(release, "stations.json"), "{}");
  await assert.rejects(checkPublications(root), /Checksum mismatch/);

  await writeArtifact("stations.json", {
    stationGroups: [{ groupId: "incomplete" }],
  });
  await saveManifest();
  await assert.rejects(checkPublications(root), /must have required property/);

  await writeArtifact("stations.json", { stationGroups: [] });
  await saveManifest();
  await writeFile(join(release, "unlisted.json"), "{}");
  await assert.rejects(checkPublications(root), /Unlisted publication files/);
});
