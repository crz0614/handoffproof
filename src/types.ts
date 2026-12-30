export type Lang = "en" | "zh" | "bilingual";
export type Severity = "pass" | "warn" | "fail";
export type Verdict = "PASS" | "WARN" | "FAIL";
export type OutputFormat = "html" | "json" | "md";

export type FindingCategory =
  | "layout"
  | "occlusion"
  | "placeholders"
  | "assets"
  | "seo"
  | "keyboard"
  | "motion";

export interface Viewport {
  width: number;
  height: number;
  label: string;
}

export interface LocalizedText {
  en: string;
  zh: string;
}

export interface Finding {
  id: string;
  category: FindingCategory;
  severity: Severity;
  title: LocalizedText;
  detail: LocalizedText;
  remediation: LocalizedText;
  viewport?: string;
  selector?: string;
  evidence?: string;
}

export interface ScreenshotEvidence {
  viewport: string;
  width: number;
  height: number;
  reducedMotion: boolean;
  filename: string;
  relativePath: string;
  capturedAt: string;
}

export interface ScorecardRow {
  category: FindingCategory;
  label: LocalizedText;
  pass: number;
  warn: number;
  fail: number;
}

export interface AuditMeta {
  brand: string;
  client: string;
  project: string;
  lang: Lang;
  target: string;
  resolvedUrl: string;
  startedAt: string;
  finishedAt: string;
  localTimestamp: string;
  utcTimestamp: string;
  viewports: Viewport[];
  reducedMotion: boolean;
  forbid: string[];
  userAgent: string;
}

export interface AuditResult {
  meta: AuditMeta;
  verdict: Verdict;
  findings: Finding[];
  scorecard: ScorecardRow[];
  screenshots: ScreenshotEvidence[];
  summary: {
    pass: number;
    warn: number;
    fail: number;
    total: number;
  };
}

export interface AuditOptions {
  target: string;
  brand?: string;
  client?: string;
  project?: string;
  lang?: Lang;
  viewports?: string | Viewport[];
  reducedMotion?: boolean;
  forbid?: string[] | string;
  outDir?: string;
  format?: OutputFormat;
}

export const DEFAULT_VIEWPORTS: Viewport[] = [
  { width: 390, height: 844, label: "mobile-390x844" },
  { width: 768, height: 1024, label: "tablet-768x1024" },
  { width: 1440, height: 900, label: "desktop-1440x900" },
];

export const CATEGORY_LABELS: Record<FindingCategory, LocalizedText> = {
  layout: { en: "Responsive & layout", zh: "响应式与布局" },
  occlusion: { en: "Fixed-header occlusion", zh: "固定页头遮挡" },
  placeholders: { en: "Placeholders & leftovers", zh: "占位符与配置残留" },
  assets: { en: "Assets, links & mixed content", zh: "资源、链接与混合内容" },
  seo: { en: "SEO & metadata", zh: "SEO 与元数据" },
  keyboard: { en: "Keyboard focus", zh: "键盘焦点" },
  motion: { en: "Reduced motion", zh: "减少动态效果" },
};
