import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import {
  type AuditOptions,
  type AuditResult,
  type Finding,
  type ScreenshotEvidence,
  type Viewport,
} from "../types.js";
import { isLocalHostname, nowStamps, parseForbid, parseLang, parseViewports } from "../util.js";
import type {
  AssetIssue,
  CollectedLink,
  FocusIssue,
  LayoutIssue,
  OcclusionIssue,
  PlaceholderHit,
  SeoSnapshot,
} from "./browser-checks.js";
import { buildScorecard, makeFinding, passFinding, summarize } from "./findings.js";
import { BROWSER_CHECKS_SCRIPT } from "./inject.js";
import { checkLinks, faviconExists, shouldCheckLink } from "./links.js";
import { resolveTarget } from "./target.js";

export interface RunAuditResult {
  result: AuditResult;
  outDir: string;
}

function viewportKey(viewport: Viewport, reducedMotion: boolean): string {
  return reducedMotion ? `${viewport.label}-reduced-motion` : viewport.label;
}

async function preparePage(page: Page, url: string): Promise<void> {
  await page.addInitScript({ content: BROWSER_CHECKS_SCRIPT });
  const response = await page.goto(url, { waitUntil: "networkidle", timeout: 45000 });
  if (!response) {
    throw new Error(`No response while loading ${url}`);
  }
  if (response.status() >= 400) {
    throw new Error(`Target returned HTTP ${response.status()} for ${url}`);
  }
  await page.addScriptTag({ content: BROWSER_CHECKS_SCRIPT });
  await page.waitForTimeout(150);
}

async function waitForImages(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const images = [...document.images];
    await Promise.all(
      images.map(
        (img) =>
          img.complete ||
          new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          }),
      ),
    );
  });
}

async function captureScreenshot(
  page: Page,
  outDir: string,
  viewport: Viewport,
  reducedMotion: boolean,
): Promise<ScreenshotEvidence> {
  const capturedAt = new Date().toISOString();
  const filename = `${viewportKey(viewport, reducedMotion)}.png`;
  const relativePath = join("screenshots", filename);
  await mkdir(join(outDir, "screenshots"), { recursive: true });
  await page.screenshot({
    path: join(outDir, relativePath),
    fullPage: true,
    type: "png",
  });
  return {
    viewport: viewportKey(viewport, reducedMotion),
    width: viewport.width,
    height: viewport.height,
    reducedMotion,
    filename,
    relativePath: relativePath.replaceAll("\\", "/"),
    capturedAt,
  };
}

async function runKeyboardCheck(page: Page, viewportLabel: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  await page.evaluate(() => {
    (document.body as HTMLElement | null)?.focus?.();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      const selector =
        el && el !== document.body && el !== document.documentElement
          ? window.__handoffproof.collectSelector(el)
          : "";
      return {
        selector,
        issue: window.__handoffproof.inspectActiveFocus(),
      };
    });
    if (!info.selector) break;
    if (seen.has(info.selector) && i > 0) break;
    seen.add(info.selector);
    const issue = info.issue as FocusIssue | null;
    if (issue) {
      findings.push(
        makeFinding({
          category: "keyboard",
          severity: "fail",
          titleEn: "Hidden or invisible keyboard focus target",
          titleZh: "键盘焦点落在隐藏或不可见元素上",
          detailEn: `${issue.reason}: ${issue.evidence}`,
          detailZh: `${issue.reason}：${issue.evidence}`,
          remediationEn:
            "Remove hidden controls from the tab order, or make the focused control visible. Do not leave opacity:0, aria-hidden, inert, or zero-size elements focusable.",
          remediationZh:
            "将隐藏控件移出 Tab 顺序，或让获得焦点的控件可见。不要让 opacity:0、aria-hidden、inert 或零尺寸元素可聚焦。",
          viewport: viewportLabel,
          selector: issue.selector,
          evidence: issue.evidence,
        }),
      );
    }
  }

  if (findings.length === 0) {
    findings.push(
      passFinding(
        "keyboard",
        "Keyboard focus targets are visible",
        "键盘焦点目标均可见",
        viewportLabel,
      ),
    );
  }
  return findings;
}

function layoutFindings(
  viewportLabel: string,
  overflow: { scrollWidth: number; clientWidth: number } | null,
  issues: LayoutIssue[],
  category: "layout" | "motion",
): Finding[] {
  const findings: Finding[] = [];
  if (overflow) {
    findings.push(
      makeFinding({
        category,
        severity: "fail",
        titleEn: "Horizontal overflow",
        titleZh: "页面出现横向溢出",
        detailEn: `Document scrollWidth ${overflow.scrollWidth}px exceeds clientWidth ${overflow.clientWidth}px.`,
        detailZh: `文档 scrollWidth ${overflow.scrollWidth}px 超过 clientWidth ${overflow.clientWidth}px。`,
        remediationEn:
          "Constrain wide media, tables, and fixed-width blocks with max-width:100% and fluid layout so the page does not scroll sideways.",
        remediationZh: "为过宽的媒体、表格和固定宽度区块设置 max-width:100% 与流式布局，避免页面横向滚动。",
        viewport: viewportLabel,
        selector: "html",
        evidence: `scrollWidth=${overflow.scrollWidth}; clientWidth=${overflow.clientWidth}`,
      }),
    );
  }
  for (const issue of issues) {
    if (issue.kind === "clip") {
      findings.push(
        makeFinding({
          category,
          severity: "warn",
          titleEn: "Heading or control text is clipped",
          titleZh: "标题或控件文字被裁切",
          detailEn: issue.evidence,
          detailZh: issue.evidence,
          remediationEn: "Allow wrapping or increase the control size so labels and headings remain fully readable.",
          remediationZh: "允许换行或增大控件尺寸，确保标题与按钮文字完整可读。",
          viewport: viewportLabel,
          selector: issue.selector,
          evidence: issue.evidence,
        }),
      );
    } else if (issue.kind === "overlap") {
      findings.push(
        makeFinding({
          category,
          severity: "fail",
          titleEn: "Interactive elements overlap",
          titleZh: "可交互元素发生重叠",
          detailEn: issue.evidence,
          detailZh: issue.evidence,
          remediationEn: "Separate buttons and links so each control has its own hit target at this viewport.",
          remediationZh: "在该视口下分开按钮与链接，确保每个控件拥有独立点击区域。",
          viewport: viewportLabel,
          selector: issue.selector,
          evidence: issue.evidence,
        }),
      );
    }
  }
  if (findings.length === 0) {
    findings.push(
      passFinding(
        category,
        category === "motion" ? "Reduced-motion layout is stable" : "Layout fits the viewport",
        category === "motion" ? "减少动态效果下布局稳定" : "布局适应该视口",
        viewportLabel,
      ),
    );
  }
  return findings;
}

function occlusionFindings(viewportLabel: string, issues: OcclusionIssue[]): Finding[] {
  if (issues.length === 0) {
    return [
      passFinding(
        "occlusion",
        "Fixed headers do not cover controls",
        "固定页头未遮挡控件",
        viewportLabel,
      ),
    ];
  }
  return issues.map((issue) =>
    makeFinding({
      category: "occlusion",
      severity: "fail",
      titleEn: "Fixed or sticky header covers content",
      titleZh: "固定或粘性页头遮挡内容",
      detailEn: issue.evidence,
      detailZh: issue.evidence,
      remediationEn:
        "Add offset padding or scroll-margin so primary content and controls sit below the fixed header, and keep header hit-testing from intercepting those controls.",
      remediationZh: "为固定页头预留内边距或 scroll-margin，确保主内容与控件位于页头下方，避免页头拦截点击。",
      viewport: viewportLabel,
      selector: issue.selector,
      evidence: `${issue.headerSelector} → ${issue.evidence}`,
    }),
  );
}

function placeholderFindings(hits: PlaceholderHit[]): Finding[] {
  if (hits.length === 0) {
    return [passFinding("placeholders", "No placeholder or leftover strings found", "未发现占位符或配置残留")];
  }
  return hits.map((hit) =>
    makeFinding({
      category: "placeholders",
      severity: "fail",
      titleEn: `Placeholder leftover: ${hit.pattern}`,
      titleZh: `发现占位残留：${hit.pattern}`,
      detailEn: `Matched "${hit.pattern}" in ${hit.source}: ${hit.value}`,
      detailZh: `在 ${hit.source} 中匹配到 “${hit.pattern}”：${hit.value}`,
      remediationEn:
        "Replace template copy, sample emails, TODO/TBD notes, example.com URLs, and author leftovers before client handoff.",
      remediationZh: "在客户交付前替换模板文案、示例邮箱、TODO/TBD、example.com 链接以及作者残留信息。",
      selector: hit.selector,
      evidence: `${hit.source}: ${hit.value}`,
    }),
  );
}

function assetFindings(issues: AssetIssue[]): Finding[] {
  const findings: Finding[] = [];
  for (const issue of issues) {
    if (issue.kind === "broken-image") {
      findings.push(
        makeFinding({
          category: "assets",
          severity: "fail",
          titleEn: "Broken image",
          titleZh: "图片加载失败",
          detailEn: issue.evidence,
          detailZh: issue.evidence,
          remediationEn: "Restore the missing image file or update the src/srcset to a valid asset.",
          remediationZh: "恢复缺失的图片文件，或将 src/srcset 更新为有效资源。",
          selector: issue.selector,
          evidence: issue.evidence,
        }),
      );
    } else if (issue.kind === "google-fonts") {
      findings.push(
        makeFinding({
          category: "assets",
          severity: "warn",
          titleEn: "Remote Google Fonts detected",
          titleZh: "检测到远程 Google Fonts",
          detailEn: issue.evidence,
          detailZh: issue.evidence,
          remediationEn:
            "Self-host fonts or confirm the client accepts the third-party request, privacy impact, and extra network dependency.",
          remediationZh: "建议自托管字体，或确认客户接受第三方请求、隐私影响与额外网络依赖。",
          selector: issue.selector,
          evidence: issue.evidence,
        }),
      );
    } else if (issue.kind === "mixed-content") {
      findings.push(
        makeFinding({
          category: "assets",
          severity: "fail",
          titleEn: "Mixed HTTP content on HTTPS page",
          titleZh: "HTTPS 页面加载了 HTTP 混合内容",
          detailEn: issue.evidence,
          detailZh: issue.evidence,
          remediationEn: "Serve every script, stylesheet, image, and font over HTTPS.",
          remediationZh: "所有脚本、样式、图片与字体均应通过 HTTPS 提供。",
          selector: issue.selector,
          evidence: issue.evidence,
        }),
      );
    }
  }
  return findings;
}

function seoFindings(seo: SeoSnapshot, faviconOk: boolean): Finding[] {
  const findings: Finding[] = [];
  const required: { ok: boolean; fail: boolean; titleEn: string; titleZh: string; detail: string; fixEn: string; fixZh: string }[] = [
    {
      ok: Boolean(seo.title),
      fail: true,
      titleEn: "Missing document title",
      titleZh: "缺少页面标题",
      detail: "The <title> element is empty or absent.",
      fixEn: "Add a unique, descriptive <title> for the page.",
      fixZh: "为页面添加唯一且描述准确的 <title>。",
    },
    {
      ok: Boolean(seo.description),
      fail: false,
      titleEn: "Missing meta description",
      titleZh: "缺少 meta description",
      detail: "No meta name=description content was found.",
      fixEn: "Add a concise meta description for search snippets and client review.",
      fixZh: "添加简洁的 meta description，便于搜索摘要与客户审阅。",
    },
    {
      ok: Boolean(seo.ogTitle),
      fail: false,
      titleEn: "Missing og:title",
      titleZh: "缺少 og:title",
      detail: "Open Graph title is missing.",
      fixEn: "Add <meta property=\"og:title\"> for share previews.",
      fixZh: "添加 <meta property=\"og:title\"> 以完善分享预览。",
    },
    {
      ok: Boolean(seo.ogDescription),
      fail: false,
      titleEn: "Missing og:description",
      titleZh: "缺少 og:description",
      detail: "Open Graph description is missing.",
      fixEn: "Add <meta property=\"og:description\"> for share previews.",
      fixZh: "添加 <meta property=\"og:description\"> 以完善分享预览。",
    },
    {
      ok: Boolean(seo.ogImage),
      fail: false,
      titleEn: "Missing og:image",
      titleZh: "缺少 og:image",
      detail: "Open Graph image is missing.",
      fixEn: "Add <meta property=\"og:image\"> with an absolute URL to a 1200×630 share image.",
      fixZh: "添加 <meta property=\"og:image\">，使用指向 1200×630 分享图的绝对地址。",
    },
    {
      ok: faviconOk,
      fail: false,
      titleEn: "Missing favicon",
      titleZh: "缺少网站图标",
      detail: "No reachable favicon link or /favicon.ico was found.",
      fixEn: "Add a favicon link and ship the icon file with the site.",
      fixZh: "添加 favicon 链接，并随站点一并交付图标文件。",
    },
  ];

  for (const item of required) {
    if (item.ok) {
      findings.push(passFinding("seo", item.titleEn.replace("Missing ", "").replace("缺少", "已提供"), item.titleZh.replace("缺少", "已提供")));
    } else {
      findings.push(
        makeFinding({
          category: "seo",
          severity: item.fail ? "fail" : "warn",
          titleEn: item.titleEn,
          titleZh: item.titleZh,
          detailEn: item.detail,
          detailZh: item.detail,
          remediationEn: item.fixEn,
          remediationZh: item.fixZh,
          selector: "head",
          evidence: item.detail,
        }),
      );
    }
  }
  return findings;
}

export async function runAudit(options: AuditOptions): Promise<RunAuditResult> {
  const started = nowStamps();
  const lang = parseLang(options.lang);
  const viewports = parseViewports(options.viewports);
  const forbid = parseForbid(options.forbid);
  const brand = options.brand?.trim() || "Your Agency";
  const client = options.client?.trim() || "Client";
  const project = options.project?.trim() || "Website";
  const reducedMotion = Boolean(options.reducedMotion);
  const outDir = options.outDir ?? "handoffproof-report";
  await mkdir(outDir, { recursive: true });

  const resolved = await resolveTarget(options.target);
  let browser: Browser | undefined;
  const findings: Finding[] = [];
  const screenshots: ScreenshotEvidence[] = [];

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: viewports[0]!.width, height: viewports[0]!.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await preparePage(page, resolved.url);
    await waitForImages(page);

    const pageUrl = page.url();
    const localTarget = isLocalHostname(new URL(pageUrl).hostname);

    const placeholderHits = (await page.evaluate(
      ({ forbidList, local }) => window.__handoffproof.runPlaceholderChecks(forbidList, local),
      { forbidList: forbid, local: localTarget },
    )) as PlaceholderHit[];
    findings.push(...placeholderFindings(placeholderHits));

    const seo = (await page.evaluate(() => window.__handoffproof.runSeoSnapshot())) as SeoSnapshot;
    const faviconOk = await faviconExists(pageUrl, seo.faviconHref || undefined);
    findings.push(...seoFindings(seo, faviconOk));

    const assetIssues = (await page.evaluate(
      (url) => window.__handoffproof.runAssetChecks(url),
      pageUrl,
    )) as AssetIssue[];
    const asset = assetFindings(assetIssues);

    const links = (await page.evaluate(() => window.__handoffproof.collectLinks())) as CollectedLink[];
    const checkable = links.filter((link) => shouldCheckLink(link.href, pageUrl));
    const linkResults = await checkLinks(checkable.map((link) => link.href));
    const failedLinks = linkResults.filter((result) => !result.ok);
    for (const failed of failedLinks) {
      const source = checkable.find((link) => link.href === failed.href);
      asset.push(
        makeFinding({
          category: "assets",
          severity: "fail",
          titleEn: "Broken same-origin link",
          titleZh: "同源链接无法访问",
          detailEn: `${failed.href} returned ${failed.status ?? failed.error ?? "an error"}`,
          detailZh: `${failed.href} 返回 ${failed.status ?? failed.error ?? "错误"}`,
          remediationEn: "Fix or remove the broken link before handoff.",
          remediationZh: "交付前修复或移除失效链接。",
          selector: source?.selector,
          evidence: `${failed.href} → ${failed.status ?? failed.error ?? "error"}`,
        }),
      );
    }
    if (asset.length === 0) {
      findings.push(passFinding("assets", "Assets and same-origin links loaded", "资源与同源链接均可访问"));
    } else {
      findings.push(...asset);
      if (!asset.some((f) => f.severity === "fail" && f.title.en === "Broken image") &&
          !assetIssues.some((i) => i.kind === "broken-image")) {
        findings.push(passFinding("assets", "Images loaded successfully", "图片均已成功加载"));
      }
    }

    const modes = reducedMotion ? [false, true] : [false];
    for (const viewport of viewports) {
      for (const motion of modes) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.emulateMedia({ reducedMotion: motion ? "reduce" : "no-preference" });
        await page.waitForTimeout(80);
        const label = viewportKey(viewport, motion);
        const layout = (await page.evaluate(() => window.__handoffproof.runLayoutChecks())) as {
          overflow: { scrollWidth: number; clientWidth: number } | null;
          issues: LayoutIssue[];
        };
        findings.push(...layoutFindings(label, layout.overflow, layout.issues, motion ? "motion" : "layout"));

        if (!motion) {
          const occlusion = (await page.evaluate(() =>
            window.__handoffproof.runOcclusionChecks(),
          )) as OcclusionIssue[];
          findings.push(...occlusionFindings(label, occlusion));
          findings.push(...(await runKeyboardCheck(page, label)));
          screenshots.push(await captureScreenshot(page, outDir, viewport, false));
        } else {
          screenshots.push(await captureScreenshot(page, outDir, viewport, true));
        }
      }
    }

    await context.close();
  } finally {
    await browser?.close();
    await resolved.close();
  }

  const finished = nowStamps();
  const summary = summarize(findings);
  const result: AuditResult = {
    meta: {
      brand,
      client,
      project,
      lang,
      target: options.target,
      resolvedUrl: resolved.url,
      startedAt: started.iso,
      finishedAt: finished.iso,
      localTimestamp: finished.local,
      utcTimestamp: finished.utc,
      viewports,
      reducedMotion,
      forbid,
      userAgent: "HandoffProof Playwright Chromium",
    },
    verdict: summary.verdict,
    findings,
    scorecard: buildScorecard(findings),
    screenshots,
    summary: {
      pass: summary.pass,
      warn: summary.warn,
      fail: summary.fail,
      total: summary.total,
    },
  };

  await writeFile(join(outDir, "report.json"), JSON.stringify(result, null, 2), "utf8");
  return { result, outDir };
}

export { resolveTarget } from "./target.js";
export { startStaticServer } from "./static-server.js";
