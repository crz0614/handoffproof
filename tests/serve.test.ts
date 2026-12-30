import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { startServe } from "../src/serve/server.ts";
import { startFixtureServer, waitForJob } from "./helpers.ts";

describe("handoffproof serve API", () => {
  it("serves the UI and completes an audit job", async () => {
    const fixture = await startFixtureServer("clean");
    const server = await startServe({ port: 0, host: "127.0.0.1" });
    try {
      const home = await fetch(server.url);
      const html = await home.text();
      assert.equal(home.status, 200);
      assert.match(html, /HandoffProof/);
      assert.match(html, /Idle/);

      const health = await fetch(new URL("/api/health", server.url));
      assert.equal(health.status, 200);

      const started = await fetch(new URL("/api/audit", server.url), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          target: fixture.url,
          brand: "Northstar Studio",
          client: "Acme",
          project: "Marketing Site",
          lang: "en",
        }),
      });
      assert.equal(started.status, 202);
      const { id } = await started.json();
      const job = await waitForJob(server.url, id);
      assert.equal(job.status, "success");
      assert.ok(job.result.screenshots.length >= 3);

      const cert = await fetch(new URL(`/api/jobs/${id}/certificate.html`, server.url));
      assert.equal(cert.status, 200);
      assert.match(await cert.text(), /Northstar Studio/);

      const shot = job.result.screenshots[0];
      const image = await fetch(new URL(`/api/jobs/${id}/screenshots/${shot.filename}`, server.url));
      assert.equal(image.status, 200);
      assert.equal(image.headers.get("content-type"), "image/png");
    } finally {
      await server.close();
      await fixture.close();
    }
  });

  it("returns a failure state for a missing target", async () => {
    const server = await startServe({ port: 0, host: "127.0.0.1" });
    try {
      const started = await fetch(new URL("/api/audit", server.url), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ target: "/definitely/missing/handoffproof-site" }),
      });
      const { id } = await started.json();
      const job = await waitForJob(server.url, id);
      assert.equal(job.status, "failure");
      assert.match(String(job.error), /not found|Target/i);
    } finally {
      await server.close();
    }
  });
});
