import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { spawn } from "node:child_process";
import { startFixtureServer } from "./helpers.ts";

function runCli(args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", "tsx", "src/cli.ts", ...args], {
      cwd: process.cwd(),
      env: process.env,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

describe("handoffproof CLI", () => {
  it("writes reports and exits 2 in strict mode on fail findings", async () => {
    const fixture = await startFixtureServer("buggy");
    const outDir = await mkdtemp(join(tmpdir(), "handoffproof-cli-"));
    try {
      const result = await runCli([
        "audit",
        fixture.url,
        "--brand",
        "Northstar Studio",
        "--client",
        "Buggy Co",
        "--project",
        "Launch Site",
        "--lang",
        "en",
        "--format",
        "md",
        "--out",
        outDir,
        "--strict",
      ]);
      assert.equal(result.code, 2, result.stderr || result.stdout);
      assert.match(result.stdout, /FAIL/);
      const markdown = await readFile(join(outDir, "report.md"), "utf8");
      assert.match(markdown, /Pre-Launch Handoff Sign-Off Certificate/);
      const html = await readFile(join(outDir, "certificate.html"), "utf8");
      assert.match(html, /Client sign-off/);
    } finally {
      await fixture.close();
    }
  });
});
