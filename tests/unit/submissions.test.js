import assert from "node:assert/strict";
import { test } from "node:test";
import submissions from "../../api/submissions.js";
import { Buffer } from "node:buffer";
import {
  imageType,
  submissionConfiguration,
} from "../../server/submissions.js";

test("the submission handler fails closed with a non-cacheable response", async () => {
  const headers = {};
  const response = {
    setHeader(name, value) {
      headers[name] = value;
    },
    end(body) {
      this.body = JSON.parse(body);
    },
  };
  await submissions({ method: "POST" }, response);

  assert.equal(response.statusCode, 503);
  assert.deepEqual(headers, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
  });
  assert.deepEqual(response.body, { error: "Submissions are disabled." });
});

test("submission settings fail closed in Preview and when credentials are incomplete", () => {
  const env = {
    VERCEL_ENV: "production",
    SUBMISSIONS_ENABLED: "true",
    BLOB_READ_WRITE_TOKEN: "test",
    TURNSTILE_SECRET_KEY: "test",
    SUBMISSIONS_HOSTNAME: "example.test",
    SUBMISSIONS_RATE_SALT: "test",
    VITE_TURNSTILE_SITE_KEY: "test",
  };
  assert.ok(submissionConfiguration(env));
  assert.equal(
    submissionConfiguration({ ...env, VERCEL_ENV: "preview" }),
    null,
  );
  assert.equal(
    submissionConfiguration({ ...env, BLOB_READ_WRITE_TOKEN: "" }),
    null,
  );
});

test("allows a photo only when its binary signature matches its media type", () => {
  const jpeg = Buffer.from([255, 216, 255, 224, 0, 16, 255, 217]);
  assert.equal(imageType(jpeg, "image/jpeg"), "jpg");
  assert.equal(imageType(jpeg, "image/png"), null);
  assert.equal(imageType(Buffer.from("<html>"), "image/jpeg"), null);
});
