# C008.1 — SearXNG review

## Delivered

SearXNG and Brave share Web Search, Inspect Sources and Research Viewer. The application default and per-node or per-chat selection are explicit. The configured SearXNG endpoint is stored locally. Brave credentials remain in the existing vault. No container starts with SMYS.

The SearXNG readiness check requests JSON without a query before an authorized run. A failed check prevents the run from starting and preserves the chat draft. The explicit connection test sends a fixed query. Search results retain known dates, unknown-date warnings and partial engine failures. Page reads retain the public HTTPS policy.

## Verification

- Node 24.24.0 `npm run check` passed lint, typecheck and 179 tests in the working tree. An isolated staged snapshot passed 177 tests after `npm ci --offline --no-audit --no-fund`.
- `npm run build` passed with the existing Vite chunk-size warning.
- `npm run test:e2e -- tests/e2e/searxng.spec.ts tests/e2e/research.spec.ts tests/e2e/research-setup.spec.ts --workers=1` passed 3 production browser tests.
- The SearXNG integration and browser tests used a local HTTP fixture. They exercised disabled JSON, malformed responses, redirects, unavailable endpoints, cancellation, persisted settings, graph search and chat. The browser test checked draft preservation after a failed readiness check.
- Docker and Podman were unavailable in this environment. A real SearXNG container and live upstream search remain unverified. No external inference was performed.

## Owner review

Follow [SearXNG search](SEARXNG_SEARCH.md) for Compose setup, manual acceptance and limitations. The Compose image uses the official latest tag and should be pinned for repeatable deployment. The local service can contact upstream search engines when queried.
