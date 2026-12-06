import assert from "node:assert/strict";
import { test } from "node:test";
import { URL } from "node:url";
import { createServer } from "vite";

test("the dev server serves the dashboard and the disabled submission API", async (t) => {
  const server = await createServer({
    logLevel: "silent",
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => server.close());
  await server.listen(0);
  const [origin] = server.resolvedUrls.local;

  const headers = { Connection: "close" };
  const page = await globalThis.fetch(origin, { headers });
  assert.equal(page.status, 200);
  assert.match(
    await page.text(),
    /<script type="module" src="\/src\/main\.jsx">/,
  );
  const entry = await globalThis.fetch(new URL("/src/main.jsx", origin), {
    headers,
  });
  assert.equal(entry.status, 200);
  assert.match(await entry.text(), /createRoot/);

  for (const path of ["/api/submissions?test=1", "/api/submissions/upload"]) {
    const response = await globalThis.fetch(new URL(path, origin), {
      method: "POST",
      headers,
    });
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), {
      error: "Submissions are disabled.",
    });
  }
});
