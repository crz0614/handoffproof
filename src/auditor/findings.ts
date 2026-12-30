import {
  CATEGORY_LABELS,
  type Finding,
  type FindingCategory,
  type ScorecardRow,
  type Severity,
  type Verdict,
} from "../types.js";
import { findingId } from "../util.js";

export function makeFinding(input: {
  category: FindingCategory;
  severity: Severity;
  titleEn: string;
  titleZh: string;
  detailEn: string;
  detailZh: string;
  remediationEn: string;
  remediationZh: string;
  viewport?: string;
  selector?: string;
  evidence?: string;
}): Finding {
  const finding: Finding = {
    id: findingId([
      input.category,
      input.severity,
      input.titleEn,
      input.viewport ?? "",
      input.selector ?? "",
      input.evidence ?? "",
    ]),
    category: input.category,
    severity: input.severity,
    title: { en: input.titleEn, zh: input.titleZh },
    detail: { en: input.detailEn, zh: input.detailZh },
    remediation: { en: input.remediationEn, zh: input.remediationZh },
  };
  if (input.viewport) finding.viewport = input.viewport;
  if (input.selector) finding.selector = input.selector;
  if (input.evidence) finding.evidence = input.evidence;
  return finding;
}

export function passFinding(
  category: FindingCategory,
  titleEn: string,
  titleZh: string,
  viewport?: string,
): Finding {
  return makeFinding({
    category,
    severity: "pass",
    titleEn,
    titleZh,
    detailEn: "No issues detected for this check.",
    detailZh: "此项检查未发现问题。",
    remediationEn: "No action required.",
    remediationZh: "无需处理。",
    viewport,
  });
}

export function summarize(findings: Finding[]): {
  pass: number;
  warn: number;
  fail: number;
  total: number;
  verdict: Verdict;
} {
  const pass = findings.filter((f) => f.severity === "pass").length;
  const warn = findings.filter((f) => f.severity === "warn").length;
  const fail = findings.filter((f) => f.severity === "fail").length;
  const verdict: Verdict = fail > 0 ? "FAIL" : warn > 0 ? "WARN" : "PASS";
  return { pass, warn, fail, total: findings.length, verdict };
}

export function buildScorecard(findings: Finding[]): ScorecardRow[] {
  const categories = Object.keys(CATEGORY_LABELS) as FindingCategory[];
  return categories
    .map((category) => {
      const rows = findings.filter((f) => f.category === category);
      return {
        category,
        label: CATEGORY_LABELS[category],
        pass: rows.filter((f) => f.severity === "pass").length,
        warn: rows.filter((f) => f.severity === "warn").length,
        fail: rows.filter((f) => f.severity === "fail").length,
      };
    })
    .filter((row) => row.pass + row.warn + row.fail > 0);
}
