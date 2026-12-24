import assert from "node:assert/strict";
import test from "node:test";
import { createPreviewServer } from "./server.ts";

test("board-preview server enforces strict validation, safe prototype keys, 404s, and state guards", async () => {
  const { server } = createPreviewServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as { port: number };
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Serves HTML cleanly
    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    assert.ok((await home.text()).includes("Abould Autopilot"));

    // 2. Rejects prototype keys (?run=__proto__) with 404 instead of leaking Object prototype
    const protoRes = await fetch(`${base}/api/state?run=__proto__`);
    assert.equal(protoRes.status, 404);

    // 3. Rejects malformed URL encoding with 400 (no uncaught URIError)
    const badEnc = await fetch(`${base}/api/runs/%E0%A4%A/stop`, { method: "POST", body: "{}" });
    assert.equal(badEnc.status, 400);

    // 4. Rejects malformed JSON body with 400
    const badJson = await fetch(`${base}/api/runs/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad json",
    });
    assert.equal(badJson.status, 400);

    // 5. Rejects unknown run/task/bug IDs with 404 and validates stage transitions with 409
    const missingRun = await fetch(`${base}/api/runs/does-not-exist/approve`, { method: "POST", body: "{}" });
    assert.equal(missingRun.status, 404);

    const invalidApprove = await fetch(`${base}/api/runs/campus-canteen-20261221-1945/approve`, {
      method: "POST",
      body: "{}",
    });
    assert.equal(invalidApprove.status, 409);

    // 6. Starts unique run without mutating shared template & reports v2.1 skill doc
    const started = await fetch(`${base}/api/runs/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ project: "audit-check", autoApprove: false }),
    });
    assert.equal(started.status, 202);
    const { runId } = (await started.json()) as { runId: string };
    assert.ok(runId.startsWith("audit-check-"));

    const docRes = await fetch(`${base}/api/skills/doc?id=abould-autopilot`);
    assert.equal(docRes.status, 200);
    assert.ok(((await docRes.json()) as { content: string }).content.includes("v2.1"));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
