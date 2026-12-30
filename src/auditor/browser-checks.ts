/**
 * Browser-evaluated check payloads. These functions are serialized into the page
 * by Playwright, so they must stay self-contained (no outer closures).
 */

export interface LayoutIssue {
  kind: "overflow" | "clip" | "overlap";
  selector: string;
  evidence: string;
}

export interface OcclusionIssue {
  selector: string;
  headerSelector: string;
  evidence: string;
}

export interface PlaceholderHit {
  source: string;
  selector: string;
  value: string;
  pattern: string;
}

export interface AssetIssue {
  kind: "broken-image" | "google-fonts" | "mixed-content";
  selector: string;
  evidence: string;
}

export interface SeoSnapshot {
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  faviconHref: string;
  hasFaviconLink: boolean;
}

export interface FocusIssue {
  selector: string;
  reason: string;
  evidence: string;
}

export interface CollectedLink {
  href: string;
  selector: string;
  text: string;
}

export function collectSelector(el: Element): string {
  if (el.id) return `#${CSS.escape(el.id)}`;
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node.nodeType === 1 && parts.length < 4) {
    let part = node.tagName.toLowerCase();
    if (node.classList.length > 0) {
      part += `.${[...node.classList].slice(0, 2).map((c) => CSS.escape(c)).join(".")}`;
    }
    const parent = node.parentElement;
    if (parent) {
      const siblings = [...parent.children].filter((child) => child.tagName === node!.tagName);
      if (siblings.length > 1) {
        part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
      }
    }
    parts.unshift(part);
    node = node.parentElement;
  }
  return parts.join(" > ");
}

export function isVisible(el: Element): boolean {
  const style = getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return false;
  if (Number(style.opacity) === 0) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

export function runLayoutChecks(): {
  overflow: { scrollWidth: number; clientWidth: number } | null;
  issues: LayoutIssue[];
} {
  const issues: LayoutIssue[] = [];
  const doc = document.documentElement;
  const body = document.body;
  const scrollWidth = Math.max(doc.scrollWidth, body?.scrollWidth ?? 0);
  const clientWidth = doc.clientWidth;
  const overflow = scrollWidth > clientWidth + 1 ? { scrollWidth, clientWidth } : null;

  const clipCandidates = document.querySelectorAll("h1, h2, h3, h4, h5, h6, button, a, [role='button']");
  for (const el of clipCandidates) {
    if (!(el instanceof HTMLElement) || !isVisible(el)) continue;
    const style = getComputedStyle(el);
    const overflowX = style.overflowX;
    const overflowY = style.overflowY;
    const clippedX = el.scrollWidth > el.clientWidth + 1;
    const clippedY = el.scrollHeight > el.clientHeight + 1;
    const hidesX = overflowX === "hidden" || overflowX === "clip" || style.textOverflow === "ellipsis";
    const hidesY = overflowY === "hidden" || overflowY === "clip";
    if (clippedX && hidesX) {
      issues.push({
        kind: "clip",
        selector: collectSelector(el),
        evidence: `scrollWidth ${el.scrollWidth}px > clientWidth ${el.clientWidth}px; overflow-x=${overflowX}; text-overflow=${style.textOverflow}`,
      });
    } else if (clippedY && hidesY && (el.tagName.startsWith("H") || el.tagName === "BUTTON")) {
      issues.push({
        kind: "clip",
        selector: collectSelector(el),
        evidence: `scrollHeight ${el.scrollHeight}px > clientHeight ${el.clientHeight}px; overflow-y=${overflowY}`,
      });
    }
  }

  const interactive = [
    ...document.querySelectorAll(
      "a[href], button, input, select, textarea, [role='button'], [role='link'], [tabindex]:not([tabindex='-1'])",
    ),
  ].filter((el) => isVisible(el) && !(el as HTMLElement).closest("[hidden]"));

  const boxes = interactive.map((el) => ({
    el,
    rect: el.getBoundingClientRect(),
    selector: collectSelector(el),
  }));

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const overlapX = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const overlapY = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (overlapX > 4 && overlapY > 4) {
        issues.push({
          kind: "overlap",
          selector: `${a.selector} ∩ ${b.selector}`,
          evidence: `Interactive elements overlap by ${Math.round(overlapX)}×${Math.round(overlapY)}px`,
        });
      }
    }
  }

  return { overflow, issues };
}

export function runOcclusionChecks(): OcclusionIssue[] {
  const issues: OcclusionIssue[] = [];
  const headers = [...document.querySelectorAll("body *")].filter((el) => {
    const style = getComputedStyle(el);
    if (style.position !== "fixed" && style.position !== "sticky") return false;
    const rect = el.getBoundingClientRect();
    if (rect.height < 8 || rect.width < 8) return false;
    const atTop = rect.top <= 8 && rect.bottom > 8;
    const atBottom = rect.bottom >= window.innerHeight - 8 && rect.top < window.innerHeight - 8;
    return atTop || atBottom || style.position === "fixed";
  });

  if (headers.length === 0) return issues;

  const targets = [
    ...document.querySelectorAll(
      "a[href], button, input, select, textarea, [role='button'], h1, main, [role='main']",
    ),
  ].filter((el) => isVisible(el));

  for (const el of targets) {
    if (headers.some((header) => header === el || header.contains(el))) continue;
    const rect = el.getBoundingClientRect();
    const points = [
      { x: rect.left + rect.width / 2, y: rect.top + Math.min(rect.height / 2, 12) },
      { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
    ];
    for (const point of points) {
      if (point.x < 0 || point.y < 0 || point.x > window.innerWidth || point.y > window.innerHeight) {
        continue;
      }
      const top = document.elementFromPoint(point.x, point.y);
      if (!top) continue;
      const covering = headers.find((header) => header === top || header.contains(top));
      if (covering && covering !== el && !el.contains(covering) && !covering.contains(el)) {
        issues.push({
          selector: collectSelector(el),
          headerSelector: collectSelector(covering),
          evidence: `elementFromPoint(${Math.round(point.x)}, ${Math.round(point.y)}) hit ${collectSelector(top)} inside fixed/sticky ${collectSelector(covering)}`,
        });
        break;
      }
    }
  }

  const unique = new Map<string, OcclusionIssue>();
  for (const issue of issues) unique.set(`${issue.selector}|${issue.headerSelector}`, issue);
  return [...unique.values()];
}

export function runPlaceholderChecks(forbid: string[], localTarget: boolean): PlaceholderHit[] {
  const hits: PlaceholderHit[] = [];
  const patterns: { name: string; re: RegExp }[] = [
    { name: "lorem ipsum", re: /lorem\s+ipsum/i },
    { name: "example.com", re: /example\.com/i },
    { name: "your@email", re: /your@email/i },
    { name: "TODO", re: /\bTODO\b/ },
    { name: "TBD", re: /\bTBD\b/ },
  ];
  for (const extra of forbid) {
    if (!extra) continue;
    const escaped = extra.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    patterns.push({ name: extra, re: new RegExp(escaped, "i") });
  }

  const consider = (source: string, selector: string, value: string) => {
    if (!value) return;
    const snippet = (re: RegExp) => {
      const match = re.exec(value);
      if (!match || match.index === undefined) return value.replace(/\s+/g, " ").slice(0, 160);
      let start = Math.max(0, match.index - 36);
      while (start > 0 && /\S/.test(value[start - 1] ?? "") && /\S/.test(value[start] ?? "")) start -= 1;
      return value.slice(start, match.index + match[0].length + 48).replace(/\s+/g, " ").trim();
    };
    for (const pattern of patterns) {
      if (pattern.re.test(value)) {
        hits.push({ source, selector, value: snippet(pattern.re), pattern: pattern.name });
      }
    }
    const localRe = /https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i;
    if (!localTarget && localRe.test(value)) {
      hits.push({
        source,
        selector,
        value: snippet(localRe),
        pattern: "localhost",
      });
    }
  };

  consider("visible text", "body", document.body?.innerText ?? "");

  for (const el of document.querySelectorAll("[href]")) {
    consider("href", collectSelector(el), el.getAttribute("href") ?? "");
  }
  for (const el of document.querySelectorAll("[src]")) {
    consider("src", collectSelector(el), el.getAttribute("src") ?? "");
  }
  for (const el of document.querySelectorAll("[alt]")) {
    consider("alt", collectSelector(el), el.getAttribute("alt") ?? "");
  }
  for (const el of document.querySelectorAll("meta")) {
    const content = el.getAttribute("content") ?? "";
    const name = el.getAttribute("name") || el.getAttribute("property") || "meta";
    consider("meta", `meta[${name}]`, content);
  }
  for (const el of document.querySelectorAll("a[href^='mailto:']")) {
    consider("mailto", collectSelector(el), el.getAttribute("href") ?? "");
  }

  const unique = new Map<string, PlaceholderHit>();
  for (const hit of hits) unique.set(`${hit.pattern}|${hit.source}|${hit.selector}|${hit.value}`, hit);
  return [...unique.values()];
}

export function runAssetChecks(pageUrl: string): AssetIssue[] {
  const issues: AssetIssue[] = [];
  for (const img of document.querySelectorAll("img")) {
    if (!(img instanceof HTMLImageElement)) continue;
    if (!img.getAttribute("src") && !img.getAttribute("srcset")) continue;
    if (img.naturalWidth === 0) {
      issues.push({
        kind: "broken-image",
        selector: collectSelector(img),
        evidence: `naturalWidth=0 src=${img.currentSrc || img.getAttribute("src") || ""}`,
      });
    }
  }

  const fontNeedles = ["fonts.googleapis.com", "fonts.gstatic.com"];
  const resourceUrls: { url: string; selector: string }[] = [];
  for (const el of document.querySelectorAll("link[href], script[src], img[src], source[src], iframe[src]")) {
    const url = el.getAttribute("href") || el.getAttribute("src") || "";
    resourceUrls.push({ url, selector: collectSelector(el) });
  }
  for (const entry of performance.getEntriesByType("resource")) {
    resourceUrls.push({ url: entry.name, selector: "performance" });
  }

  const seenFonts = new Set<string>();
  const seenMixed = new Set<string>();
  const pageIsHttps = pageUrl.startsWith("https:");
  for (const resource of resourceUrls) {
    const url = resource.url;
    if (fontNeedles.some((needle) => url.includes(needle)) && !seenFonts.has(url)) {
      seenFonts.add(url);
      issues.push({
        kind: "google-fonts",
        selector: resource.selector,
        evidence: url,
      });
    }
    if (pageIsHttps && url.startsWith("http:") && !seenMixed.has(url)) {
      seenMixed.add(url);
      issues.push({
        kind: "mixed-content",
        selector: resource.selector,
        evidence: url,
      });
    }
  }

  return issues;
}

export function runSeoSnapshot(): SeoSnapshot {
  const meta = (selector: string) => document.querySelector(selector)?.getAttribute("content")?.trim() ?? "";
  const favicon =
    document.querySelector("link[rel='icon']") ||
    document.querySelector("link[rel='shortcut icon']") ||
    document.querySelector("link[rel='apple-touch-icon']") ||
    document.querySelector("link[rel~='icon']");
  return {
    title: document.title.trim(),
    description: meta("meta[name='description']"),
    ogTitle: meta("meta[property='og:title']"),
    ogDescription: meta("meta[property='og:description']"),
    ogImage: meta("meta[property='og:image']"),
    faviconHref: favicon?.getAttribute("href") ?? "",
    hasFaviconLink: Boolean(favicon),
  };
}

export function collectLinks(): CollectedLink[] {
  return [...document.querySelectorAll("a[href]")].map((el) => ({
    href: (el as HTMLAnchorElement).href,
    selector: collectSelector(el),
    text: (el.textContent ?? "").trim().slice(0, 80),
  }));
}

export function inspectActiveFocus(): FocusIssue | null {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const style = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  const selector = collectSelector(el);
  if (el.getAttribute("aria-hidden") === "true" || el.closest("[aria-hidden='true']")) {
    return { selector, reason: "aria-hidden", evidence: "Focused element is aria-hidden=true" };
  }
  if ((el as HTMLElement).inert || el.closest("[inert]")) {
    return { selector, reason: "inert", evidence: "Focused element is inert" };
  }
  if (Number(style.opacity) === 0) {
    return { selector, reason: "opacity", evidence: "Focused element has opacity: 0" };
  }
  if (style.visibility === "hidden" || style.display === "none") {
    return { selector, reason: "invisible", evidence: `Focused element is ${style.visibility}/${style.display}` };
  }
  if (rect.width < 1 || rect.height < 1) {
    return {
      selector,
      reason: "zero-size",
      evidence: `Focused element bounding box is ${Math.round(rect.width)}×${Math.round(rect.height)}`,
    };
  }
  return null;
}
