export const UI_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>HandoffProof</title>
  <style>
    :root {
      --bg: #10151c;
      --panel: #18212c;
      --ink: #eef3f8;
      --muted: #9aabbd;
      --line: #2b3a4c;
      --accent: #d7b46a;
      --pass: #3dbe7a;
      --warn: #e0b14a;
      --fail: #ef6b6b;
    }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Segoe UI", "PingFang SC", sans-serif; background: radial-gradient(circle at top, #1b2838, var(--bg)); color: var(--ink); }
    header { padding: 28px 32px 8px; }
    header h1 { margin: 0; font-size: 28px; letter-spacing: 0.04em; }
    header p { color: var(--muted); max-width: 720px; }
    main { display: grid; grid-template-columns: 340px 1fr; gap: 20px; padding: 16px 32px 40px; }
    form, .panel { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 18px; }
    label { display: block; font-size: 12px; color: var(--muted); margin: 12px 0 6px; }
    input, select { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: #101820; color: var(--ink); font-size: 13px; }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    button { margin-top: 16px; width: 100%; padding: 12px; border: 0; border-radius: 10px; background: var(--accent); color: #1b1408; font-weight: 700; cursor: pointer; }
    button:disabled { opacity: 0.6; cursor: wait; }
    .status { display: inline-flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 999px; background: #101820; color: var(--muted); font-size: 13px; }
    .status.running { color: var(--accent); }
    .status.success { color: var(--pass); }
    .status.failure { color: var(--fail); }
    .empty, .idle { color: var(--muted); padding: 28px 8px; }
    .verdict { font-size: 28px; margin: 8px 0 16px; }
    .verdict.PASS { color: var(--pass); }
    .verdict.WARN { color: var(--warn); }
    .verdict.FAIL { color: var(--fail); }
    .findings { display: grid; gap: 10px; max-height: 420px; overflow: auto; }
    .finding { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; }
    .finding.fail { border-color: #7a3030; }
    .finding.warn { border-color: #7a6230; }
    .finding.pass { border-color: #2d5a40; }
    .finding small { color: var(--muted); }
    .shots { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-top: 16px; }
    .shots img { width: 100%; border-radius: 10px; border: 1px solid var(--line); background: white; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
    .actions a, .actions button { width: auto; margin: 0; padding: 8px 12px; text-decoration: none; background: #243244; color: var(--ink); border-radius: 8px; font-weight: 600; }
    .error { color: var(--fail); white-space: pre-wrap; }
    @media (max-width: 900px) { main { grid-template-columns: 1fr; padding: 16px; } }
  </style>
</head>
<body>
  <header>
    <h1>HandoffProof</h1>
    <p>Run a local pre-launch audit, preview pass/warn/fail findings, and export a white-label bilingual handoff certificate.</p>
  </header>
  <main>
    <form id="audit-form">
      <label for="target">Live URL or local static directory</label>
      <input id="target" name="target" placeholder="https://staging.example or ./dist" required />
      <div class="row">
        <div>
          <label for="brand">Agency brand</label>
          <input id="brand" name="brand" value="Your Agency" />
        </div>
        <div>
          <label for="client">Client</label>
          <input id="client" name="client" value="Client" />
        </div>
      </div>
      <label for="project">Project</label>
      <input id="project" name="project" value="Website" />
      <div class="row">
        <div>
          <label for="lang">Language</label>
          <select id="lang" name="lang">
            <option value="bilingual">Bilingual EN/ZH</option>
            <option value="en">English</option>
            <option value="zh">中文</option>
          </select>
        </div>
        <div>
          <label for="viewports">Viewports</label>
          <input id="viewports" name="viewports" value="390x844,768x1024,1440x900" />
        </div>
      </div>
      <label for="forbid">Forbidden leftover strings</label>
      <input id="forbid" name="forbid" placeholder="Author Name, Template Co" />
      <label><input id="reducedMotion" name="reducedMotion" type="checkbox" /> Also test reduced motion</label>
      <button id="run" type="submit">Run audit</button>
    </form>
    <section class="panel">
      <div id="status" class="status idle">Idle — waiting for an audit</div>
      <div id="idle" class="idle">Enter a URL or local directory, then run the audit. Results, screenshots, and the sign-off certificate will appear here.</div>
      <div id="running" hidden>
        <p>Running deterministic Playwright checks across viewports…</p>
      </div>
      <div id="failure" hidden>
        <p class="error" id="error-text"></p>
      </div>
      <div id="success" hidden>
        <div id="verdict" class="verdict"></div>
        <p id="summary"></p>
        <div id="empty" class="empty" hidden>The audit completed with no recorded findings.</div>
        <div id="findings" class="findings"></div>
        <div id="shots" class="shots"></div>
        <div class="actions">
          <a id="open-cert" href="#" target="_blank" rel="noreferrer">Open certificate</a>
          <button id="print-cert" type="button">Print / PDF</button>
          <a id="download-html" href="#">Download HTML</a>
          <a id="download-json" href="#">Download JSON</a>
          <a id="download-md" href="#">Download Markdown</a>
          <a id="download-zip" href="#">Download evidence bundle</a>
        </div>
      </div>
    </section>
  </main>
  <script>
    const form = document.getElementById("audit-form");
    const statusEl = document.getElementById("status");
    const idleEl = document.getElementById("idle");
    const runningEl = document.getElementById("running");
    const failureEl = document.getElementById("failure");
    const successEl = document.getElementById("success");
    const runBtn = document.getElementById("run");

    function setState(state, message) {
      statusEl.className = "status " + state;
      statusEl.textContent = message;
      idleEl.hidden = state !== "idle";
      runningEl.hidden = state !== "running";
      failureEl.hidden = state !== "failure";
      successEl.hidden = state !== "success";
    }

    function renderResult(job) {
      const result = job.result;
      const verdict = document.getElementById("verdict");
      verdict.className = "verdict " + result.verdict;
      verdict.textContent = result.verdict;
      document.getElementById("summary").textContent =
        result.summary.fail + " fail · " + result.summary.warn + " warn · " + result.summary.pass + " pass";
      const findingsEl = document.getElementById("findings");
      findingsEl.innerHTML = "";
      const emptyEl = document.getElementById("empty");
      emptyEl.hidden = result.findings.length > 0;
      const rank = { fail: 0, warn: 1, pass: 2 };
      const ordered = [...result.findings].sort((a, b) => rank[a.severity] - rank[b.severity]);
      for (const finding of ordered) {
        const article = document.createElement("article");
        article.className = "finding " + finding.severity;
        const meta = [finding.viewport, finding.selector, finding.category].filter(Boolean).join(" · ");
        article.innerHTML = "<strong>" + finding.severity.toUpperCase() + "</strong> " +
          finding.title.en + " / " + finding.title.zh +
          "<br><small>" + meta + "</small>" +
          "<p>" + finding.detail.en + "</p>" +
          "<p><small>" + finding.detail.zh + "</small></p>";
        findingsEl.appendChild(article);
      }
      const shots = document.getElementById("shots");
      shots.innerHTML = "";
      for (const shot of result.screenshots) {
        const img = document.createElement("img");
        img.src = "/api/jobs/" + job.id + "/screenshots/" + shot.filename;
        img.alt = shot.viewport;
        shots.appendChild(img);
      }
      const base = "/api/jobs/" + job.id;
      document.getElementById("open-cert").href = base + "/certificate.html";
      document.getElementById("download-html").href = base + "/certificate.html?download=1";
      document.getElementById("download-json").href = base + "/report.json?download=1";
      document.getElementById("download-md").href = base + "/report.md?download=1";
      document.getElementById("download-zip").href = base + "/evidence-bundle.zip";
      document.getElementById("print-cert").onclick = () => {
        const win = window.open(base + "/certificate.html", "_blank");
        if (win) win.addEventListener("load", () => win.print());
      };
    }

    async function poll(id) {
      for (;;) {
        const response = await fetch("/api/jobs/" + id);
        const job = await response.json();
        if (job.status === "running") {
          await new Promise((resolve) => setTimeout(resolve, 700));
          continue;
        }
        if (job.status === "failure") {
          document.getElementById("error-text").textContent = job.error || "Audit failed";
          setState("failure", "Failure — audit did not complete");
          return;
        }
        renderResult(job);
        setState("success", "Success — certificate ready");
        return;
      }
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      runBtn.disabled = true;
      setState("running", "Running — Playwright audit in progress");
      try {
        const payload = {
          target: document.getElementById("target").value,
          brand: document.getElementById("brand").value,
          client: document.getElementById("client").value,
          project: document.getElementById("project").value,
          lang: document.getElementById("lang").value,
          viewports: document.getElementById("viewports").value,
          forbid: document.getElementById("forbid").value,
          reducedMotion: document.getElementById("reducedMotion").checked
        };
        const response = await fetch("/api/audit", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload)
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to start audit");
        await poll(body.id);
      } catch (error) {
        document.getElementById("error-text").textContent = error.message || String(error);
        setState("failure", "Failure — audit did not complete");
      } finally {
        runBtn.disabled = false;
      }
    });
  </script>
</body>
</html>`;
