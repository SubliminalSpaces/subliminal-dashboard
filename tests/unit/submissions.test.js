import assert from "node:assert/strict";
import { test } from "node:test";
import submissions from "../../api/submissions.js";

test("the submission handler fails closed with a non-cacheable response", () => {
  const headers = {};
  const response = {
    setHeader(name, value) {
      headers[name] = value;
    },
    end(body) {
      this.body = JSON.parse(body);
    },
  };
  submissions({ method: "POST" }, response);

  assert.equal(response.statusCode, 503);
  assert.deepEqual(headers, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
  });
  assert.deepEqual(response.body, { error: "Submissions are disabled." });
});
