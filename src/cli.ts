#!/usr/bin/env node
import { resolve } from "node:path";
import { Command } from "commander";
import { runAudit } from "./auditor/index.js";
import { writeFormattedOutput } from "./report/index.js";
import { startServe } from "./serve/server.js";
import type { OutputFormat } from "./types.js";
import { parseLang } from "./util.js";

const program = new Command();

program
  .name("handoffproof")
  .description("Local-first white-label pre-launch QA and client handoff proof generator")
  .version("0.1.0");

program
  .command("audit")
  .argument("<url-or-dir>", "Live URL, localhost/staging URL, or local static site directory")
  .option("--brand <agency-name>", "Agency brand name", "Your Agency")
  .option("--client <client-name>", "Client name", "Client")
  .option("--project <project-name>", "Project name", "Website")
  .option("--lang <en|zh|bilingual>", "Certificate language", "bilingual")
  .option("--viewports <list>", "Comma-separated viewports", "390x844,768x1024,1440x900")
  .option("--reduced-motion", "Also test prefers-reduced-motion: reduce", false)
  .option("--forbid <strings>", "Comma-separated extra forbidden leftover strings")
  .option("--format <html|json|md>", "Primary output format", "html")
  .option("--out <path>", "Output directory or file", "handoffproof-report")
  .option("--strict", "Exit with code 2 when any finding fails", false)
  .action(async (target: string, flags: Record<string, string | boolean | undefined>) => {
    try {
      const format = String(flags.format ?? "html") as OutputFormat;
      if (!["html", "json", "md"].includes(format)) {
        throw new Error(`Invalid --format "${format}". Use html, json, or md.`);
      }
      const lang = parseLang(String(flags.lang ?? "bilingual"));
      const out = resolve(String(flags.out ?? "handoffproof-report"));
      const workingDir = out.endsWith(".html") || out.endsWith(".json") || out.endsWith(".md")
        ? resolve(out, "..")
        : out;

      const { result } = await runAudit({
        target,
        brand: String(flags.brand ?? "Your Agency"),
        client: String(flags.client ?? "Client"),
        project: String(flags.project ?? "Website"),
        lang,
        viewports: String(flags.viewports ?? "390x844,768x1024,1440x900"),
        reducedMotion: Boolean(flags.reducedMotion),
        forbid: flags.forbid ? String(flags.forbid) : [],
        outDir: workingDir,
      });

      const written = await writeFormattedOutput(result, out, format, workingDir);
      const summary = `${result.verdict}  ${result.summary.fail} fail  ${result.summary.warn} warn  ${result.summary.pass} pass`;
      process.stdout.write(`${summary}\n`);
      process.stdout.write(`Certificate: ${written.htmlPath}\n`);
      process.stdout.write(`JSON: ${written.jsonPath}\n`);
      process.stdout.write(`Markdown: ${written.markdownPath}\n`);
      process.stdout.write(`Evidence bundle: ${written.bundlePath}\n`);

      if (flags.strict && result.summary.fail > 0) {
        process.exitCode = 2;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`handoffproof: ${message}\n`);
      process.exitCode = 1;
    }
  });

program
  .command("serve")
  .option("--port <number>", "Local Web UI port", "8788")
  .option("--host <host>", "Bind address", "127.0.0.1")
  .action(async (flags: { port: string; host: string }) => {
    const port = Number(flags.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      process.stderr.write("handoffproof: invalid --port\n");
      process.exitCode = 1;
      return;
    }
    await startServe({ port, host: flags.host || "127.0.0.1" });
  });

await program.parseAsync(process.argv);
