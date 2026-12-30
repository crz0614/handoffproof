import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import type { AuditResult, OutputFormat } from "../types.js";
import { renderHtml } from "./html.js";
import { renderMarkdown } from "./markdown.js";
import { createZip } from "./zip.js";

export interface WrittenReport {
  outDir: string;
  htmlPath: string;
  jsonPath: string;
  markdownPath: string;
  bundlePath: string;
  primaryPath: string;
}

async function collectFiles(dir: string, prefix = ""): Promise<{ name: string; data: Buffer }[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: { name: string; data: Buffer }[] = [];
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full, relative)));
    } else if (entry.name !== "evidence-bundle.zip") {
      files.push({ name: relative, data: await readFile(full) });
    }
  }
  return files;
}

export async function writeReports(
  result: AuditResult,
  outDir: string,
  format: OutputFormat = "html",
): Promise<WrittenReport> {
  await mkdir(outDir, { recursive: true });
  const html = await renderHtml(result, outDir);
  const markdown = renderMarkdown(result, result.meta.lang);
  const htmlPath = join(outDir, "certificate.html");
  const jsonPath = join(outDir, "report.json");
  const markdownPath = join(outDir, "report.md");
  const bundlePath = join(outDir, "evidence-bundle.zip");

  await writeFile(htmlPath, html, "utf8");
  await writeFile(jsonPath, JSON.stringify(result, null, 2), "utf8");
  await writeFile(markdownPath, markdown, "utf8");

  const bundleFiles = await collectFiles(outDir);
  await writeFile(bundlePath, createZip(bundleFiles));

  const primaryPath = format === "json" ? jsonPath : format === "md" ? markdownPath : htmlPath;
  return { outDir, htmlPath, jsonPath, markdownPath, bundlePath, primaryPath };
}

export async function writeFormattedOutput(
  result: AuditResult,
  outPath: string,
  format: OutputFormat,
  workingDir: string,
): Promise<WrittenReport> {
  const ext = extname(outPath).toLowerCase();
  const looksLikeFile = ext === ".html" || ext === ".json" || ext === ".md";
  const outDir = looksLikeFile ? dirname(resolve(outPath)) : resolve(outPath);
  const written = await writeReports(result, workingDir === outDir ? outDir : workingDir, format);
  if (looksLikeFile) {
    const source = format === "json" ? written.jsonPath : format === "md" ? written.markdownPath : written.htmlPath;
    if (resolve(source) !== resolve(outPath)) {
      await writeFile(outPath, await readFile(source));
    }
    return { ...written, primaryPath: resolve(outPath) };
  }
  if (resolve(workingDir) !== outDir) {
    await writeReports(result, outDir, format);
  }
  return { ...written, outDir, primaryPath: join(outDir, format === "json" ? "report.json" : format === "md" ? "report.md" : "certificate.html") };
}

export { renderHtml } from "./html.js";
export { renderMarkdown } from "./markdown.js";
