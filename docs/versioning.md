# Prototype versions

Every intentionally shared prototype has one permanent URL and one combined ID:

```text
/latest/                              current app, always the newest version
/v/2026.11.17-patient-sparrow/        an older version, pinned to its source commit
/versions/                            gallery of all public versions
/versions.json                        machine-readable registry
```

A version ID combines its publish date and codename: `2026.11.17-patient-sparrow`. There is no separate date URL or codename URL. The source commit hash is shown in the gallery, not added to the URL.

Keep the `/latest/`, `/v/`, `/versions/`, and `/versions.json` routes in every future version. They are the stable front door; the screens behind them may change.

## Current versus older versions

- `/latest/` redirects to the current app at `/`, preserving the rest of the path and query string.
- `/v/<id>/` redirects to the version's saved Vercel deployment, preserving the path and query string.
- The static hackathon version is served directly from `public/versions/paper-heron/`; do not edit that snapshot.
- The latest version is always deployed from `main`. Older versions are separate Vercel deployments, so later changes cannot alter them.

## Registry

`versions/registry.json` is the source of truth. Entries are append-only once published: the combined ID, codename, source commit and source date do not change.

```json
{
  "id": "2026.11.17-patient-sparrow",
  "date": "2026-11-17",
  "codename": "patient-sparrow",
  "status": "published",
  "sourceCommit": "99bb6a0b097093a1d073783053736673896632a5",
  "sourceTag": "version/2026.11.17-patient-sparrow",
  "summary": "Step-by-step Log data wizard.",
  "delivery": "deployment",
  "deployment": { "project": "tpw-dashboard-omega", "alias": "...", "url": null }
}
```

`delivery` is one of:

- `current` — the version at `/latest/`.
- `deployment` — a pinned Vercel deployment reached through `/v/<id>/`.
- `archive` — an immutable static snapshot under `public/versions/`.

All entries in this registry are public, synthetic demo versions.

## Commands

```bash
npm run version:list
npm run version:check          # validates IDs, commits, deliveries and archive files
npm run version:check -- --tags # also verifies every source tag
npm run test:versions
```

### Add a version

```bash
npm run version:new -- --codename quiet-otter --summary "What changed."
```

This records the current commit as the version's source. Use `--date YYYY-MM-DD` to date a recovered prototype, `--commit <sha>` to point at an older commit, and `--tag` to create the annotated source tag.

### Deploy an older version

Vercel already auto-deploys every branch push. Each historical version has a frozen branch:

```bash
git push origin version/2026.11.17-patient-sparrow version/2026.11.18-brisk-otter
```

Vercel builds those branches as previews. Open the branch's preview URL from the Vercel dashboard, then save it:

```bash
npm run version:link -- --id 2026.11.17-patient-sparrow --url https://<preview-url>.vercel.app
```

If branch previews are not suitable, the CLI fallback is:

```bash
vercel login
npm run version:deploy -- --id 2026.11.17-patient-sparrow --dry-run
npm run version:deploy -- --id 2026.11.17-patient-sparrow
```

The script extracts the source commit into a temporary directory, deploys it with `vercel --prod --skip-domain`, attempts to assign the version alias, and writes the resulting URL into `versions/registry.json`. Commit that change. Set `VERCEL_TOKEN` and optionally `VERCEL_SCOPE` for non-interactive use.

## Recovering an older prototype

1. Find the commit in Git history.
2. Run `npm run version:new -- --commit <sha> --date <source-date> --codename <name> --summary "..." --tag`.
3. Push the generated `version/<combined-id>` branch and let Vercel auto-build it, or run `npm run version:deploy -- --id <combined-id>`.
4. Save the preview URL with `npm run version:link -- --id <combined-id> --url <url>`.
5. Confirm `npm run version:check -- --tags`.
6. Commit the registry change.

The `2026.10.26-paper-heron` version is already preserved as a static snapshot. Its source is `054cb84` (`v0.1.0-hackathon`). Remote writes and the private Sheet embed are disabled in the snapshot; the form and dashboards use demo data only. Its mirrored-site links redirect to the live `thetpw.org` pages. The snapshot intentionally leaves out the organization-level CSV/XLSX files and the collective impact report; it keeps only the demo assets needed by the form and dashboards.

## Data and authentication

All current entries are synthetic. Recovered Next.js versions run with the project's demo environment; they are not production-data deployments.

If a future version needs an incompatible schema or backend:

- deploy it with its own Vercel project and environment,
- point `deployment.project` and `deployment.url` at that project, and
- use a separate Neon branch/database for its data.

A version deployed on a different hostname has a different auth origin. Versions that depend on Better Auth should derive their base URL from their deployment origin or use an isolated project with its own `BETTER_AUTH_URL`.

## Retention

The `/v/<id>/` URL is the stable share link. Vercel may eventually remove an old deployment according to its retention policy; re-run `version:deploy -- --id <id>` from the tagged commit to restore it. The share URL does not change.
