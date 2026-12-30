import type { Lang, Verdict } from "../types.js";

export interface CertificateCopy {
  certificate: string;
  subtitle: string;
  brand: string;
  client: string;
  project: string;
  target: string;
  audited: string;
  utc: string;
  local: string;
  verdict: string;
  scorecard: string;
  category: string;
  pass: string;
  warn: string;
  fail: string;
  findings: string;
  selector: string;
  viewport: string;
  evidence: string;
  remediation: string;
  gallery: string;
  captured: string;
  signoff: string;
  signoffBody: string;
  clientRep: string;
  agencyRep: string;
  signature: string;
  date: string;
  notes: string;
  printHint: string;
  noFindings: string;
  generatedBy: string;
}

const EN: CertificateCopy = {
  certificate: "Pre-Launch Handoff Sign-Off Certificate",
  subtitle: "Deterministic QA evidence for client acceptance",
  brand: "Agency",
  client: "Client",
  project: "Project",
  target: "Target",
  audited: "Audited",
  utc: "UTC",
  local: "Local time",
  verdict: "Overall verdict",
  scorecard: "Summary scorecard",
  category: "Category",
  pass: "Pass",
  warn: "Warn",
  fail: "Fail",
  findings: "Categorized findings",
  selector: "Selector",
  viewport: "Viewport",
  evidence: "Evidence",
  remediation: "Remediation",
  gallery: "Viewport evidence gallery",
  captured: "Captured",
  signoff: "Client sign-off",
  signoffBody:
    "By signing below, the client acknowledges that this pre-launch audit was reviewed, outstanding items were discussed, and the website is accepted for handoff subject to the recorded findings.",
  clientRep: "Client representative",
  agencyRep: "Agency representative",
  signature: "Signature",
  date: "Date",
  notes: "Notes",
  printHint: "Print this certificate to PDF for the client packet.",
  noFindings: "No findings recorded.",
  generatedBy: "Generated locally by HandoffProof",
};

const ZH: CertificateCopy = {
  certificate: "上线前交付签核证书",
  subtitle: "用于客户验收的确定性质量检测证据",
  brand: "代理机构",
  client: "客户",
  project: "项目",
  target: "检测目标",
  audited: "检测时间",
  utc: "UTC",
  local: "本地时间",
  verdict: "总体结论",
  scorecard: "汇总记分卡",
  category: "类别",
  pass: "通过",
  warn: "警告",
  fail: "失败",
  findings: "分类问题清单",
  selector: "选择器",
  viewport: "视口",
  evidence: "证据",
  remediation: "修复建议",
  gallery: "多视口截图证据",
  captured: "截取时间",
  signoff: "客户签核",
  signoffBody:
    "签署即表示客户已审阅本次上线前检测结果，已沟通待处理事项，并在记录问题的前提下接受网站交付。",
  clientRep: "客户代表",
  agencyRep: "代理机构代表",
  signature: "签名",
  date: "日期",
  notes: "备注",
  printHint: "可将本证书打印为 PDF，纳入客户交付资料。",
  noFindings: "暂无记录。",
  generatedBy: "由 HandoffProof 在本地生成",
};

export function copies(lang: Lang): { primary: CertificateCopy; secondary?: CertificateCopy } {
  if (lang === "zh") return { primary: ZH };
  if (lang === "en") return { primary: EN };
  return { primary: EN, secondary: ZH };
}

export function verdictLabel(verdict: Verdict, lang: Lang): string {
  const map = {
    PASS: { en: "PASS", zh: "通过" },
    WARN: { en: "WARN", zh: "警告" },
    FAIL: { en: "FAIL", zh: "失败" },
  } as const;
  if (lang === "zh") return map[verdict].zh;
  if (lang === "en") return map[verdict].en;
  return `${map[verdict].en} / ${map[verdict].zh}`;
}

export function t(lang: Lang, en: string, zh: string): string {
  if (lang === "zh") return zh;
  if (lang === "en") return en;
  return `${en} / ${zh}`;
}
