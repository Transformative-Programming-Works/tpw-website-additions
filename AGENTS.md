# Working on TPW

Transformative Programming Works (TPW) wants program managers to spend less time reporting quarterly activity for programs in California prisons. They report enrollment, course hours and completions by program, facility and yard.

## Trying a form idea

For a mockup, gallery entry, design alternative or “try this” request, make a **clickable HTML draft** of what a manager sees and does. Start with the [prototype gallery](https://tpw-dashboard-omega.vercel.app/versions/). No app setup, credentials or database are needed to design the form.

1. **Understand the task.** If the idea is vague, ask one concrete question about what the manager is trying to do or where they get stuck. Take care of technical choices yourself.
2. **Pick a starting point.** Use the supplied gallery link or name. Look up the ID in `versions/registry.json` and copy its `public/versions/<codename>/index.html` into a **new** folder with an unused two-word codename. Try `steady-quail` for quarterly totals or `clear-kestrel` for scheduling. Published copies never change.
3. **Make one idea easy to try.** Keep HTML, CSS and JavaScript in one file. Use labeled controls, keyboard navigation and a phone-friendly layout. Show “Demo · Made-up data · Nothing is submitted.” Keep edits in page memory only: no network requests, storage, sign-in or real submissions. Include the new `YYYY.MM.DD-codename` and a link back to `/versions/`.
4. **Try it.** Open the HTML in a browser, exercise the requested task at desktop and phone widths, and reload to check that edits reset. Give the contributor a local preview and one specific thing to try. Keep refining the same unpublished draft until asked to publish.
5. **When asked to publish**, follow [Publish a gallery mockup](docs/versioning.md#publish-a-gallery-mockup). Return the verified public link to this exact version. If blocked, explain what is missing in plain language. A local preview is not a share link.

Gallery work normally changes only a new `public/versions/<codename>/` folder and `versions/registry.json`. Routes are automatic. Don't change the current app, `latest`, previous versions or hosting settings to publish a mockup.

## Shared rules

- Use made-up counts only, labeled on screen. Never include participant names, CDCR numbers, dates of birth, personal information or real organization-level results in examples, tests or commits. Public reports combine organizations.
- Say “participants,” “incarcerated people,” “formerly incarcerated people,” “member organizations,” “facilities” and “yards.” Use American spelling. Explain problems and next steps in plain language.
- Check `git status` before editing. Keep unrelated work out of commits. Never test against a live submission endpoint, including the legacy Apps Script.

## Working on the reporting app itself

For explicit app changes, see [README.md](README.md) and [docs/AGENTS.md](docs/AGENTS.md). The current app is Next.js on Vercel: `app/` contains screens and routes, `lib/server/` handles sign-in and reporting, `lib/tests/` contains tests. `/latest/` opens the app; `/log-data/` opens its form. The old static site and Apps Script instructions in `docs/html site archive/` are historical.

Use Node 22.16+ and `npm ci`. See `.github/workflows/tests.yml` for the checks. Use mocked browser requests and isolated test data.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
