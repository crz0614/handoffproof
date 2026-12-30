# HandoffProof

Local-first white-label pre-launch QA and client handoff proof generator for web agencies, studios, and freelancers.

Run `handoffproof` against localhost, staging, an authenticated local site, a static directory, or a live URL. It executes deterministic multi-viewport checks in Playwright, captures timestamped screenshots, and exports an executive-ready **White-Label Bilingual (EN/ZH) Pre-Launch Handoff Sign-Off Certificate**.

## Quickstart

```bash
npm install
npx playwright install chromium
npm run build
npx handoffproof audit https://staging.example \
  --brand "Northstar Studio" \
  --client "Acme" \
  --project "Marketing Site" \
  --lang bilingual \
  --out ./handoffproof-report
```

Audit a local static build:

```bash
npx handoffproof audit ./dist --brand "Northstar Studio" --client "Acme" --strict
```

Open the local Web UI:

```bash
npx handoffproof serve --port 8788
```

Then visit [http://127.0.0.1:8788](http://127.0.0.1:8788).

## CLI

```text
handoffproof audit <url|local-dir>
  --brand <agency-name>
  --client <client-name>
  --project <project-name>
  --lang en|zh|bilingual
  --viewports 390x844,768x1024,1440x900
  --reduced-motion
  --forbid "Author Name,Template Co"
  --format html|json|md
  --out <path>
  --strict

handoffproof serve --port 8788
```

`--strict` exits with code `2` when any finding fails.

Each audit writes:

- `certificate.html` — print-to-PDF white-label sign-off certificate
- `report.json` — machine-readable findings
- `report.md` — Markdown summary
- `screenshots/` — timestamped viewport PNGs
- `evidence-bundle.zip` — self-contained evidence bundle

## What it checks

- Horizontal overflow (`scrollWidth > clientWidth`), clipped headings/controls, overlapping interactive elements
- Sticky/fixed headers covering links, buttons, or primary content via `elementFromPoint`
- Placeholder leftovers: `lorem ipsum`, `example.com`, `your@email`, `TODO`/`TBD`, localhost links on non-local targets, plus `--forbid` strings
- Broken images, failing same-origin links, missing title/description/Open Graph/favicon, remote Google Fonts, mixed HTTP content
- Keyboard tab order landing on `opacity: 0`, `aria-hidden`, `inert`, or zero-size controls
- Optional `prefers-reduced-motion: reduce` layout pass

## Sample output

```text
FAIL  8 fail  1 warn  24 pass
Certificate: handoffproof-report/certificate.html
JSON: handoffproof-report/report.json
Markdown: handoffproof-report/report.md
Evidence bundle: handoffproof-report/evidence-bundle.zip
```

The HTML certificate includes agency branding, client and project metadata, UTC and local timestamps, a PASS / WARN / FAIL verdict, a scorecard, categorized findings with selectors and EN/ZH remediation notes, a viewport screenshot gallery, and a client sign-off block.

## Web UI

`handoffproof serve` starts a local app with real audit endpoints. You can:

- Audit a live URL or local static directory
- Customize brand, client, project, and language
- Watch idle, running, success, failure, and empty states
- Preview pass/warn/fail findings and captured screenshots
- Open, print, or download the white-label certificate and evidence bundle

## Development

```bash
npm ci
npx playwright install --with-deps chromium
npm run build
npm test
```

## License

MIT
