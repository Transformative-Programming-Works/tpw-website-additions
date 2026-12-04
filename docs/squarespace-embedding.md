# Embedding TPW reporting in Squarespace

## Architecture reviewed

The current application is **Next.js App Router on Vercel**, not the static/Apps
Script prototype described in much of `technical-guide.md` and
`go-live-checklist.md`. `app/(dashboard)/layout.jsx` supplies shared styles and
`team-dashboard/workspace.jsx` supplies the standalone website header, member
navigation and account drawer.

- `/log-data/` resolves membership on the server and renders the existing React
  intake workflow. It uses `/api/dashboard/` for previous entries and
  `/api/submissions/` for validation, transactional saving and duplicate protection.
- `/team-dashboard/[[...view]]/` selects the existing dashboard components.
  They read the reporting APIs; organization selectors in URLs are presentation
  state, not proof of membership.
- Better Auth uses database-backed sessions and a host-only HttpOnly cookie.
  `lib/server/reporting-access.js` verifies the session, TPW staff access,
  organization membership and submission permission. API handlers enforce scope
  again, including submitted organization IDs.
- Postgres reporting tables/read models remain unchanged. There is no new
  database, schema, auth provider, reporting API or submission implementation.
- Existing standalone demo behavior permits unauthenticated access when auth is
  unconfigured. **Embeds do not use that fallback.** They show an unavailable
  message if authentication cannot be configured/read.
- The reporting API still requires `DEMO_MODE=true` and marks documents synthetic.
  This work preserves that existing pilot restriction. Removing it and assessing
  production data readiness is separate work; do not insert real member data
  merely because the application can now be embedded.

## Additive changes and implications

1. **Dedicated `/embed/<view>/` routes.** These reuse the same form and dashboard
   components. The shared workspace bypasses its navigation and account drawer
   for these routes, with scoped CSS removing standalone width/min-height/margins.
   Existing standalone paths and the Squarespace member portal remain available.
2. **Server-verified embedded account context.** Shared dashboards receive the
   membership selected on the server, not a user-editable hash. An optional
   `?account=...` chooses among authorized organizations; it never grants access.
   Staff-only views and submission permission are checked before rendering, and
   the unchanged APIs remain the final access boundary.
3. **Framing policy.** All paths default to CSP `frame-ancestors 'self'`.
   Only `/embed/*` permits the configured exact parent origins. No permissive CORS,
   cross-domain cookie sharing, token-in-URL or relaxed Better Auth CSRF checks
   are introduced. Do not add a conflicting global `X-Frame-Options: SAMEORIGIN`
   header at a proxy/CDN: that would prevent the intended embeds.
4. **Shared login with a constrained return destination.** The existing login
   form works within a frame and from a new tab. Only recognized local embed
   paths are accepted as return destinations. Cookies persist seven days and
   refresh after a day of activity. Active authorized embeds call Better Auth's
   session endpoint on focus and every minute, so renewal can set a cookie
   (server-component reads cannot). Membership is rechecked as well.
5. **Optional geometry bridge.** `/embed.js` supports multiple independent frames.
   A non-sensitive ready message starts an origin/source-checked handshake;
   subsequent messages contain only content height. No user, organization,
   reporting data, cookies or auth tokens are sent to Squarespace. The child
   validates the approved parent; the helper validates the child origin/window
   and bounds the height. Without the helper, a fixed-height iframe still works
   with its normal scrolling.
6. **Shared links stay embedded.** Ordinary dashboard/form links are translated
   to the corresponding embed route, retaining filters and organization scope.
   Form restart/blank links remain relative to the current route. External links,
   downloads and deliberate new-tab navigation are left alone. Membership
   administration and invitation acceptance remain standalone, not embed routes.

## Available views

| URL | Access |
| --- | --- |
| `/embed/log-data/` | Organization member with submission permission |
| `/embed/overview/` | Organization member or TPW staff |
| `/embed/programs/` | Organization member or TPW staff |
| `/embed/submissions/` | Organization member or TPW staff |
| `/embed/submission-data/` | Organization member or TPW staff |
| `/embed/organizations/` | TPW staff only |

Omit `account` to use the signed-in user's default organization. For a user with
multiple memberships, `?account=org-id` selects an authorized organization. No
organization ID or staff hash is required in the Squarespace snippet.

These are private application views, **not anonymous public impact dashboards**.
A Squarespace page password/member restriction is not a substitute for app
authentication or organization permissions. Squarespace and Better Auth logins
remain separate; Squarespace SSO is not part of this change.

## Recommended deployment: TPW subdomain

Use `https://app.thetpw.org` for the existing application, with Squarespace
remaining at `https://www.thetpw.org` (and/or `https://thetpw.org`).

These are different **origins**, but the same HTTPS **site**. The app's host-only
cookie can remain HttpOnly, Secure and SameSite=Lax; it does not need to be
readable by Squarespace or have a broad `.thetpw.org` domain.

Deployment steps (not performed by this implementation):

1. Add `app.thetpw.org` to the existing Vercel project; have TPW's DNS administrator
   install the DNS records Vercel supplies. Confirm HTTPS before embedding.
2. Set `BETTER_AUTH_URL=https://app.thetpw.org`, preserve the existing auth secret
   and database, and verify organizations/memberships are configured.
3. Set `TPW_EMBED_PARENT_ORIGINS=https://www.thetpw.org,https://thetpw.org`.
   It is an exact, comma-separated origin list, not URL paths or wildcards.
   Omitted uses those two production origins; empty permits only same-origin.
   HTTP is allowed only for loopback testing. Invalid values fail the build.
   **Set the same value at build and runtime, and rebuild after changing it:**
   Next.js builds response headers while the embed page reads the runtime list.
4. Check Vercel deployment protection, CDN/proxy headers and Squarespace's own CSP
   do not block frames or the helper script. Do not disable auth to bypass a
   deployment-protection issue. Preview/staging should use separate approved
   origins and synthetic data, not a wildcard for all Squarespace sites.
5. Expect users to sign in again after moving from a Vercel hostname to the TPW
   subdomain: host-only cookies cannot migrate between unrelated hosts.
6. Keep existing member-portal links, or add new Squarespace pages/code blocks
   independently. No site replacement or portal removal is required.

A Vercel hostname embedded in the TPW domain, or the TPW app shown inside a
`squarespace.com` editor/preview, is **cross-site**. SameSite cookies and browser
third-party storage restrictions can prevent persistent embedded login.
Changing SameSite to None alone does not solve Safari/blocked third-party cookies.
The new-tab link lets members use the authenticated view directly; it cannot
magically make a blocked third-party session usable back inside the frame.
Use the published same-site TPW domain, or continue in the new tab. Do not claim
cross-site preview login as supported without additional architecture and testing.

## Squarespace snippets

In a Squarespace Code Block that permits HTML, use, for example:

```html
<iframe
  data-tpw-embed
  src="https://app.thetpw.org/embed/log-data/"
  title="TPW quarterly reporting form"
  style="display:block;width:100%;height:800px;border:0"
  loading="lazy"
  referrerpolicy="strict-origin-when-cross-origin"
></iframe>
```

Change only the URL and accessible title to embed a dashboard independently:

```html
<iframe
  data-tpw-embed
  src="https://app.thetpw.org/embed/overview/"
  title="TPW organization overview"
  style="display:block;width:100%;height:900px;border:0"
  loading="lazy"
  referrerpolicy="strict-origin-when-cross-origin"
></iframe>
```

Optional: add the helper **once per page**, through Code Injection or a supported
Code Block. Availability depends on the Squarespace plan and editor permissions.

```html
<script defer src="https://app.thetpw.org/embed.js"></script>
```

Without script support, retain a useful fixed height; iframe scrolling remains
available. Do not disable scrolling. Avoid a restrictive sandbox; if one is
required by website policy it needs at least `allow-scripts allow-same-origin
allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads` for
login, new-tab fallback and exports. Do not grant top-navigation permission.
Check browser/Squarespace-specific sandbox behavior in staging.

## Verification and remaining rollout checks

`npm run test:neon` includes route/redirect and approved-origin policy tests.
`npm run test:embed` builds the application, starts a temporary local Postgres
cluster and two app processes (configured and unconfigured), creates synthetic
users/organizations, and exercises real Better Auth using Playwright.
It never reads local .env files or connects to a deployed database. It requires
`initdb`, `pg_ctl` and Playwright Chromium (`npx playwright install chromium`);
on distributions with versioned Postgres binaries add `pg_config --bindir` to
PATH. Do not run builds concurrently in the same checkout.

The integration test covers independent frames, login persistence and renewal,
new-tab fallback, own/other organization reads and writes, multi-membership,
viewer/staff permissions, expired sessions, shared form submission/reload,
downloads without an account hash, mobile/container widths, autoheight after
login/navigation, a forged resize message, blocked unapproved ancestors,
fail-closed missing auth, and standalone navigation. The pre-existing standalone
smoke test is retained.

Before staff rollout, verify on the **published HTTPS Squarespace staging page**:

- Chromium, Firefox and Safari, including iPhone/iPad, refresh/reopen persistence,
  private browsing restrictions and sign-out across multiple frames/tabs.
- Actual TPW subdomain cookies, including Secure/HttpOnly/Lax and host-only scope;
  no third-party-cookie exemptions should be necessary on the same-site setup.
- Keyboard focus, chart/table overflow, long organization names, short containers,
  multiple forms/dashboards and Squarespace mobile block spacing.
- Export downloads, popups, resizing after form steps and a working full-app link.
- Direct unauthorized API access still fails, even if Squarespace page access
  and URL organization selectors are changed.

Local automated verification does not establish Safari/iOS compatibility or
production DNS/Squarespace configuration. No DNS, Vercel settings, production
database, real submissions or Squarespace content were changed.
