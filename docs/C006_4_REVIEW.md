# C006.4 — Models & Providers Experience

**Implemented. Owner acceptance pending.**

## Audit

The existing SQLite provider profiles already stored endpoints, model IDs, generation defaults and runtime limits. The Chat Completions adapter supported explicit OpenAI, LM Studio, vLLM and generic dialect mappings. C003.9 resolves generation fields through application fallback, profile, node and connected values. The output ceiling remains enforced.

Keys were already encrypted with AES-256-GCM using an owner-only local vault key. External destinations required explicit trust, HTTPS and public IPv4 resolution. Loopback HTTP was supported. The adapter enforced request and inactivity deadlines, response limits and cancellation. The existing connection test required authorization for one inference.

The previous setup required typing an exact model ID, selecting a provider on each workflow, and finding compatibility and timeout controls in the profile form. HTTP errors gave little guidance. There was no model listing or installation-wide default.

## Changes and boundaries

Presets fill the endpoint and dialect for LM Studio, OpenAI and custom compatible servers. Discovery is an explicit bounded request to `/models`. A 404, 405 or 501 leaves manual entry available. No model-specific capabilities are assumed. The profile default is stored locally. Explicit workflow bindings and connected model references retain priority. An unbound local provider selection can use the default. An unknown connected model reference still fails.

Settings opens over the existing editor. Closing it returns to the same workflow and retains edits. The provider setup action is available from the workflow guide and from a provider-related Run failure. Settings registry extension points and existing component controls remain unchanged.

Discovery follows the existing endpoint policy and DNS checks, never follows redirects and limits responses to 1 MiB and 15 seconds. Draft credentials are used only for the explicit request. Stored keys are never returned by the API. Test connection remains a separate, explicitly authorized single inference. No automatic inference, retries, third-party installation or Extension Manager was added.

## Manual acceptance

1. Launch with Node 24 using `npm run build && npm start`. Use a new private `CIRCUITS_DATA_DIR` for an isolated review.
2. Open Hello Intelligence. Edit the task, then choose Configure providers. Choose LM Studio, enter the local server URL and discover models. Select a model, save and set it as default. An available compatible server is required for manual review.
3. Close Settings. Verify the task and workflow remain open. Run only with owner authorization for the configured model.
4. Add a Custom profile. If model listing is unavailable, enter the Model ID manually. Set this profile on one inference node and verify the other nodes retain their own selection or default.
5. Check an unavailable URL and an invalid key. Expand Technical diagnostics. Correct the settings and retry. Review Advanced for dialect and deadlines.
6. Restart with the same data directory. Verify profiles, default and node selection remain available. Inspect exported workflow JSON for absence of credentials and local provider bindings.

## Verification

Node 24.24.0 on macOS. The clean implementation checkout passed `npm ci --offline --no-audit --no-fund`, `npm run check` with 144 tests, and `npm run build`. npm reported install-script warnings for esbuild and fsevents. Vite reported its existing large-chunk warning.

The working tree passed `npm run check` with 146 tests, including parallel node-property work. The clean production build passed six focused Playwright tests covering local discovery, unavailable server and recovery, HTTP 401, manual entry after 404, default selection, node override, workflow return and browser reload. An integration test verifies persistence across server restart, encrypted key reuse, trust rejection and explicit binding priority. HTTP 400, 401 and 429 are covered by the local fixture. No external inference was performed.

The final clean production browser run passed 129 tests and skipped one opt-in recording capture. The temporary server used port 4499, with test origins adjusted to match. The initial working-tree run had 129 passes, two failures and one skip. One failure exposed a default left behind by the new test, which now clears it. The right-panel test passed on the clean checkout and failed against parallel node-property changes in the working tree.

Production captures were visually inspected at 1280 × 800 and 1920 × 1080. The optional capture command is `CAPTURE_C0064=1 npm run test:e2e -- tests/e2e/models-providers.spec.ts --workers=1`. Visual evidence stays in the ignored local data directory.

## Limits

Only Chat Completions-compatible inference is supported. Model listing expects OpenAI-style `data[].id`. Provider-specific model capabilities remain unverified until explicitly tested. External HTTPS and real local server compatibility require owner review. C006.5 remains outside this checkpoint.
