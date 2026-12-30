import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { isHttpUrl } from "../util.js";
import { startStaticServer, type StaticServer } from "./static-server.js";

export interface ResolvedTarget {
  input: string;
  url: string;
  localDir?: string;
  server?: StaticServer;
  close: () => Promise<void>;
}

export async function resolveTarget(target: string): Promise<ResolvedTarget> {
  const trimmed = target.trim();
  if (!trimmed) {
    throw new Error("Provide a URL or a local static site directory.");
  }

  if (isHttpUrl(trimmed)) {
    return {
      input: trimmed,
      url: trimmed,
      close: async () => undefined,
    };
  }

  const localDir = resolve(trimmed);
  if (!existsSync(localDir)) {
    throw new Error(`Target not found: ${target}`);
  }
  const stats = statSync(localDir);
  if (stats.isFile()) {
    throw new Error(`Target is a file. Pass the site directory or a URL: ${target}`);
  }
  if (!stats.isDirectory()) {
    throw new Error(`Target is not a URL or directory: ${target}`);
  }

  const server = await startStaticServer(localDir);
  return {
    input: trimmed,
    url: server.url,
    localDir,
    server,
    close: () => server.close(),
  };
}
