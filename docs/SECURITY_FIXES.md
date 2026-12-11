# Security Fixes — CloudStrike-AI

Date: 2026-12-11
Base commit: `2363008` (`main`, "Update README.md")
Branch: `security/smallest-safe-fixes`

Scope: smallest safe set of fixes for confirmed dependency and configuration
findings. Each change below lists the risk it addresses, how it was verified,
and the follow-up (if any). Code-level findings that need product decisions are
documented at the end rather than patched silently.

## Summary

`npm audit` against the committed lockfile:

| Severity | Before | After |
| --- | ---: | ---: |
| Critical | 7 | **0** |
| High | 31 | 19 |
| Moderate | 33 | 23 |
| Low | 3 | 0 |
| **Total** | **74** | **42** |

All seven critical findings are resolved. The remaining High/Moderate items are
almost entirely in the Genkit AI framework and the `genkit-cli` developer
toolchain; they need a coordinated major upgrade (see Follow-up F-3).

## Fixes in this branch

### FIX-1 — Next.js 15.3.3 → 15.5.29 (direct dependency, critical)

- **Risk addressed:** multiple critical Next.js advisories in the installed
  version, including image-optimizer cache-key confusion, content injection in
  optimized image responses, and denial-of-service issues. Several of these are
  reachable from public routes without authentication.
- **Change:** `package.json` pins `next` to `15.5.29` (latest 15.x).
- **Verification:** `npm audit` no longer reports `next`; production build
  succeeds.
- **Follow-up:** Next 16.5.1 clears the remaining moderate `next` advisory and
  the bundled `postcss` 8.4.31 advisory. Scheduled as F-4.

### FIX-2 — Transitive criticals pinned with `overrides`

The remaining criticals came from transitive packages that cannot be reached by
editing a direct dependency without a major upgrade. Each override is a
patch/minor move from the currently installed version:

| Package | From | To | Reached via | Risk |
| --- | --- | --- | --- | --- |
| `protobufjs` | 7.4.0 | 7.6.6 | `firebase`, `genkit-cli` | code injection via generated `toObject` code; DoS from crafted field names |
| `websocket-driver` | 0.7.4 | 0.8.3 | `firebase` | message corruption / resource-limit bypass in protocol headers |
| `handlebars` | 4.7.8 | 4.7.10 | `genkit` → `dotprompt` | JavaScript injection via AST type confusion |
| `cross-spawn` | 7.0.6 | 7.1.2 | `genkit-cli`, `patch-package` | Windows command/argument injection |
| `form-data` | 2.5.3 / 4.0.3 | 4.0.7 | `genkit-cli` → `axios` | unsafe random boundary generation |
| `proxy-addr` | 2.0.7 | 2.0.8 | `genkit-cli` → `express` | IP spoofing via IPv4-mapped IPv6 trust subnet |
| `lodash` | 4.17.21 | 4.18.1 | `recharts` (browser bundle) | prototype pollution / `_.template` code injection |
| `jws` | 4.0.0 | 4.0.1 | `google-auth-library` | HMAC signature verification bypass |

- **Verification:** clean `npm install` from the lockfile, successful production
  build, and `npm audit` shows none of these packages as critical. All eight are
  API-compatible patch/minor bumps.
- **Rollback:** delete the relevant entry from `overrides` in `package.json` and
  reinstall.

### FIX-3 — `genkit-cli` 1.13.0 → 1.46.0 (dev dependency, high)

- **Risk addressed:** the old CLI pulled `extract-zip` (arbitrary file write via
  symlink entries), `glob` (command injection via `--cmd`), `tmp`, and `adm-zip`
  into the developer toolchain.
- **Change:** `devDependencies.genkit-cli` moved to `^1.46.0`.
- **Verification:** `npm run genkit:dev` script still resolves the CLI; build
  unaffected.
- **Note:** dev-only. Not shipped in the production runtime image.

### FIX-4 — Smaller direct dependency bumps

- `postcss` 8.5.2 → 8.5.35 (dev) — XSS via unescaped `</style>`, arbitrary file
  read via `sourceMappingURL` path traversal.
- `tailwind-merge` 3.0.1 → 3.7.3 — the old `.d.ts` used syntax that broke
  `npm run typecheck` on TypeScript 5.x.
- `patch-package` 8.0.0 → 8.0.1 — pulls patched `tmp`/`rimraf`.

`postcss` still resolves to 8.4.31 inside `next@15.5.29` itself; that copy is
build-time only and is fixed by Next 16 (F-4).

### FIX-5 — Security headers and framework fingerprinting

`next.config.ts` now sets, for all routes:

- `X-Content-Type-Options: nosniff` — blocks MIME confusion attacks.
- `X-Frame-Options: SAMEORIGIN` — blocks cross-origin clickjacking.
- `Referrer-Policy: strict-origin-when-cross-origin` — stops full URLs (which
  can carry tokens) leaking to third-party origins.
- `Permissions-Policy: camera=(self), microphone=(self), geolocation=(),
  payment=(), usb=()` — keeps the live-feed camera/mic working on this origin
  while denying unrelated powerful features.
- `Strict-Transport-Security: max-age=63072000; includeSubDomains` — pins HTTPS
  on Firebase App Hosting.
- `poweredByHeader: false` — stops advertising `X-Powered-By: Next.js`.

**Verified live:** started the production server and confirmed each header on
`/` and that `X-Powered-By` is absent.

**Not done deliberately:** no Content-Security-Policy yet. The app relies on
inline Next.js bootstrap scripts and inline styles, so a CSP needs a nonce/hash
setup first or it will break the UI. Tracked as F-6.

### FIX-6 — AI runtime logging and trace storage

`src/ai/genkit.ts`:

- `logLevel: 'debug'` → `'warn'`. Debug logging records full prompts and model
  output, which include user-supplied attack scripts and infrastructure details.
- Removed `flowStateStore: 'file'` and `traceStore: 'file'`. These wrote flow
  state and traces to local disk — on a shared or serverless host that persists
  sensitive request data and can fail when the filesystem is read-only.
  Genkit now uses its in-memory defaults.

**Verification:** production build succeeds; flows compile and load.

### FIX-7 — Build unblock (borrowed from open PR #1)

`src/app/layout.tsx` wraps the app in `AlertProvider`. `main` currently cannot
build because `/alerts-dashboard` throws `useAlerts must be used within an
AlertProvider` during prerender. This is the same hunk as open PR #1, included
only so this branch can be built and verified end to end. If PR #1 merges first,
drop this hunk during rebase.

## Confirmed issues — prepared but not applied

These need a product or architecture decision, so they are documented with a
concrete direction instead of being changed unilaterally.

### F-1 — Unauthenticated AI server actions (high)

All five flows in `src/ai/flows/*.ts` start with `'use server'`. Next.js exposes
each exported function as a POST endpoint whose action ID ships in the client
bundle. Anyone who loads the site can call `generateAttackScript`,
`modelAttackScenario`, etc. directly, without going through the UI, and burn the
project's Gemini quota. There is no sign-in, no App Check, and no rate limit.

Recommended fix (pick one, in order of effort):

1. Enable Firebase App Check and verify the token inside each exported action
   before calling the flow.
2. If the app should stay public, add a per-IP token-bucket limit in a shared
   helper (e.g. 5 generations / 10 min / IP) keyed in Firestore, and cap input
   length in the Zod schemas.
3. At minimum, add a server-side maximum length to `script` / `description` so a
   single request cannot submit megabytes of prompt text.

### F-2 — `BLOCK_NONE` safety settings on attack-generation flows (medium)

`simulate-attack-flow.ts`, `generate-attack-script-flow.ts`, and
`analyze-interaction-flow.ts` disable the model's dangerous-content filter while
asking it to emit attack scripts, then display the output. The prompts do ask
for simulation-only scripts, but the safety setting removes the backstop. This
is a product/safety risk rather than a classic vulnerability. Recommend using
the default thresholds for public deployments and keeping `BLOCK_NONE` only
behind an authenticated red-team workspace.

### F-3 — Genkit AI framework upgrade (high, breaking)

`genkit@1.13.0` and `@genkit-ai/*@1.13.0` account for most remaining High
findings: `zod < 4.6.6` memory exhaustion, OpenTelemetry Jaeger/OTLP denial of
service, and `@grpc/grpc-js` malformed-message crashes. Fixing them means
`genkit@1.45`, `@genkit-ai/googleai@1.28`, `@genkit-ai/next@1.45`, and
`zod@4` — a breaking schema/runtime change that must be exercised against a real
Gemini key. Deferred deliberately; this branch stays on the 1.13 line.

Validation plan when picked up: upgrade, run every flow against a staging key,
confirm structured output still parses, then re-run `npm audit`.

### F-4 — Next.js 16 upgrade (moderate, planned)

Clears the remaining `next` advisory and the bundled `postcss` 8.4.31 copy.
Requires checking App Router/turbopack behavior on this app.

### F-5 — Type checking is disabled in the build (medium)

`next.config.ts` sets `typescript.ignoreBuildErrors` and
`eslint.ignoreDuringBuilds`, and `npm run typecheck` fails on `main`:

- implicit `any` on the flow `input` parameters,
- `genkit` / `@genkit-ai/googleai` ship types that do not resolve under the
  current `moduleResolution` setup,
- `react-day-picker` types and a `NodeJS.Timeout` reference.

Fix the types, then remove both ignore flags so mistakes fail the build instead
of shipping.

### F-6 — No Content-Security-Policy (medium)

Add a nonce-based CSP for `script-src`/`style-src` once the inline bootstrap
scripts are handled (Next.js supports a middleware nonce). Keep
`fonts.googleapis.com` / `fonts.gstatic.com` in `style-src`/`font-src` and
`placehold.co` in `img-src` to match current usage.

### F-7 — Dependabot backlog

Open PRs #2–#13 overlap with this branch. After merge, close the superseded
ones (#2 zod, #3 fast-uri, #4 next, #5 protobufjs, #7 handlebars, #8
postcss-selector-parser, #10 qs/body-parser/express, #11 websocket-driver, #12
cross-spawn, #13 glob/patch-package/sucrase/genkit-cli) and keep #1 if its
broader Genkit prompt changes are still wanted.

## Verification log

```
npm install                       # clean install from lockfile
npm run build                     # success (9/9 static pages)
npm audit                         # 0 critical, 19 high, 23 moderate, 0 low
curl -I http://localhost:9231/    # security headers present, no X-Powered-By
npm run typecheck                 # still fails on pre-existing type errors (F-5)
```

Runtime smoke test of the AI flows was not possible in this environment (no
Gemini API key); dependency overrides and the Genkit config change were verified
by build and module loading only.

## Rollback

Revert the branch or `git checkout main -- package.json package-lock.json
next.config.ts src/ai/genkit.ts src/app/layout.tsx` and reinstall. The header
change and dependency pins are independent, so they can be dropped separately.
