# C006.5 — Release engineering review

## Candidate

Proposed version **0.1.0-rc.1** follows the existing 0.1.0 package version and Developer Preview history. No version tag exists in the local repository. Package metadata remains at 0.1.0 and private. No publication has been performed.

The candidate is ready for owner review subject to the limitations below. Owner acceptance and publication approval remain separate.

## Installation and first run

An anonymous HTTPS clone of the public repository succeeded at `5ffde0b`. Its Node 24 installation, production build and loopback health check passed. The local development base was `8fbefd4`, so the public branch does not yet contain the C006.1–4 work. The public clone still contains 189 historical screenshot files under docs/images. The candidate excludes those captures from its current tree. Earlier public history remains accessible. The release checks cover both a clean candidate copy and the local working snapshot with parallel node-property changes.

The production smoke `node scripts/verify-release-first-run.mjs` creates a private temporary data directory and a loopback model fixture. It opens Models, discovers and saves the fixture model, sets the default, creates Basic Inference from Templates, edits the question, runs once and restarts the server. It reopens the saved project and checks that no additional inference occurred.

Real LM Studio startup, model loading, provider compatibility, remote HTTPS trust and response quality require manual owner-authorized verification. No live model or external inference was used. Follow [manual acceptance](C006_5_ACCEPTANCE.md).

## Repository and data audit

- Node 24.24.0 and npm 11.21.3 were used. The engine constraint is Node >=24 <25, with lockfile version 3 and exact direct dependency versions. The public clone and local candidate have identical lockfile hashes.
- The public clone's `npm ci` reported zero vulnerabilities. npm warned that esbuild and fsevents install scripts lack allowScripts approval. The clean candidate install also succeeded offline with the same warnings. The build succeeded with the platform esbuild binary available.
- SQLite startup applies versioned migrations through version 13. Deterministic integration coverage includes legacy graph and history identity, provider migration, encrypted key reuse, settings and durable human-interlock restart. Back up the entire stopped data directory and vault key before upgrading. A real user's upgrade has not been tested.
- The local publication audit scanned history, index and working files. Recognized credential matches in the current index were in synthetic test cases. Loopback URLs are documented local endpoints. No tracked runtime database, log, vault key or private environment file was found. JSON evidence in docs/images contains fictional fixture requests. Pattern scanning cannot rule out unmarked secrets.
- The MIT license, SECURITY.md, .env.example and .gitignore are present. The application does not automatically load .env. Local profiles and execution evidence remain potentially sensitive plaintext. Historical Git identities and source artwork metadata require owner privacy and rights review.
- README files now describe Models, Templates and the Operator Dock. Current gallery and editor captures were inspected locally. Repository instructions exclude local visual evidence from commits, so the public README links to a reproducible local walkthrough. Historical review links may reference missing local captures.

## Verification

| Check | Result |
| --- | --- |
| Anonymous public clone, npm ci, build, health | PASS at `5ffde0b` |
| Clean candidate `npm ci --offline --no-audit --no-fund` | PASS, 327 packages |
| `npm run check` | PASS, lint, typecheck and 144 deterministic tests on clean candidate, 146 on working snapshot |
| `npm run build` | PASS, Vite main chunk 1,248 kB on clean candidate and 1,253 kB on working snapshot |
| `node scripts/verify-release-first-run.mjs` | PASS, production UI, one fixture inference and restart |
| `npm run test:e2e -- --workers=1 --max-failures=8` | PASS on clean candidate, 129 passed and 1 skipped |

The skipped test is the opt-in recording capture. It produces local visual evidence when enabled. The ordinary regression suite does not require it.

The clean candidate also passed the production first-run smoke. The working snapshot passed the same smoke.

The full production browser run on the working snapshot reported 131 passed, one skipped and one failed. The failure in `right-panel.spec.ts` expects a Text disclosure that the parallel node-property changes replace with a direct field. Those changes remain for their author's review. The clean candidate browser run is recorded below.

The first restricted test run could not bind loopback ports (EPERM). The same checks passed with local listener permission. Initial smoke attempts exposed test selector and capture timing issues. The corrected smoke passed.

## Release blockers and open review

- Owner acceptance of the candidate and a real-model walkthrough remain open.
- Verify GitHub Secret Scanning, Push Protection, dependency alerts and private vulnerability reporting with an authorized account. Confirm artwork rights before distribution.
- Git generated the local commit identity from the machine hostname. Review the commit author and committer metadata and set an approved identity before publishing. Historical identities remain in Git history.
- Public screenshots of the current UI are unavailable under the local-evidence rule. Decide separately whether to authorize a public visual asset policy.
- Parallel node-property changes remain in the working tree and are excluded from the release commits. The candidate must be reviewed with the owner before choosing whether to include them.

See [limitations](C006_5_LIMITATIONS.md), [release notes](C006_5_RELEASE_NOTES.md) and [publication security](PUBLICATION_SECURITY.md). No push, tag, release or C007 work is authorized.
