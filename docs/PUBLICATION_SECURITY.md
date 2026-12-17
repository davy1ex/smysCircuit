# Publication security review

## Published repository

The repository is public on GitHub. The public API confirmed the default branch `main` at `ee234e74e95d98138c46803ad577030b4ae7bc50` during the P001.1 review. The published branch matched the local base before the licensing cleanup. The GitHub public API did not expose security settings, so Secret Scanning and Push Protection remain unverified. Authenticated repository administration access is needed to verify them.

## Review scope

The earlier local review scanned the history reachable from the publication branch and other local refs, the index and the working tree. It checked credential formats, private-key markers, assignments, bearer strings, environment assignments, personal paths, local addresses and email patterns. It also examined configuration, fixture requests, workflow examples, dependency metadata and PNG chunk types. No repository contents were uploaded to a scanning service.

Run local triage with

```sh
python3 scripts/publication-audit.py --ref main --index --worktree
```

The scanner reports locations and categories without matched values. It cannot establish the absence of arbitrary secrets, decode archives or review image pixels. A dedicated local secret scanner and complete visual review of historical screenshots remain recommended. Ignored runtime contents are excluded from content scanning.

## Findings and limits

- Historical Git author and committer fields contain local machine identifiers. These can disclose a local account or device name and allow correlation with other activity. They are privacy-sensitive metadata, not evidence of an API credential. No history was rewritten. Avoid publishing machine-derived identities in future commits by configuring an appropriate Git author identity.
- Local pattern matches for credential-like values were synthetic test assertions and validation cases. No recognized live token format or private-key marker was found in the reviewed history. This does not rule out unmarked secrets.
- No tracked runtime database, WAL, SHM, vault key, environment file or log was found. Runtime data defaults to a separate local directory.
- Two source artwork PNGs contain provenance metadata. Rights to the supplied artwork and derived icons require independent confirmation. Review historical screenshots and third-party content before further redistribution.
- Dependency license metadata was inventoried. Original code is now MIT licensed. See [Third-party notices](../THIRD_PARTY_NOTICES.md) for separate terms and build notices.

## Runtime boundaries

The server binds to loopback by default and checks Host and Origin. It has no multi-user authentication. Local processes can access the API. Do not expose it on a public interface.

Provider credentials use AES-256-GCM with a separate key stored alongside the database. Profiles, workflow text, prompts, responses and execution evidence can remain plaintext in SQLite. A process with access to both files can recover credentials.

Remote provider endpoints require explicit trust. Private inputs to remote inference require separate plan-bound approval. The adapter limits requests and responses, checks remote IPv4 destinations and does not follow redirects. Local providers can make their own network requests. There is no built-in telemetry sender in the reviewed application code. Installation can contact npm registries.

An instrumented production smoke test blocked and counted Node outbound socket connects. Startup and read-only routes made zero attempts. This check does not cover every network API or every interaction. No live inference was performed.

Markdown skips HTML and renders links and images inert. Workflow JSON is validated as data and cannot install source code. Registered source runs with OS permissions. Prompt injection and unmarked sensitive text remain risks.

## Outstanding review

- Verify Secret Scanning, Push Protection, dependency alerts and private vulnerability reporting in GitHub settings using an authorized account.
- Run a dedicated local scanner with redaction on the published branch. Rotate any genuine credential discovered through its issuer.
- Review historical screenshots, artwork provenance and third-party notices before additional distribution.
- Configure a suitable Git identity for future commits. Historical metadata remains public and cannot be recalled by editing the current tree.

## Verification

An isolated macOS checkout with Node 24.24.0 passed `npm ci --offline --no-audit --no-fund`, `npm run check` (125 tests) and `npm run build` for the earlier publication base. The build reported a Vite chunk-size warning. The production browser suite passed 93 tests with one optional capture skipped after changing the isolated test port from occupied 4399 to 14399. Startup, empty providers, example import/readback and local provider configuration passed without inference. Other platforms and live provider compatibility remain unverified.

The P001.1 licensing changes passed an isolated offline install, `npm run check` (126 tests) and `npm run build` on Node 24.24.0. The build produced the project license, KaTeX notices and the installed production dependency notice inventory. No live inference was performed.
