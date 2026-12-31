# Prototype versions

The [prototype gallery](https://tpw-dashboard-omega.vercel.app/versions/) opens from the homepage. Each shared mockup has one permanent URL:

```text
/versions/                            prototype gallery
/versions/2026.12.30-clear-kestrel/   one specific mockup
/latest/                              current reporting app
/versions.json                        machine-readable registry
```

A version ID combines its publish date and codename: `2026.11.17-patient-sparrow`. There is no separate date URL or codename URL. The source commit hash is shown in the gallery, not added to the URL.

Old `/v/<id>/` links redirect to `/versions/<id>/`. Keep these redirects, including nested paths, for links already shared with TPW.

## Publish a gallery mockup

Follow [AGENTS.md](../AGENTS.md) to draft and test before publishing. A mockup is a static archive. It needs no separate Vercel project, routing edits or database.

1. Check `git status` and `git fetch origin main`. Work from up-to-date `main` with full Git history. Check `npm run version:list` for name collisions. Make sure this push will contain only the intended changes.
2. Use the same `YYYY.MM.DD-codename` in the page and in `SOURCE.txt`. Include the starting version, how demo data works and the `/versions/<id>/` link in `SOURCE.txt`.
3. Commit the files **first**. The registration command records that commit and tags it. Example for Bash or Zsh, replacing the name, date if needed, and summary:

```bash
name=gentle-finch
day=$(date +%F)
id="${day//-/.}-$name"
git add -- "public/versions/$name/index.html" "public/versions/$name/SOURCE.txt"
git commit -m "Try reporting one program across two yards in $name"
npm run version:new -- --delivery archive --codename "$name" --date "$day" --tag \
  --summary "Enter a program once and check the totals for each yard."
npm run version:check
npm run test:versions
npm run build
```

4. Review the registry diff. It should add just the new archive, preserving `latest` and all previous entries. Next.js reads the registry at startup, so restart any running server. With `npm start`, open `http://localhost:3000/versions/` and try the new entry. Check its back link and the requested interaction.
5. Commit the registry and push the two commits and this tag together. If the branch has moved or access is missing, resolve that with the contributor; never force-push.

```bash
git add -- versions/registry.json
git commit -m "List $name in the prototype gallery"
git push --atomic origin HEAD:main "refs/tags/version/$id"
```

6. Vercel deploys `main`. Confirm the new entry on the public gallery and open `https://tpw-dashboard-omega.vercel.app/versions/<id>/` signed out. Check the actual mockup appears. Return that direct link first, followed by one short task to try. If deployment is pending, say so. Further changes to a published design get a new codename.

## Current versus older versions

- `/latest/` opens `/sign-in/`; `/latest/log-data/` opens `/log-data/`. Query strings are preserved.
- `/versions/<id>/` serves an archive directly from `public/versions/<codename>/` or redirects to the saved deployment, preserving subpaths and queries.
- The current app and static archives deploy from `main`. Treat published archive files as immutable. Only historical full-app builds require separate deployments.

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
  "deployment": { "project": "tpw-dashboard", "alias": "...", "url": null }
}
```

`delivery` is one of:

- `current` — the version at `/latest/`.
- `deployment` — a pinned Vercel deployment reached through `/versions/<id>/`.
- `archive` — an immutable static snapshot under `public/versions/`.

All entries in this registry are public, synthetic demo versions.

## Commands

```bash
npm run version:list
npm run version:check          # validates IDs, commits, deliveries and archive files
npm run version:check -- --tags # also verifies every source tag
npm run test:versions
```

### Register a historical full-app build

```bash
npm run version:new -- --codename bright-owl --summary "What changed."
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

The `/versions/<id>/` URL is the stable share link. Vercel may eventually remove an old deployment according to its retention policy; re-run `version:deploy -- --id <id>` from the tagged commit to restore it. The share URL does not change.
