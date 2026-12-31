# TPW data collection tool

Member organizations use this app to report quarterly program activity by facility and yard. TPW staff can review submissions and see collective totals.

## Try a form idea

Open the [prototype gallery](https://tpw-dashboard-omega.vercel.app/versions/), choose a starting point and tell your coding assistant what a program manager finds difficult. You can open the HTML drafts directly in a browser. They let you try the form without submitting a report.

> Read AGENTS.md and help me make quarterly reporting easier for TPW program managers by turning this idea into a clickable HTML mockup: [describe the problem or paste a gallery link and say what to change]. Let me try it first, then when I say “publish,” add it to the gallery and give me the working link.

For example: “Start with Steady Quail. I run the same program in two yards. Can I enter the program once and still see separate totals?” Then: “Keep the totals, but let me correct one yard without reopening the other.” When ready: “Publish this version.”

## Run locally

Install dependencies with `npm ci`, configure the environment variables documented in [.env.example](.env.example), and run `npm run dev`. Open the [public blank form](http://localhost:3000/log-data/) without login, or [sign in](http://localhost:3000/sign-in/) for dashboards and previous-entry prefill.

## Application

- `docs/html site archive/legacy/` retains retired static application code and tools for reference.
- `lib/` contains shared reporting logic, number animations, backend code, and scripts.
- `lib/report-generation/` holds source datasets and manual generators for static reports and CSV files.
- `app/` contains the Next.js workspace and API routes.
- `lib/server/` contains reporting access, validation, and database queries.
- `versions/registry.json` lists the permanently shared prototype versions.
- `public/` holds the directly served stylesheets, fonts, images, report PDFs, and the archived static hackathon version.
- The app runs on Vercel and uses Postgres for reporting data and Better Auth for sign-in.

Run `npm run build` to check the production build. Run `npm run test:neon`, `npm run test:versions`, and `npm run test:browser` for validation. The browser smoke test runs against a running app and uses mocked reporting requests.

## Prototype versions

- Current app: `/latest/`
- All public versions: `/versions/`
- Individual prototypes: `/versions/<date-codename>/`, for example [Clear Kestrel](https://tpw-dashboard-omega.vercel.app/versions/2026.12.30-clear-kestrel/)
- Registry feed: `/versions.json`

Each version has one combined date-codename ID and one permanent URL. See [Prototype versions](docs/versioning.md) for publishing, deployment, and historical recovery.

## Squarespace embeds

Independent forms and dashboards are available at `/embed/log-data/`, `/embed/overview/`, `/embed/programs/`, `/embed/submissions/`, `/embed/submission-data/`, and `/embed/organizations/` (staff only). These reuse the standalone workflows and APIs, without the website header or member navigation. Blank forms require no login; unsigned reports wait for TPW staff approval under Submissions. Dashboards and previous-entry prefill require login. Apply reporting migrations `004_public_submission_review.sql` and `005_public_submission_privacy.sql` before deploying the updated form.

See [Squarespace embedding](docs/squarespace-embedding.md) for the architecture review, TPW subdomain setup, iframe snippets, authentication/browser limits, and isolated integration tests (`npm run test:embed`). The existing member portal does not need to be replaced.

The existing reporting API is still a synthetic-data pilot (`DEMO_MODE=true`), not a production-data rollout. See the [go-live checklist](docs/go-live-checklist.md), noting that its static-site/Apps Script descriptions are historical; the embedding guide documents the current Next.js architecture.
