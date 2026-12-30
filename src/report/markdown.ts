import type { AuditResult, Lang } from "../types.js";
import { pickText } from "../util.js";
import { t, verdictLabel } from "./i18n.js";

export function renderMarkdown(result: AuditResult, lang: Lang = result.meta.lang): string {
  const { meta, summary } = result;
  const lines: string[] = [];
  lines.push(`# ${t(lang, "Pre-Launch Handoff Sign-Off Certificate", "上线前交付签核证书")}`);
  lines.push("");
  lines.push(`- **${t(lang, "Agency", "代理机构")}:** ${meta.brand}`);
  lines.push(`- **${t(lang, "Client", "客户")}:** ${meta.client}`);
  lines.push(`- **${t(lang, "Project", "项目")}:** ${meta.project}`);
  lines.push(`- **${t(lang, "Target", "检测目标")}:** ${meta.target}`);
  lines.push(`- **UTC:** ${meta.utcTimestamp}`);
  lines.push(`- **${t(lang, "Local time", "本地时间")}:** ${meta.localTimestamp}`);
  lines.push(`- **${t(lang, "Overall verdict", "总体结论")}:** ${verdictLabel(result.verdict, lang)}`);
  lines.push(
    `- **${t(lang, "Score", "得分")}:** ${summary.pass} pass / ${summary.warn} warn / ${summary.fail} fail`,
  );
  lines.push("");
  lines.push(`## ${t(lang, "Summary scorecard", "汇总记分卡")}`);
  lines.push("");
  lines.push(`| ${t(lang, "Category", "类别")} | Pass | Warn | Fail |`);
  lines.push("| --- | ---: | ---: | ---: |");
  for (const row of result.scorecard) {
    lines.push(`| ${pickText(lang, row.label)} | ${row.pass} | ${row.warn} | ${row.fail} |`);
  }
  lines.push("");
  lines.push(`## ${t(lang, "Categorized findings", "分类问题清单")}`);
  lines.push("");
  for (const finding of result.findings) {
    lines.push(`### [${finding.severity.toUpperCase()}] ${pickText(lang, finding.title)}`);
    lines.push("");
    lines.push(pickText(lang, finding.detail).replace(/\s+/g, " "));
    if (finding.viewport) lines.push(`- ${t(lang, "Viewport", "视口")}: \`${finding.viewport}\``);
    if (finding.selector) lines.push(`- ${t(lang, "Selector", "选择器")}: \`${finding.selector}\``);
    if (finding.evidence) lines.push(`- ${t(lang, "Evidence", "证据")}: ${finding.evidence.replace(/\s+/g, " ")}`);
    lines.push(`- ${t(lang, "Remediation", "修复建议")}: ${pickText(lang, finding.remediation)}`);
    lines.push("");
  }
  lines.push(`## ${t(lang, "Viewport evidence gallery", "多视口截图证据")}`);
  lines.push("");
  for (const shot of result.screenshots) {
    lines.push(`- ${shot.viewport} (${shot.width}×${shot.height}) — ${shot.capturedAt} — \`${shot.relativePath}\``);
  }
  lines.push("");
  lines.push(`## ${t(lang, "Client sign-off", "客户签核")}`);
  lines.push("");
  lines.push(
    t(
      lang,
      "The client acknowledges review of this pre-launch audit and accepts handoff subject to the recorded findings.",
      "客户确认已审阅本次上线前检测，并在记录问题的前提下接受交付。",
    ),
  );
  lines.push("");
  lines.push(`- ${t(lang, "Client representative", "客户代表")}: ______________________`);
  lines.push(`- ${t(lang, "Agency representative", "代理机构代表")}: ______________________`);
  lines.push(`- ${t(lang, "Date", "日期")}: ______________________`);
  lines.push("");
  return lines.join("\n");
}
