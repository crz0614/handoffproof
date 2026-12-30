export interface LinkCheckResult {
  href: string;
  status: number | null;
  ok: boolean;
  error?: string;
}

const SKIP = /^(mailto:|tel:|javascript:|data:|blob:|#)/i;

export function shouldCheckLink(href: string, pageUrl: string): boolean {
  if (!href || SKIP.test(href)) return false;
  try {
    const url = new URL(href, pageUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    const page = new URL(pageUrl);
    return url.origin === page.origin;
  } catch {
    return false;
  }
}

export async function checkLink(href: string, timeoutMs = 8000): Promise<LinkCheckResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response = await fetch(href, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
    });
    if (response.status === 405 || response.status === 501 || response.status === 403) {
      response = await fetch(href, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
      });
    }
    return { href, status: response.status, ok: response.status < 400 };
  } catch (error) {
    try {
      const response = await fetch(href, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
      });
      return { href, status: response.status, ok: response.status < 400 };
    } catch (retryError) {
      return {
        href,
        status: null,
        ok: false,
        error: retryError instanceof Error ? retryError.message : String(retryError),
      };
    }
  } finally {
    clearTimeout(timer);
  }
}

export async function checkLinks(hrefs: string[]): Promise<LinkCheckResult[]> {
  const unique = [...new Set(hrefs)];
  const results: LinkCheckResult[] = [];
  const concurrency = 6;
  for (let i = 0; i < unique.length; i += concurrency) {
    const batch = unique.slice(i, i + concurrency);
    results.push(...(await Promise.all(batch.map((href) => checkLink(href)))));
  }
  return results;
}

export async function faviconExists(pageUrl: string, href: string | undefined): Promise<boolean> {
  const candidates = [];
  if (href) {
    try {
      candidates.push(new URL(href, pageUrl).toString());
    } catch {
      // ignore invalid href
    }
  }
  try {
    candidates.push(new URL("/favicon.ico", pageUrl).toString());
  } catch {
    // ignore
  }
  for (const candidate of candidates) {
    const result = await checkLink(candidate, 5000);
    if (result.ok) return true;
  }
  return false;
}
