import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { Readable } from "node:stream";
import { test } from "node:test";
import { acceptSubmission } from "../../server/submissions.js";

const config = { hostname: "example.test" };
const stationIds = new Set(["410"]);

async function request(fields = {}) {
  const form = new globalThis.FormData();
  const values = {
    stationId: "410",
    description: "Tile and signage",
    researchConsent: "yes",
    turnstile: "test",
    ...fields,
  };
  for (const [key, value] of Object.entries(values)) form.set(key, value);
  const bytes = Buffer.from([255, 216, 255, 224, 0, 16, 255, 217]);
  form.set(
    "photo",
    new globalThis.Blob([bytes], { type: "image/jpeg" }),
    "photo.jpg",
  );
  const response = new globalThis.Response(form);
  const incoming = Readable.from([Buffer.from(await response.arrayBuffer())]);
  incoming.headers = {
    "content-type": response.headers.get("content-type"),
    "x-vercel-forwarded-for": "192.0.2.12",
    origin: "https://example.test",
  };
  return incoming;
}

test("requires a valid station, research consent, CAPTCHA and available rate slots before storing", async () => {
  const saved = [];
  const dependencies = {
    takeRateSlot: async () => true,
    verifyTurnstile: async () => true,
    storeSubmission: async (_photo, details) => saved.push(details),
  };
  for (const fields of [{ stationId: "missing" }, { researchConsent: "" }]) {
    assert.equal(
      (
        await acceptSubmission(
          await request(fields),
          stationIds,
          config,
          dependencies,
        )
      )[0],
      400,
    );
  }
  assert.equal(
    (
      await acceptSubmission(await request(), stationIds, config, {
        ...dependencies,
        verifyTurnstile: async () => false,
      })
    )[0],
    403,
  );
  assert.equal(
    (
      await acceptSubmission(await request(), stationIds, config, {
        ...dependencies,
        takeRateSlot: async () => false,
      })
    )[0],
    429,
  );
  assert.deepEqual(saved, []);
  assert.equal(
    (
      await acceptSubmission(await request(), stationIds, config, dependencies)
    )[0],
    201,
  );
  assert.equal(saved[0].stationId, "410");
  assert.equal(saved[0].publicDisplayPermission, false);
});
