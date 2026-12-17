# Publication security review

## Decision

**BLOCKED — REMEDIATION REQUIRED**

The reviewed base is `main` at `1b4b7522f8d0950f2cb79f2353a0557db12aaadd`. The review branch `codex/p001-publication` adds one publication documentation and hygiene commit to that base, separately from concurrent conversation work. Its commit metadata must be included in the final scan. No remote publication was performed.

The history contains local machine identities in commit author and committer metadata. The owner must decide whether to disclose those identities or authorize a separate remediation. The project license is also unapproved. No history was rewritten and no credentials were rotated.

## Scope and method

- Inspected the tracked tree, index, staged diff, untracked names and ignored runtime paths. The working tree changed concurrently during review, so it is not the publication candidate.
- Scanned all 1,693 unique historical blobs reachable from the reviewed main commit and 1,733 blobs across all refs, including 25 internal Codex refs. Both scopes contain 89 commits. The internal refs must never be included in a public push.
- Used the local standard-library scanner in [publication-audit.py](../scripts/publication-audit.py), supplemented by targeted searches and source review. It reports categories and locations without printing matched values. Gitleaks and TruffleHog were unavailable locally. No repository contents were uploaded.
- Checked token formats, private-key markers, credential assignments, bearer strings, environment assignments, personal paths, local addresses and email patterns. Pattern matching cannot establish that arbitrary text is free of secrets.
- Reviewed JSON examples, fixture request evidence, source configuration, storage paths, dependency license metadata, PNG chunk types and five selected application screenshots. The remaining historical screenshots have not received complete visual review.
- Inspected the remote configuration and refs. No remote, tags or Git LFS pointers are configured or present in the reviewed history. No GitHub settings or owner approval could be verified.

Run the local triage from the repository root

```sh
python3 scripts/publication-audit.py --ref main --index --worktree
python3 scripts/publication-audit.py --all-refs
```

The scanner prints paths and line numbers, or PNG chunk names. Treat its output as local review material. It scans each unique historical blob once, so a blob may appear under only one of its historical paths. It does not decode arbitrary archives, inspect image pixels, analyze JPEG metadata or replace a dedicated secret scanner. Ignored runtime contents are deliberately excluded from content scanning. Review them locally before any distribution.

## Findings

- All 89 commits use local machine or localhost email identities. No personal filesystem paths matched the text scan. Commit messages were separately checked for personal paths.
- The bearer matches occur in integration test assertions for synthetic credentials. The credential assignment is a negative validation test. The email in the graph test is a fictional test value. Loopback addresses are used for local fixtures and documentation. No recognized live token format or private-key marker matched. This is limited evidence, not proof that no secrets exist.
- No tracked SQLite, WAL, SHM, vault key, environment file or log was found. The application stores data in `~/.thinking-circuits` by default, outside the checkout. Local ignored directories include build output, dependencies and browser test results. Their contents are not public assets.
- Two historical brand source PNGs contain C2PA provenance chunks. Review their provenance and redistribution rights before publication. Selected screenshots are linked in [Application screenshots](PUBLIC_SCREENSHOTS.md). They use fixture or idle states. Historical captures still need visual review if retained in the public history.
- The lockfile declares licenses for all 375 registry packages. The recorded license identifiers are MIT, ISC, Apache-2.0, MPL-2.0, BSD-2-Clause, BSD-3-Clause and BlueOak-1.0.0. The remaining three entries are workspace links. This inventory does not establish compliance with every redistribution obligation. Review package notices and the supplied logo artwork before distributing bundles.
- `LICENSE.template` is an unapproved proposal. The owner must approve a license and copyright holder before a root `LICENSE` is adopted.

## Publication checklist

| Gate | State |
|---|---|
| Git history, branches and tags | Reviewed locally; identity decision blocks publication |
| Keys, tokens, passwords and environment files | Local pattern triage complete; dedicated scanner review still needed |
| Databases, profiles and request history | Excluded from tracked tree; ignore rules expanded |
| Screenshots, fixtures, logs and metadata | Selected images reviewed; historical image review pending |
| Personal paths, URLs and real user data | Text triage complete; commit identities unresolved |
| Dependencies, licenses and assets | Inventory reviewed; project license and asset rights pending |
| Clean checkout | See verification below |
| Network and telemetry | Source reviewed; local fixture checks, no packet capture |
| GitHub scanning and push protection | Pending verified repository and owner configuration |
| Owner approval of exact version | Pending |

## Runtime boundaries

The default server binds `127.0.0.1`. Host and Origin checks protect browser requests, and mutations require an accepted Origin. There is no multi-user authentication. Local processes can access the API. Do not expose it on a public interface.

Provider credentials use AES-256-GCM with a separate local key. Profiles, workflow text, prompts, responses and execution evidence can remain plaintext in SQLite. The vault key lives alongside the database. A process with access to both can recover credentials.

Remote provider endpoints require explicit trust. Private inputs to remote inference require a separate plan-bound approval. The provider adapter limits requests and responses, checks remote IPv4 destinations and does not follow redirects. Local providers can make their own network requests. There is no built-in telemetry sender in the reviewed application code. Installation can contact npm registries. An instrumented production smoke test blocked and counted Node outbound socket connects. Startup and read-only routes made zero attempts. This check does not cover every network API or every interaction. No live inference or external security scan was performed.

Markdown skips HTML and renders links and images inert. Workflow JSON is validated as data and cannot install source code. Registered source runs with OS permissions. Prompt injection and unmarked sensitive text remain risks.

## Remediation and publication

1. Preserve the original repository and local data. Decide whether local author identities may be public. If not, authorize a separately reviewed history-sanitization plan in an isolated copy. Do not rewrite or force-push the original automatically.
2. Run a reputable local scanner with redaction on the exact candidate and review historical images and third-party notices. Revoke any genuine credential discovered through its issuer.
3. Approve the project license and artwork rights. Verify the clean-clone results for the final commit.
4. Confirm the GitHub destination and enable Secret Scanning, Push Protection, dependency alerts and private vulnerability reporting where available. Protect the default branch and review proposed visibility, topics and rulesets. Enable issues for contributions and decide whether discussions are useful.
5. Use the description “A local-first visual workspace for designing, inspecting and executing AI-powered intellectual circuits.” Suggested topics include `llm`, `visual-programming`, `node-editor`, `local-first`, `human-in-the-loop` and `openai-compatible`. Add a verified video or website URL when supplied.
6. Obtain explicit owner approval for the exact commit and destination. Push only the approved branch. Do not use `git push --all`, `--mirror` or publish internal refs.

## Verification

On macOS with Node 24.24.0, a local clean clone of the base plus the publication document changes passed `npm ci --offline --no-audit --no-fund`, `npm run check` (125 tests) and `npm run build`. The first test attempt was blocked by sandbox loopback permissions. The successful run used a temporary home and isolated data with local fixture listeners. The build reported a Vite chunk-size warning.

A separate production smoke test passed startup, empty providers, example import/readback and local provider configuration without inference. Other platforms and live provider compatibility remain unverified.

The default browser test port 4399 was already occupied. In the isolated clone only, the Playwright configuration, server and test origins were switched to port 14399. The production browser suite then passed 93 tests with one optional recording capture skipped in 5.5 minutes. The original checkout and its running listener were left untouched. This is a harness-only port adjustment.
