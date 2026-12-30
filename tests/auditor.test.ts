import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { runAudit } from "../src/auditor/index.ts";
import { writeReports } from "../src/report/index.ts";
import { startFixtureServer } from "./helpers.ts";

describe("auditor fixtures", () => {
  it("flags intentional bugs on the buggy fixture", async () => {
    const fixture = await startFixtureServer("buggy");
    const outDir = await mkdtemp(join(tmpdir(), "handoffproof-buggy-"));
    try {
      const { result } = await runAudit({
        target: fixture.url,
        brand: "Northstar Studio",
        client: "Buggy Co",
        project: "Launch Site",
        lang: "bilingual",
        outDir,
      });
      await writeReports(result, outDir, "html");

      const failText = result.findings
        .filter((finding) => finding.severity === "fail")
        .map((finding) => `${finding.title.en} ${finding.detail.en} ${finding.evidence ?? ""} ${finding.viewport ?? ""}`)
        .join("\n")
        .toLowerCase();

      assert.equal(result.verdict, "FAIL");
      assert.match(failText, /horizontal overflow/);
      assert.match(failText, /390/);
      assert.match(failText, /header|occlu|covers/);
      assert.match(failText, /lorem ipsum/);
      assert.match(failText, /example\.com|author@example\.com/);
      assert.match(failText, /broken image/);
      assert.match(failText, /keyboard|focus|opacity/);
      assert.ok(result.findings.some((finding) => finding.title.en.includes("og:image")));
      assert.ok(result.screenshots.length >= 3);
      const html = await readFile(join(outDir, "certificate.html"), "utf8");
      assert.match(html, /Northstar Studio/);
      assert.match(html, /上线前交付签核证书|Pre-Launch Handoff Sign-Off Certificate/);
      assert.match(html, /data:image\/png;base64,/);
      const json = JSON.parse(await readFile(join(outDir, "report.json"), "utf8"));
      assert.equal(json.verdict, "FAIL");
    } finally {
      await fixture.close();
    }
  });

  it("passes the clean fixture without fail findings", async () => {
    const fixture = await startFixtureServer("clean");
    const outDir = await mkdtemp(join(tmpdir(), "handoffproof-clean-"));
    try {
      const { result } = await runAudit({
        target: fixture.dir,
        brand: "Northstar Studio",
        client: "Acme",
        project: "Marketing Site",
        lang: "en",
        outDir,
      });
      const fails = result.findings.filter((finding) => finding.severity === "fail");
      assert.deepEqual(
        fails.map((finding) => `${finding.title.en}: ${finding.detail.en}`),
        [],
      );
      assert.notEqual(result.verdict, "FAIL");
      assert.ok(result.screenshots.length >= 3);
    } finally {
      await fixture.close();
    }
  });
});
