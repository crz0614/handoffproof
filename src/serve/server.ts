import { createReadStream, existsSync } from "node:fs";
import { mkdir, readFile, stat } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { extname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { runAudit } from "../auditor/index.js";
import { writeReports } from "../report/index.js";
import type { AuditResult, Lang } from "../types.js";
import { UI_HTML } from "./ui.js";

export interface ServeOptions {
  port: number;
  host?: string;
  workRoot?: string;
}

interface Job {
  id: string;
  status: "running" | "success" | "failure";
  createdAt: string;
  result?: AuditResult;
  error?: string;
  outDir: string;
}

const jobs = new Map<string, Job>();

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(data);
}

function sendText(res: ServerResponse, status: number, body: string, type: string): void {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

function contentType(filePath: string): string {
  switch (extname(filePath)) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".json":
      return "application/json; charset=utf-8";
    case ".md":
      return "text/markdown; charset=utf-8";
    case ".png":
      return "image/png";
    case ".zip":
      return "application/zip";
    default:
      return "application/octet-stream";
  }
}

async function serveFile(res: ServerResponse, filePath: string, downloadName?: string): Promise<void> {
  if (!existsSync(filePath)) {
    sendJson(res, 404, { error: "Not found" });
    return;
  }
  const info = await stat(filePath);
  const headers: Record<string, string | number> = {
    "content-type": contentType(filePath),
    "content-length": info.size,
    "cache-control": "no-store",
  };
  if (downloadName) headers["content-disposition"] = `attachment; filename="${downloadName}"`;
  res.writeHead(200, headers);
  createReadStream(filePath).pipe(res);
}

async function startJob(workRoot: string, payload: Record<string, unknown>): Promise<Job> {
  const id = randomUUID();
  const outDir = join(workRoot, id);
  await mkdir(outDir, { recursive: true });
  const job: Job = {
    id,
    status: "running",
    createdAt: new Date().toISOString(),
    outDir,
  };
  jobs.set(id, job);

  void (async () => {
    try {
      const target = String(payload.target ?? "").trim();
      if (!target) throw new Error("Target is required.");
      const { result } = await runAudit({
        target,
        brand: String(payload.brand ?? "Your Agency"),
        client: String(payload.client ?? "Client"),
        project: String(payload.project ?? "Website"),
        lang: (String(payload.lang ?? "bilingual") as Lang) || "bilingual",
        viewports: String(payload.viewports ?? "390x844,768x1024,1440x900"),
        reducedMotion: Boolean(payload.reducedMotion),
        forbid: String(payload.forbid ?? ""),
        outDir,
      });
      await writeReports(result, outDir, "html");
      job.result = result;
      job.status = "success";
    } catch (error) {
      job.status = "failure";
      job.error = error instanceof Error ? error.message : String(error);
    }
  })();

  return job;
}

export async function startServe(options: ServeOptions): Promise<{ url: string; close: () => Promise<void> }> {
  const host = options.host ?? "127.0.0.1";
  const workRoot = resolve(options.workRoot ?? join(process.cwd(), ".handoffproof", "jobs"));
  await mkdir(workRoot, { recursive: true });

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", `http://${host}:${options.port}`);
      if (req.method === "GET" && url.pathname === "/") {
        sendText(res, 200, UI_HTML, "text/html; charset=utf-8");
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/health") {
        sendJson(res, 200, { ok: true, service: "handoffproof" });
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/audit") {
        const raw = await readBody(req);
        const payload = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        const job = await startJob(workRoot, payload);
        sendJson(res, 202, { id: job.id, status: job.status });
        return;
      }
      const jobMatch = /^\/api\/jobs\/([^/]+)(?:\/(.*))?$/.exec(url.pathname);
      if (req.method === "GET" && jobMatch) {
        const job = jobs.get(jobMatch[1] ?? "");
        if (!job) {
          sendJson(res, 404, { error: "Unknown job" });
          return;
        }
        const rest = jobMatch[2];
        if (!rest) {
          sendJson(res, 200, {
            id: job.id,
            status: job.status,
            error: job.error,
            result: job.result,
          });
          return;
        }
        if (job.status !== "success") {
          sendJson(res, 409, { error: "Job is not complete" });
          return;
        }
        if (rest.startsWith("screenshots/")) {
          const filename = rest.slice("screenshots/".length);
          if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
            sendJson(res, 400, { error: "Invalid screenshot name" });
            return;
          }
          await serveFile(res, join(job.outDir, "screenshots", filename));
          return;
        }
        const allowed = new Set(["certificate.html", "report.json", "report.md", "evidence-bundle.zip"]);
        if (!allowed.has(rest)) {
          sendJson(res, 404, { error: "Not found" });
          return;
        }
        const download = url.searchParams.get("download") === "1" || rest.endsWith(".zip");
        await serveFile(res, join(job.outDir, rest), download ? rest : undefined);
        return;
      }
      sendJson(res, 404, { error: "Not found" });
    } catch (error) {
      sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
    }
  });

  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(options.port, host, () => resolveListen());
  });

  const address = server.address();
  const boundPort = typeof address === "object" && address ? address.port : options.port;
  const url = `http://${host}:${boundPort}/`;
  process.stdout.write(`HandoffProof UI: ${url}\n`);
  return {
    url,
    close: () =>
      new Promise((resolveClose, reject) => {
        server.close((err) => (err ? reject(err) : resolveClose()));
      }),
  };
}

export function getJobForTests(id: string): Job | undefined {
  return jobs.get(id);
}

export async function readJobFile(id: string, name: string): Promise<Buffer> {
  const job = jobs.get(id);
  if (!job) throw new Error("Unknown job");
  return readFile(join(job.outDir, name));
}
