import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AuditResult, Finding, Lang } from "../types.js";
import { escapeHtml, pickText } from "../util.js";
import { copies, t, verdictLabel, type CertificateCopy } from "./i18n.js";

function bilingual(lang: Lang, en: string, zh: string): string {
  if (lang === "bilingual") {
    return `<span class="en">${escapeHtml(en)}</span><span class="zh">${escapeHtml(zh)}</span>`;
  }
  return escapeHtml(lang === "zh" ? zh : en);
}

function copyLine(lang: Lang, primary: CertificateCopy, secondary: CertificateCopy | undefined, key: keyof CertificateCopy): string {
  if (lang === "bilingual" && secondary) {
    return `${escapeHtml(primary[key])}<span class="zh-inline">${escapeHtml(secondary[key])}</span>`;
  }
  return escapeHtml(primary[key]);
}

function severityClass(finding: Finding): string {
  return finding.severity;
}

async function embedScreenshots(result: AuditResult, outDir: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const shot of result.screenshots) {
    try {
      const bytes = await readFile(join(outDir, shot.relativePath));
      map.set(shot.filename, `data:image/png;base64,${bytes.toString("base64")}`);
    } catch {
      map.set(shot.filename, shot.relativePath);
    }
  }
  return map;
}

export async function renderHtml(result: AuditResult, outDir: string): Promise<string> {
  const lang = result.meta.lang;
  const { primary, secondary } = copies(lang);
  const images = await embedScreenshots(result, outDir);
  const verdict = result.verdict;
  const findingsHtml = result.findings
    .map((finding) => {
      const title = bilingual(lang, finding.title.en, finding.title.zh);
      const detail = bilingual(lang, finding.detail.en, finding.detail.zh);
      const remediation = bilingual(lang, finding.remediation.en, finding.remediation.zh);
      return `<article class="finding ${severityClass(finding)}">
        <header>
          <span class="badge">${escapeHtml(finding.severity.toUpperCase())}</span>
          <h3>${title}</h3>
        </header>
        <p class="detail">${detail}</p>
        <dl>
          <div><dt>${copyLine(lang, primary, secondary, "category")}</dt><dd>${escapeHtml(finding.category)}</dd></div>
          ${finding.viewport ? `<div><dt>${copyLine(lang, primary, secondary, "viewport")}</dt><dd>${escapeHtml(finding.viewport)}</dd></div>` : ""}
          ${finding.selector ? `<div><dt>${copyLine(lang, primary, secondary, "selector")}</dt><dd><code>${escapeHtml(finding.selector)}</code></dd></div>` : ""}
          ${finding.evidence ? `<div><dt>${copyLine(lang, primary, secondary, "evidence")}</dt><dd>${escapeHtml(finding.evidence)}</dd></div>` : ""}
          <div><dt>${copyLine(lang, primary, secondary, "remediation")}</dt><dd>${remediation}</dd></div>
        </dl>
      </article>`;
    })
    .join("\n");

  const scoreRows = result.scorecard
    .map(
      (row) => `<tr>
        <td>${bilingual(lang, row.label.en, row.label.zh)}</td>
        <td>${row.pass}</td>
        <td>${row.warn}</td>
        <td>${row.fail}</td>
      </tr>`,
    )
    .join("");

  const gallery = result.screenshots
    .map((shot) => {
      const src = images.get(shot.filename) ?? shot.relativePath;
      return `<figure>
        <img src="${src}" alt="${escapeHtml(shot.viewport)} screenshot" />
        <figcaption>
          <strong>${escapeHtml(shot.viewport)}</strong>
          <span>${shot.width}×${shot.height}</span>
          <span>${copyLine(lang, primary, secondary, "captured")}: ${escapeHtml(shot.capturedAt)}</span>
        </figcaption>
      </figure>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="${lang === "zh" ? "zh-CN" : "en"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(result.meta.brand)} · ${escapeHtml(primary.certificate)}</title>
  <style>
    :root {
      --ink: #1b1a17;
      --muted: #5c584f;
      --line: #d9d1c3;
      --paper: #f7f1e6;
      --card: #fffdf8;
      --pass: #1f7a4d;
      --warn: #9a6b12;
      --fail: #a32020;
      --brand: #1f3a5f;
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: var(--paper); color: var(--ink); }
    body { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, "Songti SC", "Noto Serif SC", serif; }
    .sheet { max-width: 980px; margin: 0 auto; padding: 32px 28px 64px; }
    .brandbar { display: flex; justify-content: space-between; gap: 16px; border-bottom: 3px solid var(--brand); padding-bottom: 16px; }
    .brandbar h1 { margin: 0; font-size: 28px; letter-spacing: 0.02em; color: var(--brand); }
    .brandbar p { margin: 6px 0 0; color: var(--muted); }
    .meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 24px; margin: 24px 0; }
    .meta div { border-bottom: 1px solid var(--line); padding-bottom: 6px; }
    .meta dt { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
    .meta dd { margin: 4px 0 0; font-size: 16px; }
    .verdict { display: flex; justify-content: space-between; align-items: center; background: var(--card); border: 1px solid var(--line); padding: 18px 20px; }
    .verdict strong { font-size: 32px; letter-spacing: 0.08em; }
    .verdict.PASS strong { color: var(--pass); }
    .verdict.WARN strong { color: var(--warn); }
    .verdict.FAIL strong { color: var(--fail); }
    h2 { margin: 32px 0 12px; font-size: 20px; }
    table { width: 100%; border-collapse: collapse; background: var(--card); }
    th, td { border: 1px solid var(--line); padding: 8px 10px; text-align: left; }
    th { background: #efe6d6; font-size: 13px; }
    .finding { background: var(--card); border: 1px solid var(--line); border-left-width: 5px; padding: 14px 16px; margin: 0 0 12px; page-break-inside: avoid; }
    .finding.pass { border-left-color: var(--pass); }
    .finding.warn { border-left-color: var(--warn); }
    .finding.fail { border-left-color: var(--fail); }
    .finding header { display: flex; gap: 10px; align-items: baseline; }
    .finding h3 { margin: 0; font-size: 16px; }
    .badge { font-family: ui-sans-serif, system-ui, sans-serif; font-size: 11px; letter-spacing: 0.08em; }
    .detail { color: var(--muted); }
    dl { display: grid; gap: 6px; margin: 0; }
    dl div { display: grid; grid-template-columns: 140px 1fr; gap: 8px; }
    dt { color: var(--muted); font-size: 12px; }
    dd { margin: 0; }
    code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    .gallery { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; }
    figure { margin: 0; background: var(--card); border: 1px solid var(--line); padding: 10px; page-break-inside: avoid; }
    figure img { width: 100%; height: auto; border: 1px solid var(--line); background: white; }
    figcaption { display: grid; gap: 2px; margin-top: 8px; font-size: 12px; color: var(--muted); }
    .signoff { margin-top: 28px; background: var(--card); border: 1px solid var(--line); padding: 20px; page-break-inside: avoid; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 18px; }
    .line { border-bottom: 1px solid var(--ink); height: 36px; margin-top: 18px; }
    .zh, .zh-inline { display: block; color: var(--muted); font-size: 0.92em; }
    .zh-inline { display: inline; margin-left: 0.4em; }
    footer { margin-top: 28px; color: var(--muted); font-size: 12px; }
    @media print {
      body { background: white; }
      .sheet { max-width: none; padding: 0; }
      .no-print { display: none !important; }
      a { color: inherit; text-decoration: none; }
      .finding, figure, .signoff, .verdict { break-inside: avoid; }
    }
    @media (max-width: 720px) {
      .meta, .sign-grid, dl div { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <main class="sheet">
    <p class="no-print">${copyLine(lang, primary, secondary, "printHint")}</p>
    <header class="brandbar">
      <div>
        <h1>${escapeHtml(result.meta.brand)}</h1>
        <p>${copyLine(lang, primary, secondary, "certificate")}</p>
        <p>${copyLine(lang, primary, secondary, "subtitle")}</p>
      </div>
      <div>
        <strong>${escapeHtml(result.meta.project)}</strong>
      </div>
    </header>

    <dl class="meta">
      <div><dt>${copyLine(lang, primary, secondary, "client")}</dt><dd>${escapeHtml(result.meta.client)}</dd></div>
      <div><dt>${copyLine(lang, primary, secondary, "project")}</dt><dd>${escapeHtml(result.meta.project)}</dd></div>
      <div><dt>${copyLine(lang, primary, secondary, "target")}</dt><dd>${escapeHtml(result.meta.target)}</dd></div>
      <div><dt>${copyLine(lang, primary, secondary, "utc")}</dt><dd>${escapeHtml(result.meta.utcTimestamp)}</dd></div>
      <div><dt>${copyLine(lang, primary, secondary, "local")}</dt><dd>${escapeHtml(result.meta.localTimestamp)}</dd></div>
      <div><dt>${copyLine(lang, primary, secondary, "audited")}</dt><dd>${escapeHtml(result.meta.resolvedUrl)}</dd></div>
    </dl>

    <section class="verdict ${verdict}">
      <div>
        <div>${copyLine(lang, primary, secondary, "verdict")}</div>
        <strong>${escapeHtml(verdictLabel(verdict, lang))}</strong>
      </div>
      <div>
        ${result.summary.pass} ${copyLine(lang, primary, secondary, "pass")} ·
        ${result.summary.warn} ${copyLine(lang, primary, secondary, "warn")} ·
        ${result.summary.fail} ${copyLine(lang, primary, secondary, "fail")}
      </div>
    </section>

    <h2>${copyLine(lang, primary, secondary, "scorecard")}</h2>
    <table>
      <thead>
        <tr>
          <th>${copyLine(lang, primary, secondary, "category")}</th>
          <th>${copyLine(lang, primary, secondary, "pass")}</th>
          <th>${copyLine(lang, primary, secondary, "warn")}</th>
          <th>${copyLine(lang, primary, secondary, "fail")}</th>
        </tr>
      </thead>
      <tbody>${scoreRows}</tbody>
    </table>

    <h2>${copyLine(lang, primary, secondary, "findings")}</h2>
    ${findingsHtml || `<p>${copyLine(lang, primary, secondary, "noFindings")}</p>`}

    <h2>${copyLine(lang, primary, secondary, "gallery")}</h2>
    <section class="gallery">${gallery}</section>

    <section class="signoff">
      <h2>${copyLine(lang, primary, secondary, "signoff")}</h2>
      <p>${
        lang === "bilingual" && secondary
          ? `${escapeHtml(primary.signoffBody)}<span class="zh">${escapeHtml(secondary.signoffBody)}</span>`
          : escapeHtml(primary.signoffBody)
      }</p>
      <div class="sign-grid">
        <div>
          <div>${copyLine(lang, primary, secondary, "clientRep")}</div>
          <div class="line"></div>
          <div>${copyLine(lang, primary, secondary, "signature")}</div>
          <div class="line"></div>
          <div>${copyLine(lang, primary, secondary, "date")}</div>
          <div class="line"></div>
        </div>
        <div>
          <div>${copyLine(lang, primary, secondary, "agencyRep")}</div>
          <div class="line"></div>
          <div>${copyLine(lang, primary, secondary, "signature")}</div>
          <div class="line"></div>
          <div>${copyLine(lang, primary, secondary, "date")}</div>
          <div class="line"></div>
        </div>
      </div>
      <p>${copyLine(lang, primary, secondary, "notes")}</p>
      <div class="line"></div>
    </section>

    <footer>${copyLine(lang, primary, secondary, "generatedBy")} · ${escapeHtml(result.meta.finishedAt)}</footer>
  </main>
</body>
</html>`;
}

export function htmlFileName(): string {
  return "certificate.html";
}
