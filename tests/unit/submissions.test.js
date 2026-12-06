import assert from "node:assert/strict";
import { test } from "node:test";
import submissions from "../../api/submissions.js";

test("the submission handler fails closed with a non-cacheable response", () => {
  const result = {};
  submissions(
    { method: "POST" },
    {
      setHeader(name, value) {
        result[name] = value;
      },
      status(code) {
        result.status = code;
        return this;
      },
      json(body) {
        result.body = body;
      },
    },
  );
  assert.deepEqual(result, {
    "Cache-Control": "no-store",
    status: 503,
    body: { error: "Submissions are disabled." },
  });
});
