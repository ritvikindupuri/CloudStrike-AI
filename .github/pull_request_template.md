## What changed

## Security checklist

- [ ] No new secrets, keys, or tokens in code, config, or client bundles
- [ ] Authn/authz checked on every new route or query; tenant scoping enforced server-side
- [ ] All external input validated and parameterized (no string-built SQL/shell/HTML)
- [ ] Outbound fetches use an allowlist or SSRF guard, manual redirects, and no user-controlled hosts
- [ ] New dependencies reviewed: maintained, license OK, no known High/Critical
- [ ] Threat model updated if this touches auth, tenancy, payments, files, or new integrations
- [ ] Error responses and logs do not leak secrets, stack traces, or other users' data
- [ ] AppSec gates green, or the exception is linked with an expiry date
