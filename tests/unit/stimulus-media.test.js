import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { URL } from "node:url";
import { stimulusMedia } from "../../src/stimulus-media.js";

const releaseId = "phase1-dashboard-v2";
const publication = {
  manifest: { releaseId },
  media: (path) => path ?? null,
};
const { stimuli } = JSON.parse(
  await readFile(
    new URL(
      `../../public/data/releases/${releaseId}/stimuli.json`,
      import.meta.url,
    ),
    "utf8",
  ),
);

test("the Phase I gallery uses pinned media and displays corrected Canal photos with N/Q", () => {
  const resolved = stimuli.map((item) => stimulusMedia(publication, item));
  assert.equal(resolved.filter(({ image }) => image).length, 25);
  assert.equal(
    resolved.filter(({ audio, provisionalAudio }) => audio && provisionalAudio)
      .length,
    8,
  );
  assert.equal(
    resolved.filter(({ correctedGroup }) => correctedGroup).length,
    5,
  );
  for (const entry of resolved.filter(({ correctedGroup }) => correctedGroup)) {
    assert.equal(entry.groupId, "canal-broadway-nq");
    assert.match(
      entry.image,
      /^https:\/\/raw\.githubusercontent\.com\/Airbus-A330\/stimuli-repo\/[a-f0-9]{40}\/image\/Canal%20St\./,
    );
  }
  assert.equal(stimuli.find(({ id }) => id === 21).groupId, "canal-lex-6");
  const nassau = resolved[stimuli.findIndex(({ id }) => id === 29)];
  assert.equal(nassau.groupId, "canal-broadway-nq");
  assert.match(
    nassau.audio,
    /\/audio\/Canal%20St%20\(Nassau\)%20-%20Audio\.mp3$/,
  );
});

test("manifested media takes precedence and other releases cannot inherit GitHub paths", () => {
  const item = stimuli[0];
  const image = "/media/published.webp";
  assert.equal(
    stimulusMedia(publication, { ...item, media: { display: image } }).image,
    image,
  );
  const later = { ...publication, manifest: { releaseId: "another-release" } };
  assert.equal(stimulusMedia(later, item).image, null);
});
