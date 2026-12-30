import { createHash } from "node:crypto";
import { DEFAULT_VIEWPORTS, type Lang, type Viewport } from "./types.js";

export function parseViewports(input?: string | Viewport[]): Viewport[] {
  if (!input) return DEFAULT_VIEWPORTS.map((v) => ({ ...v }));
  if (Array.isArray(input)) {
    if (input.length === 0) return DEFAULT_VIEWPORTS.map((v) => ({ ...v }));
    return input.map((v) => ({
      width: v.width,
      height: v.height,
      label: v.label || `${v.width}x${v.height}`,
    }));
  }
  const parts = input
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return DEFAULT_VIEWPORTS.map((v) => ({ ...v }));
  return parts.map((part) => {
    const match = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(part);
    if (!match) {
      throw new Error(`Invalid viewport "${part}". Use WIDTHxHEIGHT, e.g. 390x844.`);
    }
    const width = Number(match[1]);
    const height = Number(match[2]);
    if (width < 200 || height < 200 || width > 4096 || height > 4096) {
      throw new Error(`Viewport ${part} is outside the supported 200–4096 range.`);
    }
    const preset = DEFAULT_VIEWPORTS.find((v) => v.width === width && v.height === height);
    return { width, height, label: preset?.label ?? `${width}x${height}` };
  });
}

export function parseForbid(input?: string[] | string): string[] {
  if (!input) return [];
  const values = Array.isArray(input) ? input : input.split(",");
  return [...new Set(values.map((v) => v.trim()).filter(Boolean))];
}

export function parseLang(input?: string): Lang {
  const value = (input ?? "bilingual").toLowerCase();
  if (value === "en" || value === "zh" || value === "bilingual") return value;
  throw new Error(`Invalid --lang "${input}". Use en, zh, or bilingual.`);
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function isLocalHostname(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".localhost")
  );
}

export function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "item";
}

export function findingId(parts: string[]): string {
  return createHash("sha1").update(parts.join("|")).digest("hex").slice(0, 12);
}

export function cssEscapeIdent(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}

export function nowStamps(date = new Date()): {
  iso: string;
  utc: string;
  local: string;
} {
  const iso = date.toISOString();
  const utc = iso.replace("T", " ").replace("Z", " UTC");
  const local = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "long",
  }).format(date);
  return { iso, utc, local };
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function escapeMd(value: string): string {
  return value.replaceAll("|", "\\|").replaceAll("\n", " ");
}

export function pickText(lang: Lang, text: { en: string; zh: string }): string {
  if (lang === "zh") return text.zh;
  if (lang === "en") return text.en;
  return `${text.en} / ${text.zh}`;
}
