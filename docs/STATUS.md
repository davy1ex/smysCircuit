# Status

## Standalone Researcher — 2026-12-23

**Implemented for owner review.** [Researcher](RESEARCHER.md) is a new portable canvas workflow using the existing registry and executor. The new Web Research default has an empty Domain. Existing saved graphs and examples 32–33 are unchanged. Baseline `198d820`.

- Automated tests on Node 24.24.0: `npm run check` passed lint, typecheck and 206 tests. The initial sandboxed loopback test hit EPERM; the successful runs used permission for local sockets.
- `npm run build` passed with the existing Vite chunk-size warning. An isolated `npm ci --offline --no-audit --no-fund` passed with 327 packages and install-script warnings for esbuild and fsevents.
- `npm run test:e2e -- --workers=1` passed 177, skipped 1 opt-in recording test, and exited successfully. An earlier browser run was interrupted before completion to rebuild after a UI help change. The final full run used the rebuilt interface.
- Fixture tests cover both model dialects, explicit consent, actual tool arguments, page selection, links, empty results, errors, budget limits, private search rejection and generic fallback. SearXNG tests cover empty and explicit site filters.
- No live inference, external searches or external provider probes were run. Model tool selection and source quality remain subject to owner acceptance. The graph permits one selected page and a second search can contribute snippets only.


## PF-008 final architecture review — 2026-12-22

**Review pending.** The [final review](PIPELINE_FIRST_FINAL_REVIEW.md) traces Pipeline, Run, Conversation and View to code and compatibility tests. The owner accepted PF-007 and approved stage 8. Application behavior, API, storage and permissions are unchanged.

- An independent verification of checkpoint `1a4b521` repeated `npm run check` (204 passed), `npm run build`, isolated `npm ci --offline --no-audit --no-fund` and the complete `npm run test:e2e -- --workers=1 --reporter=list,json`. The repeat passed 176, skipped 1 and reported 0 unexpected, flaky or global errors. The initial sandboxed check hit loopback `EPERM`; the successful repeat used permission for local test sockets.

- Node 24.24.0 `npm run check` passed lint, typecheck and 204 tests, including architecture and integration checks. `npm run build` passed with the existing Vite chunk-size warning.
- An isolated `npm ci --offline --no-audit --no-fund` passed with 327 packages and install-script warnings for esbuild and fsevents.
- `npm run test:e2e -- --workers=1 --reporter=list,json` completed without a failure limit. Final results were 176 passed, 0 failed, 1 skipped, 0 unrun, 0 flaky and 0 global errors out of 177. The skip is the opt-in recording capture.
- The first full run had 175 passed, 1 failed, 1 skipped, 0 unrun, 0 flaky and 0 global errors. The trust test assumed a new profile while editing an automatically selected one. A preselected trusted endpoint reproduced the enabled Save state in three isolated diagnostic runs. The test now explicitly opens New profile on an isolated server. Five focused repetitions passed.
- The earlier Genesis 40% visibility timeout did not recur in ten focused repetitions or either full review run. The original cause remains unconfirmed. See the [investigation](PIPELINE_FIRST_FINAL_REVIEW.md#regression-investigation) for the observation and follow-up if it recurs.
- Verification used local fixtures. No live inference, external search or provider probes were run. Manual owner acceptance and physical trackpad review remain open.

## PF-007 explicit source selection — 2026-12-22

**Implemented for owner review.** [Explicit source selection](SOURCE_SELECTION.md) documents the shared source mapping and snapshot-only research settings. Registered nodes and the existing executor retain resolution, authorization, call budgets and evidence. The owner accepted PF-006 and PF-006.2. Stage 8 remains unapproved.

- Node 24.24.0 `npm run check` passed lint, typecheck and 204 tests. `npm run build` passed with the existing Vite chunk-size warning.
- An isolated `npm ci --offline --no-audit --no-fund` passed with 327 packages. npm warned about unapproved install scripts for esbuild and fsevents.
- The first complete browser run had 175 passed, 1 failed, 1 skipped and 0 unrun. A late initial search settings response could overwrite user edits. The settings controls now wait for the local response and a delayed-response browser test covers the behavior. Three focused SearXNG runs passed.
- A subsequent complete browser run had 175 passed, 1 failed, 1 skipped and 0 unrun. The Genesis layout visibility assertion timed out at 40% zoom. Five focused repetitions passed without changes to the layout or assertion. Both full reports had 0 global errors. The final complete repeat passed 176, failed 0, skipped 1 and left 0 unrun out of 177, with 0 global errors and 0 flaky tests. It covered Knowledge, document attachment, graph sources, chat research, SearXNG and model research in the production browser.
- Local deterministic fixtures were used. No live inference, external search or provider probes were run. The recording capture remains opt-in and skipped. Owner acceptance remains open.

## PF-006.2 UI repairs — 2026-12-22

**Implemented, owner acceptance pending.** Library search includes saved card descriptions, card menus restore focus on Escape, and the Conversation composer uses its available width for Context placement. Narrow side chat fills the area beside the navigation rail. See the [workspace guide](PLATFORM_WORKSPACE_UX.md#manual-acceptance).

- Node 24.24.0 `npm run check` passed lint, typecheck and 202 tests.
- `npm run build` passed with the existing Vite chunk-size warning.
- `npm run test:e2e -- --workers=1 --reporter=list,json` completed with 176 passed, 0 failed, 1 skipped and 0 unrun out of 177. The skip is the opt-in recording capture. The JSON report has 0 global errors and 0 flaky tests.
- Browser checks cover description and conversation search, filters, keyboard and mouse menu dismissal, dialog Escape, and composer geometry at 1280 × 800, 1440 × 900 and narrow widths. Local production screenshots were reviewed and remain in ignored `.data/pf006-2/`.
- The initial sandboxed test attempt could not bind loopback ports (`EPERM`). The final checks used approved local loopback access. Two preliminary browser runs were interrupted to refine menu and narrow side-chat behavior before the complete final run.
- Clean installation and manual owner acceptance remain open. No live inference, external search or provider probes were run. PF-006 and PF-006.2 remain in Review. Stage 7 is unstarted.

## PF-006.1 browser regression repair — 2026-12-22

Test and helper updates target the current workspace navigation. Runtime, API, SQLite and graph definitions are unchanged. PF-006 remains in Review and stage 7 is unapproved.

### Automated evidence

- Node 24.24.0 `npm run build` passed with the existing Vite chunk-size warning.
- `npm run test:e2e -- --workers=1` completed twice. The first run had 170 passed, 6 failed and 1 skipped. Three test timeouts were addressed by isolating heavy browser workspaces and allowing the streaming scenario to finish. The repeat had 173 passed, 3 failed and 1 skipped out of 177, with no infrastructure errors reported and no tests left unrun.
- The three focused heavy scenarios passed after the test changes. `npm run check` passed lint, typecheck and all 202 tests after the repeat.
- The skipped test is the existing opt-in recording capture. No captures were enabled. The clean-install and manual owner-acceptance gates remain open.
- The isolated original `--max-failures=5` reproduction reported the global message “Testing stopped early after 5 maximum allowed failures.” It had 18 passed, 5 failed, 1 skipped and 151 unrun. The message explains the earlier error outside a test. A complete JSON-reporter run reported zero global errors.

### Application findings

The following assertions remain active. Each failure also reproduced against an isolated production build of `6eeb68a`.

| Browser check | Observed behavior | Proposed owner decision |
|---|---|---|
| Project description search | A saved description does not match the workspace search. | Include the card description in the pipeline filter and retain the description-search test. |
| Card menu Escape | Escape closes the library and loses focus on the menu summary. | Handle Escape in the open card menu first, close it and restore focus before handling library dismissal. |
| Desktop Context placement | At 1440 × 900 the Context control appears below the composer. | Restore the intended grid layout for wide composers and retain the narrow container layout. The later flex rule currently overrides the grid layout. |

These are application findings from automated browser checks and code inspection. Runtime fixes require separate owner authorization. No live inference, external search or provider probes were run.

## Pipeline-first View actions — stage 6, 2026-12-21

[View actions](CONVERSATION_PREPARATION.md#view-actions-and-the-editor) are implemented for owner review. The Bench retains the shared start, consent and human response paths. Conversation presentation and actions are separate from generic Node Focus.

- Node 24.24.0 `npm run check` passed lint, typecheck and 202 tests. `npm run build` passed with the existing Vite chunk-size warning.
- Six focused production browser tests passed with isolated local fixtures, covering canvas Run, human actions, chat send and Stop, history, branching, consent cancellation and planning errors. See the [review procedure](CONVERSATION_PREPARATION.md#view-actions-and-the-editor) for manual checks.
- Full browser regression, clean install and manual owner acceptance remain open. No live inference, external search or provider probes were run. Stage 7 requires separate approval.

## Pipeline-first Conversation graph boundary — stage 5, 2026-12-21

[Conversation graph modules](CONVERSATION_PREPARATION.md) are implemented for owner review. The legacy contracts facade remains available. No API, UI behavior, storage or graph format changes were introduced.

- Node 24.24.0 `npm run check` passed lint, typecheck and 202 tests, including integration and architecture checks.
- `npm run build` passed with the existing Vite chunk-size warning.
- Six focused production browser tests passed across ordinary graphs, conversation separation, search and model research using local fixtures.
- A temporary comparison with the previous implementation matched 132 function results, errors and input states across three example graphs and variants.
- The first check exposed a missing test fixture field, then sandbox loopback restrictions. Both were resolved before the passing check with local socket permission.
- Full browser regression, clean install and manual owner acceptance were not run. No live inference, external search or provider probes were performed. Stage 6 requires separate approval.

## Pipeline-first run policy — stage 4, 2026-12-21

[Run policy](RUN_POLICY.md) is implemented for owner review. Node 24.24.0 `npm run check` passed lint, typecheck and 198 tests. `npm run build` passed with the existing Vite chunk-size warning. Five focused production browser tests passed with local fixtures. A temporary comparison against `c8784be` matched ordinary and chat plans, hashes, snapshots, stale authorization rejection and cancellation status. The first restart test exposed an initialization-order error, fixed before the successful full check. Full browser regression, clean install, manual owner acceptance, live inference, external search and provider probes were not run. Stage 5 remains unapproved.

## Pipeline-first preparation — stage 3, 2026-12-21

Implemented for owner review. [Conversation preparation](CONVERSATION_PREPARATION.md) documents the boundary and manual checks. Node 24.24.0 `npm run check` passed lint, typecheck and 196 tests. `npm run build` passed with the existing Vite chunk-size warning. Five focused production browser tests passed with local fixtures. The initial check encountered ESLint errors in private local board files, which are now excluded from repository lint. Full browser regression, clean install, live inference, external search and provider probes were not run. Stage 4 and owner acceptance remain open.

## Pipeline-first design — stage 2, 2026-12-21

The [contract proposal](PIPELINE_FIRST_CONTRACTS.md) documents responsibility boundaries, compatibility decisions and revised stages 3–8. No runtime or stored data changed. Owner approval is required before stage 3. Documentation and signature checks are recorded in the proposal.

## Pipeline-first audit — stage 1, 2026-12-21

Documentation and characterization assertions only, based on `865bf07`. See the [audit](PIPELINE_FIRST_ARCHITECTURE_AUDIT.md) for source references, proposed stages and owner decisions.

| Evidence | Result |
|---|---|
| Automated, Node 24.24.0 | `npm run check` passed lint, typecheck and 195 tests. |
| Build | `npm run build` passed with the existing Vite chunk-size warning. |
| Production browser | Three focused tests passed with local fixtures: conversation separation, graph workspace correction and Markdown artifact graph. |
| Not run | Full browser suite, clean install, physical review, live inference, external search and live provider probes. Owner acceptance remains open. |

The initial restricted loopback test failed with EPERM. The authorized local fixture run passed.

## Repository audit — 2026-12-21

Baseline 8caac5b on main. The initial Git worktree was clean. This audit changes documentation only. Current product scope is in [PRD](PRD.md), [architecture](ARCHITECTURE.md), [inventory](FEATURE_MATRIX.md) and [roadmap](ROADMAP.md).

| Evidence level | Result |
|---|---|
| Code inspection | Registry, graph validation, execution, storage, API, UI, examples and tests inspected. See linked inventory for boundaries. |
| Automated, this audit | Node 24.24.0 `npm run check` passed lint, typecheck and 195 tests. `npm run build` passed with the existing Vite chunk-size warning. |
| Production browser, this audit | `npm run test:e2e -- tests/e2e/model-research.spec.ts tests/e2e/graph-workspace-correction.spec.ts tests/e2e/document-workspace.spec.ts --workers=1` passed 4 tests with local fixtures. |
| Live, historical | [C008.1 live report](C008_1_FINAL_LIVE_ACCEPTANCE.md) records successful public-page reads and a local model dialogue. Independent discussion retrieval was not established. No live calls were made in this audit. |
| Owner acceptance | Earlier reviews and requests for acceptance are recorded per slice. No new owner sign-off is established by this audit. |
| Not run | Full browser regression, clean install, physical trackpad review and live provider or search checks were not repeated. |

The initial check on default Node 26 encountered loopback listener EPERM in the restricted environment. The supported Node 24 check passed with local listener permission. No external model or search calls were made.

## Findings and gaps

- The old roadmap marked research and release work as future even though C006.5 and C008.1 reports and implementation exist. [Roadmap](ROADMAP.md) now separates delivered work from owner approval and publication.
- Chat controls depend on recognized graph topology and may alter per-turn snapshot configuration. Search nodes are present in the saved research examples. Arbitrary graphs still run in the editor. See [graph-driven chat](GRAPH_DRIVEN_CHAT.md) and [continuation](../apps/server/src/modules/execution/application/conversation-continuation.ts).
- CW.4 search is partly supplied by C008.1. Unified conversation and Knowledge search, ephemeral retention and general agent automation remain unproven or unimplemented. See [inventory](FEATURE_MATRIX.md).
- Source quality depends on upstream engines and page access. The live report records blocked Reddit access and unavailable results. Fixture success does not establish reliable live retrieval.
- Historical reports can describe working-tree changes and old acceptance gates. They remain evidence for their own checkpoints.

---

# Historical status reports

The entries below retain checkpoint-specific results and pending decisions as recorded at the time. The audit above and [roadmap](ROADMAP.md) govern current status.

# Status

## Model-driven research

Implemented for owner review. See [the guide](MODEL_DRIVEN_RESEARCH.md) and [fixture evidence](MODEL_RESEARCH_EVIDENCE.md). Node 24 `npm run check` passed 186 tests, `npm run build` passed with the existing chunk-size warning, and five focused production Chromium tests passed. Streaming and JSON tool calls were tested against a loopback fixture. LM Studio was unavailable to `lms ps`; live inference and real web search remain unverified.

## Template gallery layout correction

Shared library styles now load with the gallery. Node 24 verification passed `npm run check` (181 tests), `npm run build` and 16 focused production Chromium tests. Layout was checked at 948×800, 1280×800 and 1920×1080. The build retains the existing Vite chunk-size warning.

## C008.1 — SearXNG Search Provider

Implemented for owner review. See the [verification report](C008_1_SEARXNG_REVIEW.md) and [setup guide](SEARXNG_SEARCH.md). Local fixture checks passed. Docker was unavailable, so real SearXNG execution remains unverified.

## Conversation navigation

Implemented for owner review. The [navigation guide](CONVERSATION_NAVIGATION.md) covers the shared tree, source jumps, deletion review and manual acceptance.

Node 24.24.0 verification used isolated SQLite and a loopback streaming fixture. `npm run check` passed lint, type checking and 164 tests. `npm run build` passed with the existing large-chunk warning. Five focused production browser scenarios passed, including nested navigation, background generation, Side Chat, restart and deletion cancellation. No external inference was used.

## Conversation Viewer streaming regression

**IMPLEMENTED / LOCAL VERIFICATION.** See [Conversation streaming](CONVERSATION_STREAMING_REVIEW.md) for the cause, event path, scenarios and manual review.

| Command | Actual result |
|---|---|
| `npm run check` | PASS, lint, typecheck and 164 tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `npm run test:e2e -- tests/e2e/conversation-streaming.spec.ts tests/e2e/chat-stop-reasoning.spec.ts tests/e2e/chat-context-visibility.spec.ts tests/e2e/conversation-states.spec.ts --workers=1 --global-timeout=150000` | PASS, 12 production browser tests with loopback fixtures. |
| Original revision, isolated production build | FAIL as expected for MultiChat reasoning and the mismatched-turn text scenario. |
| `conversation-polish.spec.ts` | TIMEOUT in template navigation. The rail also intercepted the All filter on the original build. |

No external inference was performed.

## C005.2 — Component Workshop

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** See [Component Workshop](COMPONENT_WORKSHOP.md) and [manual acceptance](ACCEPTANCE.md#c0052--component-workshop). No live inference or provider probe was performed.

| Gate | Actual result |
|---|---|
| `npm ci --offline` | PASS, 327 packages and zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 131 deterministic tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `CAPTURE_C0052=1 npm run test:e2e -- tests/e2e/component-workshop.spec.ts --workers=1` | PASS, 3 tests and eight visually inspected captures. |
| `npm run test:e2e -- --workers=1` | PASS, 102 passed and 1 opt-in branding capture skipped. |

The initial isolated test left a human-waiting run active and modified the initial workflow. The test now creates its own circuit and cancels its own run. Earlier full-suite attempts were interrupted after shared-state failures. The narrow MultiChat dock showed a clipped composer. Its width is now constrained and the browser test checks the Send button boundary.

## C005.1.2 — Usability and discoverability

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** The existing Operator Dock guides configuration and inspection alongside the editable graph. See the [audit, walkthroughs and screenshots](C005_1_2_USABILITY.md), [canonical roadmap](ROADMAP.md) and [deferred backlog](BACKLOG.md). No live inference or provider probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, no vulnerabilities reported. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 127 deterministic tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `CAPTURE_C00512=1 npm run test:e2e -- tests/e2e/usability-discovery.spec.ts` | PASS, 4 production browser tests and desktop captures. |
| `npm run test:e2e` | PASS, 99 production browser tests; 1 optional recording capture skipped. |

The focused walkthroughs cover first use, local provider selection, Copium source configuration and comparison, and MultiChat layout. The initial browser regression exposed a waiting run left by a test, which now cancels its own run. An initial unprivileged integration run could not bind loopback ports. Human usability, physical trackpad behavior and live model quality remain unverified. C005.2 requires separate approval.

## P001.1 — Public repository cleanup

The original project code is licensed under MIT. See [Publication security](PUBLICATION_SECURITY.md) for remaining privacy, artwork and GitHub settings checks. Earlier clean-checkout and browser verification results are retained in that report.


## C004.2 — Know Thyself

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** Verified on macOS with Node 24.24.0. No live inference or provider probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, no vulnerabilities reported. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 119 deterministic tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `CAPTURE_C0042=1 npm run test:e2e -- tests/e2e/know-thyself.spec.ts tests/e2e/knowledge.spec.ts` | PASS, 3 production browser tests. |
| `npm run test:e2e -- --max-failures=5` | PASS, 91 tests. One optional recording capture test skipped because its capture flag was unset. |
| `CAPTURE_C0042_TRACE=1 node --import tsx --test tests/integration/know-thyself.test.ts` | PASS, 6 tests. The fixture trace records actual local requests and resource changes. |

The initial full browser run exposed a test profile left in the shared test server. The interview test now removes its profile after use. The final complete run passed. Browser evidence covers laptop and desktop views, interview review and source insertion. The [Know Thyself guide](KNOW_THYSELF.md) links the [captures](images/know-thyself/) and [trace](images/know-thyself/fixture-trace.json).

Live LM Studio behavior, model quality, physical trackpad behavior and owner acceptance remain unverified. C003.11 and C004.3 remain deferred. C004.4 is implemented for owner review.

## C004.1.1 — Knowledge Workspace UX

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** The Knowledge library, profile editor and document reader share the existing resource APIs and canvas insertion path. No live inference was performed.

| Command | Actual result |
|---|---|
| `npm run check` | PASS, lint, typecheck and 112 deterministic tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `CAPTURE_C00411=1 npm run test:e2e -- --max-failures=5` | PASS, 90 production browser tests. One optional capture test skipped. |

The browser suite covers resource management, profile editing, private reveal, document reading, drag insertion and existing workflows. An earlier run exposed a test that changed the seeded workflow. The test now uses its own workflow, and the complete suite passed. The [screenshots](PERSONAL_KNOWLEDGE.md#workspace-screenshots) use fictional resources. Owner visual acceptance remains pending.

## C004.1 — Human Profile & File Context

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** Verified with Node 24.24.0 on macOS. No live inference or provider probe was performed. C003.11 remains deferred and C004.2 has not started.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, no vulnerabilities reported. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 110 deterministic unit, integration and architecture tests. |
| `npm run build` | PASS, with the existing Vite chunk-size warning. |
| `CAPTURE_C0041=1 npm run test:e2e -- --max-failures=5` | PASS, 89 production browser tests. One optional capture test skipped. |

An earlier browser run found two selectors affected by the new example and component names. Both were updated and the complete suite passed. The focused knowledge, context laboratory and live-wire run also passed all nine tests. Browser tests use isolated SQLite and loopback provider fixtures.

The [Personal Knowledge guide](PERSONAL_KNOWLEDGE.md) documents resource selection, plaintext storage, privacy, file limits and future update boundaries. The [demo guide](WORKFLOW_DEMOS.md#c0041-personal-knowledge) links fictional browser captures and recorded fixture requests. [Restart evidence](images/knowledge/restart-evidence.json) comes from an isolated server process test. The [manual acceptance procedure](ACCEPTANCE.md#c0041-personal-knowledge) includes separately authorized LM Studio testing. Physical trackpad and owner visual acceptance remain open.

## Brand assets

The lavender S-circuit mark is used in the header, browser icons and README. Source artwork and usage are documented in [Brand assets](branding/README.md).

| Check | Result |
|---|---|
| `npm run lint` and `npm run typecheck` | PASS |
| `npm test` | PASS, 81 tests in the current workspace |
| `npm run build` | PASS, existing Vite chunk-size warning |
| `npm run test:e2e -- tests/e2e/brand-assets.spec.ts` | PASS using a temporary configuration on port 4499 because port 4399 was occupied |

The focused browser test used an isolated database. Browser tab appearance and owner visual acceptance remain for manual review.

## Branding & Application Shell

**IMPLEMENTED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference or provider probe was performed. C003.10 has not started.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 71 deterministic unit, integration and architecture tests. |
| `npm run build` | PASS, Vite reports a main chunk-size warning. |
| `CAPTURE_SMYS_SHELL=1 npm run test:e2e -- --max-failures=5` | PASS, 74 production browser tests. |
| `npm run test:e2e -- tests/e2e/branding-shell.spec.ts --grep 'desktop shell'` | PASS, four desktop sizes with wide and narrow docks and expanded technical panels. |

Browser tests use isolated SQLite and loopback fixtures. Initial runs exposed tab overflow measurement, hidden-tab selectors and overview hover issues. These were corrected. Visual review also identified overlapping fields in Node Focus, which now scrolls its configuration pane without overlapping controls. The focused eight-test run passed. The [shell captures](images/shell/) include the previous shell, four desktop sizes, the library, grouped canvas, fixture execution, Monitor Mode and Node Focus. Physical trackpad behavior and owner visual acceptance remain open.

The [acceptance guide](ACCEPTANCE.md#branding--application-shell-acceptance) contains manual review steps. Library preferences remain local. Missing legacy metadata is marked incomplete, and custom source registration remains manual.

## C003.7 — Monitor Mode and Genesis Machine

**TECHNICALLY VERIFIED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference or provider probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS, 58 unit, integration and architecture tests |
| `npm run build` | PASS, existing Vite chunk-size warning |
| `npm run test:e2e` | PASS, 36 production browser tests |
| `npm run test:e2e -- tests/e2e/monitor.spec.ts` | PASS, 2 tests including cross-workflow isolation |

The first sandbox listener attempt was denied. Local fixture tests passed with loopback permission. An initial Genesis browser test selected the previous tab before the new workflow loaded. Waiting for the selected tab corrected the race.

[Monitor Guide](MONITOR_GUIDE.md) describes the runtime display and manual recording procedure. [Fixture screenshots](WORKFLOW_DEMOS.md#10--genesis-machine--the-future-of-intelligence) show the full canvas, streaming, completion and mode switching. The Genesis integration test verifies eight requests, explicit context and portable roundtrip. Live model quality, actual recording duration and physical trackpad behavior await owner review. Bounded Run Series and C004 remain outside scope.


## C003.5.3 — Provider Runtime Limits

**IMPLEMENTED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference or provider probe was performed.

Scope covers per-call limits, profile persistence, cancellation, diagnostics and the provider settings interface. Verification uses isolated SQLite, loopback HTTP, a controllable clock and production browser tests. Live LM Studio compatibility and owner acceptance remain open.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `CAPTURE_C00353=1 npm test` | PASS, 51 unit, integration and architecture tests |
| `npm run build` | PASS, Vite reports a main bundle size warning |
| `npm run test:e2e` | PASS, 27 production browser tests |

The sandbox initially denied loopback listeners. The suite passed with local listener permission. An initial full browser run exposed a workspace selector race in the new test. The selector and tab synchronization were corrected before the final run.

[Stream evidence](images/c003-5-3-stream-evidence.json) records a successful loopback response after 180 seconds of virtual time with a 300-second deadline. [Profile settings](images/c003-5-3-provider-profile.png) and [advanced limits](images/c003-5-3-provider-limits.png) show the production UI. See [manual acceptance](ACCEPTANCE.md) for owner review.

## C003.5 — Operator Experience

**TECHNICALLY VERIFIED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference was performed.

| Command | Actual result |
|---|---|
| `npm audit --json` | PASS, zero reported vulnerabilities after aligning transitive KaTeX versions |
| `npm ci --offline` | PASS, clean install. npm warned about esbuild and fsevents install scripts |
| `npm run check` | PASS, lint, typecheck and 41 unit, integration and architecture tests |
| `npm run build` | PASS, Vite reports a main chunk-size warning |
| `CAPTURE_C0035=1 npm run test:e2e` | PASS, 24 production browser tests and six fixture screenshots |

The first sandbox test run could not bind loopback ports. Local tests passed with permission to bind them. Initial browser regressions exposed ambiguous test selectors and a concealed canvas occupying layout space. Both were corrected. The first dependency audit reported four low-severity findings through older transitive KaTeX versions. The final audit reports zero.

The [demo guide](WORKFLOW_DEMOS.md) links the screenshots. Tests cover operator exposure, serialization, shared human drafts, single-use actions, mode and viewport preservation, streaming, stale and historical results, cancellation, failure, trust and all eight examples. Physical trackpad review, live-model verification and owner acceptance remain pending.

## C003.4 — User acceptance and recording collection

**TECHNICALLY VERIFIED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, 308 packages, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 37 unit, integration and architecture tests. |
| `npm run build` | PASS, existing Vite chunk-size warning for the 740 kB main bundle. |
| `CAPTURE_C0034=1 npm run test:e2e` | PASS, 17 production browser tests. Eight layouts captured at 1920×1080 with a local fixture profile and no inference. |

The collection tests verify all eight templates, independent copies, explicit provider binding, planned call counts, execution, human waiting and exact input, portable roundtrip and template immutability. The production browser checks example access, binding and non-overlapping node bounds. An initial capture exposed a success notice obstructing canvas controls. The notice was removed and the browser test passed. A layout overlap was corrected before the final captures.

See [Workflow demos](WORKFLOW_DEMOS.md) for the inventory, screenshots and manual live-model checklist. Physical trackpad testing, live model verification and owner product acceptance remain pending. No push, publication, tag or C004 work was performed.

---


## C003 — Human Interlock & Human-in-the-Loop

**TECHNICALLY VERIFIED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, 308 packages, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run lint` and `npm run typecheck` | PASS |
| `npm test` | PASS, 36 unit, integration and architecture tests |
| `npm run build` | PASS, existing Vite chunk-size warning |
| `CAPTURE_C003=1 npm run test:e2e` | PASS, 16 production Chrome tests at 1280×800 |

The initial clean install used the shell’s Node 26 and failed the repository engine check. Repeating with Node 24 passed. The initial local listener attempt required permission. Earlier browser selector, architecture import and editable-preset migration failures were corrected before the final pass.

[Human Interlock](images/c003-human-interlock.png) · [Brain Gym](images/c003-brain-gym.png) · [Observed fixture requests](images/c003-interlock-evidence.json)

The browser test verifies one decoder call and a queued executor during waiting, exact edited input on approval, original approval, rejection, answer submission, cancellation, tab switching, close/reopen, reload and scoped Stop. The process-level restart test verifies the same pending request after shutdown, no repeated inference, frozen input despite editing, and rejection of historical pin and replay bypasses. The generic lifecycle test covers duplicate and wrong-workflow actions. Screenshots and request evidence use deterministic loopback fixtures.

Physical trackpad testing, live model verification and owner product acceptance remain pending. No push, publication or release tag was made. C004 has not started.

---

## C002.3 — Workflow Workspace

**TECHNICALLY VERIFIED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS, with isolated SQLite and deterministic loopback fixtures.

| Command | Actual result |
|---|---|
| npm ci | PASS, 308 packages installed, zero reported vulnerabilities. npm warned about install scripts for esbuild and fsevents. |
| npm run check | PASS, lint, typecheck and 32 unit, integration and architecture tests |
| npm run build | PASS, existing Vite chunk-size warning for the approximately 733 kB main JS bundle |
| CAPTURE_C0023=1 npm run test:e2e | PASS, 14 production Chrome tests at 1280×800 |

The initial sandbox integration run encountered loopback listen EPERM. The full suite passed with permission for local listeners. Browser regression runs exposed clipped example buttons, selection issues and test races during tab switching. These were corrected before the final pass. No live inference was performed.

[Workspace](images/c0023-workspace.png) · [Background run](images/c0023-background.png) · [Run after returning](images/c0023-running.png) · [Connected group pasted](images/c0023-clipboard.png)

WS-01 through WS-09 have deterministic automated coverage. Both new demonstration circuits also ran through the registry against the loopback fixture. Physical trackpad review and owner product acceptance remain pending. No completion tag, push or publication has been made. C003 remains outside this checkpoint.

---

## Workspace and console refinement

`npm run check` passed with 22 tests. `npm run build` passed with the existing
Vite chunk size warning. `npm run test:e2e` passed all 9 production browser
tests using loopback fixtures. Console regression coverage includes raw events,
node focus, pointer and keyboard resizing, reopening and active-node persistence.
The initial sandbox run denied loopback listeners. Checks passed with local
listener permission. No live inference was performed.

## C002.1 — Execution Visualization & State Tracking

**TECHNICALLY VERIFIED / OWNER REVIEW PENDING.** C002 is preserved at
8fa7aaf. The baseline regression passed before the separate refinement.

| Command | Result |
|---|---|
| Baseline `npm run check && npm run build && npm run test:e2e` | PASS, 20 tests and 8 browser tests |
| Final `npm run check` | PASS, lint, typecheck and 22 unit, integration and architecture tests |
| Final `npm run build` | PASS, existing Vite chunk size warning |
| Final `npm run test:e2e` | PASS, 9 production Chrome tests |

The baseline probe observed one redundant save after clicking empty canvas,
with wire pulses falling from two to zero while the inference remained running.
The corrected probe observed zero saves and one running node before and after
deselection. The root cause was an unconditional viewport save on move-end
combined with activity gated on the editor revision and dirty flag.

The existing event stream now drives per-run, per-node presentation. Unit tests
exercise multiple active nodes synthetically, terminal states, old-run events,
finite committed deliveries and disabled edges. Browser tests exercise deselection,
selection, panels, zoom, editing and cancellation. The first combined browser
run exposed test fixture state leaking into later tests. The test restores its
original text and the full suite passes.

[Before](images/c0021-before.png) · [Before deselection](images/c0021-before-deselected.png) ·
[After](images/c0021-after.png) · [After deselection](images/c0021-after-deselected.png) ·
[Recording](images/c0021-after.gif)

All execution used a deterministic loopback fixture. Live inference, physical
trackpad review and owner acceptance remain pending. No parallel scheduler or
C003 functionality was introduced.

## C002 — Controlled Amnesia

**TECHNICALLY VERIFIED / OWNER REVIEW PENDING.** C002 implements explicit context and memory, prompt and provider sources, typed adapters, prompt library, disabled wires, scoped runs, replay, local pins and portable JSON.

### Verification on macOS, 2026-12-16

Node 24.24.0 was used. All provider requests went to isolated loopback fixtures.

| Command | Result |
|---|---|
| `npm ci --offline` | PASS, clean install of 308 packages from cache. npm warned about unapproved optional install scripts for esbuild and fsevents. |
| `npm run check` | PASS, lint, typecheck, 20 unit, integration and architecture tests. |
| `npm run build` | PASS. Vite reports the existing main chunk size warning. |
| `CAPTURE_C002=1 npm run test:e2e` | PASS, 8 production Chrome tests at 1280×800. |

The initial sandbox run denied loopback listeners with EPERM. Integration and browser checks passed with permission for isolated local listeners. Earlier browser runs exposed an overlapping wire click and a mismatched fixture response mode. The test now verifies the selected wire and uses the matching streaming fixture.

### Acceptance evidence

* A09 and A13 cover typed fan-out, explicit override precedence, memory order and disabled inputs.
* A10 and A11 cover scoped execution, stale dependency rejection, replay and pinned artifact reuse.
* A12 covers inert import, portable roundtrip, unresolved versions and credential exclusion.
* A20 covers bounded calls, immutable run inputs, cancellation and failure propagation.
* Browser checks cover blank-canvas comparison assembly, prompt loading, wire toggling, node-only execution, pinning and import/export.
* [Comparison](images/c002-controlled-amnesia.png), [inference ports](images/c002-inference.png), [Prompt Library](images/c002-prompt-library.png) and [actual HTTP request bodies](images/c002-request-isolation.json) use deterministic fixtures. The fixture returns identical answers.

C001 live verification and physical trackpad review remain pending. No live model request, owner acceptance, publication or release tag is recorded. C003 has not started.

---

# C001 historical status


## C001 — Live Wire

**LIVE VERIFICATION BLOCKED / OWNER REVIEW PENDING.** The deterministic vertical slice is implemented. No live inference, publication, release tag or C002 work has occurred. The review checkpoint is the local commit named `C001 Live Wire review checkpoint`.

### Evidence on macOS, 2026-12-16

Node 24.24.0 and npm 11.21.3 were used.

| Command | Result |
|---|---|
| `npm ci` | PASS, clean install, 308 packages added. npm reported unapproved optional install scripts for esbuild and fsevents. |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS, 12 tests including unit, integration and architecture checks |
| `npm run build` | PASS, production server and Vite assets. Vite warns that the main JS chunk exceeds 500 kB. |
| `npm run test:e2e` | PASS, 3 production Chrome tests at 1280×800, isolated data and loopback fixtures |
| `npm run dev` | Loopback Vite page and API health smoke exercised |

Earlier runs exposed sandbox restrictions on local listeners, test locator and fit-animation timing errors, and a cancelled-stream preview remaining in the viewer. Listener tests ran with permission for local loopback; the interaction and preview issues were corrected and the suite rerun.

### Acceptance evidence

| ID | Evidence and remaining work |
|---|---|
| A01 | Clean install, build, loopback production boot, isolated database and restart recovery exercised. Manual boot review pending. |
| A02 | Profile creation/editing, exact model/endpoint, explicit probe, optional environment profile, keyless and bearer fixture tested. |
| A03 | Production browser edits, drags, saves, reloads, adds and wires nodes with pointer and keyboard. No calls on edits. |
| A04 | Registry/config/version/port/cardinality/cycle/limit negative tests pass. |
| A05 | Split SSE, nonstream, malformed, truncated, length and HTTP error fixtures pass. Browser distinguishes partial and committed output. |
| A06 | Cancellation aborts fixture connection, skips viewer, rejects concurrent runs. Restart marks an injected abandoned run interrupted without replay. |
| A07 | Browser inspector and integration checks cover resolved inputs, sanitized payload, provenance, usage, events and replay. Unknown usage stays unknown. |
| A08 | Host/Origin checks, endpoint policy, encrypted key sentinel, write-only DTOs, safe Markdown rendering and directory permissions implemented. External provider security interoperability remains untested. |
| A19 | Dependency checks and deliberate violations pass. A test-only registered component executes without scheduler changes. |
| A24 | BLOCKED. Owner approval of exact endpoint, model, input sensitivity and one-request limit required. No live calls made. |
| Manual | Physical trackpad behavior, recording UX and owner product acceptance remain pending. See [handoff](../HANDOFF.md). |

### Interface refinement

The instrument canvas refinement passed `npm run check`, `npm run build` and `npm run test:e2e` on macOS. The three browser tests include active wire signals, reduced motion and cancellation. [Review captures](UX.md#c001-instrument-refinement) use deterministic fixture data. Physical trackpad and owner review remain pending.

### Compact node refinement

The shared node renderer now uses compact title bars, purpose-specific widths, resizable nodes, collapsed intermediate outputs and expandable telemetry. Matched 1280×800, 100% captures are linked in [UX](UX.md#compact-node-rules). `npm run check`, `npm run build` and `npm run test:e2e` passed. Browser checks cover disclosure, resizing, cancellation, keyboard and pointer connections. The first browser run used the previous viewer placeholder text and was updated to match the new layout. No live inference was performed. Visual review is pending.

### Execution UX refinement

**TECHNICALLY VERIFIED / OWNER REVIEW PENDING.** Autosave serializes revision-checked writes and retains edits after failure. Run flushes pending edits, pins the saved revision and uses configured trusted destinations. The optional Circuit inspector previews the plan. External endpoint trust is recorded at configuration and invalidated on change.

| Command | Result |
|---|---|
| `npm ci` | PASS, 308 packages installed. npm warned about unapproved optional install scripts for esbuild and fsevents. |
| `npm run check` | PASS, lint, typecheck and 15 unit, integration and architecture tests. |
| `npm run build` | PASS. Vite reports the existing main chunk size warning. |
| `npm run test:e2e` | PASS, 6 production browser tests at 1280×800 using isolated data and loopback fixtures. |

Coverage includes delayed autosave responses, immediate and repeated keyboard runs, reload, failed save retry, both conflict resolutions, destination trust, immutable snapshots, cancellation and existing security regressions. No live inference was performed. Manual product acceptance remains pending.

### Architecture review and decisions

No material blocker to C001 was found. The roadmap assigns raw payload inspection to C002 while START-CODEX and A07 require it in C001. The sanitized logical payload inspector is included here. Other C002 features remain deferred.

The implementation uses a local binding per workflow and symbolic provider aliases in definitions. Binding changes and graph saves are atomic. The initial component set supports inline system instructions and provider bindings. The provider adapter accepts public IPv4 HTTPS and explicit localhost/127.0.0.1 HTTP, with no redirects or fallback. Source extensions are trusted local code. They have no OS sandbox.

Live remote compatibility, manual hardware interaction and owner acceptance remain unverified. No completion tag is authorized.

## Prior design checkpoint

The original design package contained no application source, installed dependencies, Git history, live inference, platform tests or release tag. Documentation examples and schema were design fixtures. Previous Thinking Workbench reports were reference evidence only.

| Slice | Original status | Current status |
|---|---|---|
| C001 | NOT STARTED | Live verification blocked / owner review pending |
| C002 | NOT STARTED | NOT STARTED |
| C003 | NOT STARTED | NOT STARTED |
| C004 | NOT STARTED | NOT STARTED |
| C005 | NOT STARTED | NOT STARTED |

## C002.2 — Data Protocol & Context

**Implementation checkpoint / owner review pending.** See [Data Protocol](DATA_PROTOCOL.md) and [Handoff](../HANDOFF.md). Verification results are recorded below after the final run. No live inference was performed.

### Verification

| Command | Result |
|---|---|
| Node 24.24.0, `npm ci --offline` | PASS, 308 packages installed. npm warned about optional install scripts for esbuild and fsevents. |
| `npm run check` | PASS, lint, typecheck, 27 unit, integration and architecture tests. |
| `npm run build` | PASS, existing Vite chunk size warning. |
| `CAPTURE_C0022=1 npm run test:e2e` | PASS, 10 production Chrome tests at 1280×800. |

The initial sandbox run denied loopback listeners with EPERM. Checks passed with permission for isolated local listeners. The first new browser test timed out on a textarea assertion. The assertion was corrected and the full suite passed. A private-transfer test initially used the revision before provider binding and received a revision conflict. It now uses the current revision and verifies denial before any request.

[Workflow screenshot](images/c0022-workflow.png) · [Context editor screenshot](images/c0022-context-editor.png) · [Actual fixture request bodies](images/c0022-isolation.json) · [Custom type execution](images/c0022-extension.json)

The browser test covers document editing, source reordering, wire disabling, node rerun, pinning and portable roundtrip. Integration tests cover pin reuse, replay, stale dependencies, invalid outputs, private-transfer denial, legacy migration and custom-type execution. All model traffic went to deterministic loopback fixtures.

### Decisions and limits

The existing wire IDs and portable format v1 are retained. Legacy context configurations migrate on read and save. Historical string artifacts are adapted on delivery without rewriting history. The provider request uses a versioned JSON envelope in the final user message when context is present. Exact type compatibility is supported. Resource and control connections remain reserved.

Private context sent to a remote provider requires separate plan-bound approval. The community example is available for reviewed manual registration and is not enabled by default. The sequential scheduler and existing visual styling remain in place.

Physical trackpad testing, live provider inference and owner product acceptance remain pending. No completion tag or publication has been made. C003 remains outside this checkpoint.

---

## Architecture audit — C002.2 baseline

Documentation-only audit of f611a62. No application behavior or dependencies changed. Owner review remains pending.

| Command | Actual result |
|---|---|
| npm run lint | PASS on Node 24.24.0 |
| npm run typecheck | PASS |
| npm test | PASS, 27 tests including architecture, unit and integration |
| npm run build | PASS, Vite warns about the 718 kB main JS chunk |
| npm run test:e2e | PASS, 10 production browser tests |

The initial default Node 26 sandbox run passed lint and typecheck but failed 15 integration tests with loopback listen EPERM. The suite was rerun on Node 24 with permission for isolated local listeners and passed. No live inference was performed. No clean install was repeated during this audit. Physical trackpad, live provider compatibility and owner acceptance remain unverified.

See [Architecture audit](ARCHITECTURE_AUDIT.md) and [Findings](TECHNICAL_DEBT.md) for limitations and the proposed C002.3 order.

## C003.1 — Durable lifecycle

Lint, typecheck, 33 unit/integration/architecture tests and production build passed. The new isolated SQLite integration test covers restart while waiting, immutable revision, duplicate and wrong-workflow actions, exact edited delivery and no repeated upstream work. Initial sandbox listener attempt failed with EPERM and passed with loopback permission. Existing Vite chunk-size warning remains. Browser controls follow in C003.2. No live inference was performed.

## C003.2 — Human Interlock controls

The registered component supports approval, review and edit, and human response. Automated verification follows below. Owner acceptance remains pending.

C003.2 verification passed lint, typecheck, 34 unit/integration/architecture tests, production build and 14 existing production Chrome tests. An initial architecture check caught a sibling-feature import; the reusable interaction view moved to entities and the checks passed. Browser acceptance for the new controls is part of C003.3.

## C003.5.1 — Operator Dock correction

Implementation is ready for owner acceptance. The split dock, legacy defaults, human priority and sanitized failure evidence are covered by the production browser and deterministic integration tests.

| Gate | Result |
|---|---|
| `npm ci --offline` | Passed, 327 packages installed, 0 vulnerabilities reported |
| `npm run check` | Passed lint, typecheck and 43 unit, integration and architecture tests |
| `npm run build` | Passed, existing Vite chunk-size warning remains |
| `CAPTURE_C00351=1 npm run test:e2e -- --max-failures=1` | Passed all 25 production Chrome tests |

The offline install reported unapproved install-script notices for esbuild and fsevents. The build and tests completed. Initial checks caught dependency-boundary violations and browser assertions tied to the previous presentation. Those were corrected before the final passing run.

The [diagnosis](C003_5_1_DIAGNOSIS.md) records read-only findings from the owner database. A shortened deterministic deadline reproduced the partial-stream timeout path. Production timeout remains 60 seconds. No live inference or probe was performed. Physical trackpad behavior, live model quality and owner acceptance remain unverified. Screenshots are linked in [Workflow demos](WORKFLOW_DEMOS.md).

## C003.5.2 — Documentation audit

Documentation and one portable example changed. No application behavior changed.

| Check | Result |
|---|---|
| Local Markdown link audit | Passed for the updated navigation and guide files, zero missing paths |
| `npm run check` | Passed lint, typecheck and 43 unit, integration and architecture tests |
| Documented component example | Typechecked in the repository TypeScript configuration |
| [Workflow validation](../HANDOFF.md#c00352-documentation-review) | Passed for eight built-in definitions and the two-stage interview |
| Two-stage interview fixture run | Passed with two human waits, two loopback fixture calls, ordered answers and question context |

The first fixture harness used a revision from before provider binding and received a stale revision error. The corrected run used the current revision. The production browser and build gates were not rerun for this documentation-only checkpoint. See the [C003.5.1 evidence](#c00351--operator-dock-correction) for the preceding application verification. No live inference or probe was performed.

## C003.6 — Group Frames and Intellectual Department

**IMPLEMENTED / OWNER REVIEW PENDING.** Verified on macOS with Node 24.24.0. No live inference or provider probe was performed.

| Gate | Actual result |
|---|---|
| `npm ci --offline` | PASS, 327 packages, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 56 unit, integration and architecture tests. |
| `npm run build` | PASS, existing Vite main chunk size warning remains. |
| `npm run test:e2e -- --max-failures=1` | PASS, 31 production Chrome tests. |

The initial sandbox run denied loopback listeners. Tests passed with local listener permission. An initial browser run exposed overlapping selection controls and a library overlay during frame editing. The controls and test synchronization were corrected before the final run.

[Fit view](images/c0036-department-fit.png) · [Running frame](images/c0036-department-running.png) · [Operator Dock](images/c0036-department-dock.png) · [Cross-workflow copy](images/c0036-group-copy.png) · [Actual fixture request bodies](images/c0036-fixture-requests.json)

[Browser evidence](../tests/e2e/group-frames.spec.ts) covers group creation, movement, resizing, membership, copying, reload and export/import. [Integration evidence](../tests/integration/circuit.test.ts) compares grouped and ungrouped request bodies and verifies independent context isolation, duplication and import. The six-call fixture demonstrates wiring. Physical trackpad behavior, live model quality and owner acceptance remain open. See [manual acceptance](ACCEPTANCE.md).

The implementation used `aca0a62` as the C003.5.3 baseline. The new owner request was treated as authorization to proceed with C003.6. The baseline status still recorded owner review as pending, and separate evidence of that review was unavailable.

## C003.6 Operator Dock refinement

**IMPLEMENTED / OWNER REVIEW PENDING.** Verified on macOS with Node 24.24.0 using local fixture providers. No live inference or provider probe was performed.

| Gate | Actual result |
|---|---|
| `npm ci --offline` | PASS, 327 packages, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 56 unit, integration and architecture tests. |
| `npm run build` | PASS, existing Vite chunk-size warning remains. |
| `CAPTURE_DOCK_REFINEMENT=1 npm run test:e2e -- --max-failures=1` | PASS, 33 production Chrome tests. |

The fixture demonstration runs six Intellectual Department inference calls over loopback. Browser checks cover reading Advocate while Independent Analyst streams, returning to Advocate, inspecting Director, and preserving the selected run. Brain Gym checks include historical browsing during a new human wait and closing the dock during that wait. Existing workspace tests cover independent dock preferences, resizing, maximization and Fit View.

[Operate](images/c0036-dock-operate.png) · [Results](images/c0036-dock-results.png) · [Node](images/c0036-dock-node.png) · [Browser tests](../tests/e2e/dock-refinement.spec.ts)

Earlier browser runs exposed selector ambiguities, fixture workflow collisions and a covered resize handle. These were corrected before the final passing run. Physical trackpad behavior and owner acceptance remain pending.

## C003.8 — awaiting owner acceptance

Implemented content-first cards, full-screen Node Focus, result history and comparison, semantic zoom and monitor refinements. See [Interactive workspace](INTERACTIVE_WORKSPACE.md) for the acceptance walkthrough and captures.

Verification on macOS with Node 24.24.0

- `npm ci` passed. npm reported unapproved install scripts for esbuild and fsevents.
- `npm run check` passed lint, typecheck and 60 unit, integration and architecture tests.
- `npm run build` passed. Vite reported a chunk-size warning.
- `CAPTURE_C0038=1 npm run test:e2e` passed 39 production browser tests.
- Initial browser failures involving frame hit targets and comparison defaults were corrected before the final pass. The browser suite uses isolated loopback fixtures.
- Physical trackpad behavior and live-model acceptance remain pending. No live inference was authorized or performed.

The existing execution engine and data protocol remain unchanged. The local API exposes recorded node configuration on explicit disclosure. The build remains verified on the stated environment only.

## C003.8 layout correction — owner review pending

The baseline card mixed a fixed-height flex shell with shrinking content and nested minimum heights. The content scroller could move historical labels beneath the port boundary, and expansion and output controls competed for the remaining space. Unsized React Flow nodes also depended on content height. The single-line title rule truncated labels early. The [matched baseline](images/layout-before-results.png) and [corrected view](images/layout-after-results.png) show the historical-label case.

Cards now use separate header, port, primary, expansion, secondary and status regions. React Flow owns a stable rectangle and receives a temporary size during resizing. Streaming and semantic zoom preserve handle positions. Direct actions open the existing Node Focus View. The [layout contract](COMPONENT_DEVELOPMENT.md#canvas-component-layout) applies to community cards too.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 61 unit, integration and architecture tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `npm run test:e2e` | PASS, 68 production browser tests. |
| `npm run test:e2e -- tests/e2e/expanded-surfaces.spec.ts` | PASS, 2 tests including direct context edits and proposal approval. |

The first full browser run exposed a crash when a deleted run still had an open event stream. A narrow stream-close guard and integration test cover that race. No execution semantics or data protocol changed.

The browser layout matrix covers four workflows at six zoom levels, constrained and wide/tall sizes, long content, dock and monitor presentation, and streaming, historical, failed and waiting states. [Manual review](ACCEPTANCE.md#c0038-layout-correction) links the visually inspected captures. Physical trackpad behavior and owner acceptance remain pending. No live inference was performed.

## C003.9 — owner review pending

Typed primitives, provider-aware generation configuration, programmable parameter inputs and Temperature Bench are implemented. The [inference reference](INFERENCE_CONFIGURATION.md) describes the supported fields, precedence, provider limitations and manual LM Studio procedure.

Verification on macOS with Node 24.24.0

| Gate | Actual result |
|---|---|
| `npm ci --offline` | PASS, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm test` | PASS, 67 unit, integration and architecture tests. |
| `npm run build` | PASS, Vite reports a main chunk-size warning. |
| `npm run test:e2e -- --retries=1` | PASS, 70 production browser tests in 3.1 minutes. No retries were needed. |

The initial full browser run exposed a provider dialog selector collision. The dialog class was corrected. A later slider refinement preserves manually entered values between steps and supports keyboard stepping. A targeted capture run passed the bench and layout tests but encountered a Chromium context startup timeout. An intervening full run hit the same startup timeout and was stopped. The final full run passed all 70 tests without retries.

[Request evidence](images/c0039-request-evidence.json) contains actual loopback fixture request bodies. The [bench](images/c0039-bench.png), [Number](images/c0039-number.png), [Sampling Settings](images/c0039-sampling.png), [inference configuration](images/c0039-inference.png) and [comparison](images/c0039-comparison.png) captures were visually inspected. The fixture returns identical text across branches and provides no evidence of model behavior. Live inference, physical trackpad testing and owner acceptance remain pending.

## C003.10 — Conditional execution and bounded feedback

**IMPLEMENTED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference or provider probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, zero vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 81 deterministic tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `npm run test:e2e -- --max-failures=5` | PASS, 74 passed and 1 recording-only test skipped. |

The first full browser run exposed a library selector ambiguity and a result-key compatibility issue. Both were corrected and the affected browser tests passed. [Brain Gym evidence](images/c00310/evidence.json) and [restart evidence](images/c00310/restart-evidence.json) use a deterministic loopback provider. See [acceptance](ACCEPTANCE.md#c00310-owner-review) for live review and physical trackpad checks.

## C003.10.1 — Adaptive human interaction

**IMPLEMENTED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. All provider behavior below uses deterministic loopback fixtures. No live inference or probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, 327 packages, zero vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 87 unit, integration and architecture tests. |
| `npm run build` | PASS, Vite reported the existing chunk-size warning. |
| `npm run test:e2e -- --max-failures=5` | PASS, 78 passed and 1 skipped. Final run completed in 4.0 minutes. |
| `CAPTURE_SMYS_SHELL=1 npm run test:e2e -- tests/e2e/branding-shell.spec.ts -g 'capture recording views'` | PASS, 1 passed in an isolated checkout. The default skip is an opt-in branding screenshot refresh. |
| `CAPTURE_C003101=1 npm run test:e2e -- tests/e2e/adaptive-interaction.spec.ts --max-failures=3` | PASS, 3 passed. Captured desktop and laptop views were visually inspected. |

The initial local test environment denied loopback connections with EPERM. The authorized test run succeeded. Browser review also exposed a Node Focus spacing issue, corrected and covered by the final browser regression. The default browser run skips only the opt-in branding capture described above.

[Adaptive interaction](ADAPTIVE_INTERACTION.md) documents the contracts and limits. [Acceptance](ACCEPTANCE.md#c003101-adaptive-interaction) links screenshots, execution traces and the manual LM Studio procedure. Live model quality, LM Studio interoperability and physical trackpad behavior await owner verification.

## C003.10.1 — Live acceptance correction

**IMPLEMENTED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference or provider probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, 327 packages, zero vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 91 unit, integration and architecture tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `CAPTURE_C003101_CORRECTION=1 node --import tsx --test tests/integration/adaptive-interaction.test.ts` | PASS, 8 tests. Captured the corrected tutor and interview requests and state transitions. |
| `CAPTURE_C003101=1 npm run test:e2e -- tests/e2e/adaptive-interaction.spec.ts` | PASS, 3 production browser tests. Captured the simplified interaction and inspected the Russian task and interview focus. |
| `npm run test:e2e -- --max-failures=5` | Final run PASS, 78 passed and 1 opt-in branding capture skipped. |

The first full browser run had one timeout in the unrelated controlled comparison and monitoring test while other checks were running. That test passed in isolation and the full suite passed on repetition without concurrent checks. The skipped branding capture refreshes existing recording images.

[Diagnosis](C003_10_1_LIVE_DIAGNOSIS.md) records the observed owner interaction and the correction. Live classification, translation fidelity, reasoning quality and physical trackpad behavior await owner verification. Adaptive Interview now requires a configured provider. No later slice has started.

## Waiting bindings and adaptive response corrections

**IMPLEMENTED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. No live inference or probe was performed.

| Command | Actual result |
|---|---|
| `npm run check` | PASS, lint, typecheck and 94 tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `npm run test:e2e -- --max-failures=5` | PASS, 79 passed and 1 opt-in branding capture skipped. |
| `npm run test:e2e -- tests/e2e/adaptive-interaction.spec.ts tests/e2e/binding-edits.spec.ts` | PASS, 4 tests on the final generated workflows. |

The full browser run preceded the final replacement-branch refinement. Focused browser tests and the full automated check passed after that refinement. The binding regression verifies that a waiting run retains its original provider and a later run uses the new binding. The adaptive regression covers off-topic feedback and declined topic changes. Existing saved workflows retain their authored definitions. Open a new Brain Gym v3 example to use the corrected composition. Live provider compliance remains unverified.

## C003.10.2 — Graph readability and execution navigation

**IMPLEMENTED / OWNER REVIEW PENDING.** Node 24.24.0 on macOS. All provider calls used deterministic loopback fixtures. No live inference or probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, 327 packages and zero vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 97 unit, integration and architecture tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `CAPTURE_C003102=1 npm run test:e2e -- --max-failures=5` | PASS, 84 passed and 1 opt-in branding capture skipped, in 4.4 minutes. |

The final full browser run used the production build and captured the graph evidence. It covers the existing adaptive interaction, conditional execution and persistence regressions alongside navigation, follow, focus, monitor and save recovery. A previous full run encountered a delayed-save test race and a workspace-loading timeout. The race was corrected and the affected tests passed in isolation and in the final full run. Earlier frame-settings overlay failures were corrected and the group regression passed. A focused minimap click test exposed missing recentering, which was corrected and passed in the final full run. Reduced-motion follow was also exercised in the browser.

[Graph navigation](GRAPH_NAVIGATION.md) records the diagnosis, measured navigation timings, screenshot inventory and future subgraph direction. [Acceptance](ACCEPTANCE.md#c003102-graph-readability) covers manual review. The original owner save error remains unconfirmed. Physical trackpad behavior and live provider quality await owner verification.

## Provider runtime limit correction

**AUTOMATED VERIFICATION PASSED / LIVE REVIEW PENDING.** Node 24.24.0 on macOS. No live inference or probe was performed.

| Command | Actual result |
|---|---|
| `npm run check` | PASS, lint, typecheck and 102 automated tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `npm run test:e2e -- tests/e2e/provider-limits.spec.ts` | PASS, 3 browser tests. |
| Focused production browser rerun on port 4497 | PASS, 3 tests. The default port was occupied by another checkout. |

The initial reload test timed out because it clicked Run before the selected workflow loaded. Waiting for the selected workflow fixed the test. [Runtime diagnosis](RUNTIME_LIMIT_DIAGNOSIS.md) records the observed causes, remaining limits and review steps.

## Intellectual Department active-time correction

| Command | Actual result |
|---|---|
| `npm run check` | PASS, lint, typecheck and 103 automated tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| Focused production browser test on port 4497 | PASS, active-time alert and budget editor. |

The first integration test used a stale revision after binding the provider. Fetching the current revision corrected the test. Verification used local fixtures. No live inference was performed.

## Late Friend amnesia demonstration

| Command | Actual result |
|---|---|
| `npm run check` | PASS, lint, typecheck and 104 automated tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| Focused production browser test on port 4497 | PASS, opposing opinions, wire disabling and rerun. |

The [portable example](../examples/workflows/15-late-friend-amnesia.json) uses four sequential calls and an explicit 1,800-second budget. Loopback fixtures verify request isolation. Live model responses remain unverified.

## Genesis Machine active-time correction

| Command | Actual result |
|---|---|
| `npm run check` | PASS, lint, typecheck and 104 automated tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| Focused production browser test on port 4497 | PASS, Monitor Mode opens Graph and the budget editor after exhaustion. |

The affected saved workflow now has a 3,600-second budget. The general default remains 300 seconds. Verification used local fixtures and no live inference. See [runtime diagnosis](RUNTIME_LIMIT_DIAGNOSIS.md).

## Execution data clearing

| Command | Actual result |
|---|---|
| `npm run check` | PASS, lint, typecheck and 112 automated tests on the staged snapshot. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| Focused production browser test on port 4497 | PASS, cancel, clear and rerun with a loopback fixture. |

No live inference or existing user data deletion was performed. Owner visual acceptance remains pending. See [execution data clearing](EXECUTION_DATA_CLEARING.md).

## C004.4 — Copium Detector

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** Verified on macOS with Node 24.24.0. No live inference or provider probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, zero vulnerabilities reported. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 120 deterministic tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `CAPTURE_C0044=1 npm run test:e2e -- tests/e2e/copium-detector.spec.ts` | PASS, production browser scenario including layout bounds, Operator Dock, profile selection, disconnection, request inspection and comparison. |
| `CAPTURE_C0044_TRACE=1 npm run check` | PASS, actual loopback fixture requests captured. |
| `npm run test:e2e -- --max-failures=5` | 92 passed, 1 optional capture test skipped. |

The initial layout check found overlapping inference and viewer cards. The final layout separates them and passes the bounds check. The [guide](COPIUM_DETECTOR.md) links the [screenshots](images/copium-detector/) and [request trace](images/copium-detector/fixture-trace.json). Live LM Studio quality and owner acceptance remain pending. C003.11 and C004.3 remain deferred.

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

### C005.1 verification

Node 24.24.0. Graph validation passed for all four examples. Lint and typecheck passed. Production build passed with a bundle-size warning. The initial full check found an import boundary, an example exposure omission and a test expectation mismatch. These were corrected and the full check was rerun. Browser regression was started with four workers and had failures during execution. Full browser acceptance and the twelve requested screenshots remain unverified. No live inference was performed.

The corrected `npm run check` passed all 122 tests with zero skips. The production build passed. Browser regression used four workers against the shared test server and reported failures; the default single-worker suite has not been verified.

### C005.1 final verification

**READY FOR OWNER ACCEPTANCE.** macOS, Node 24.24.0. No live inference or provider probe was performed.

| Command | Actual result |
|---|---|
| `npm ci --offline` | PASS, 327 packages installed, zero vulnerabilities reported. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 123 tests. Zero failed or skipped. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `npm run test:e2e -- --workers=1` | PASS, 93 passed, 1 skipped, 0 failed. The skipped branding capture is opt-in. |
| `CAPTURE_C0051=1 npm run test:e2e -- tests/e2e/programmable-conversations.spec.ts --workers=1` | PASS, 1 test, 12 captures and 26 fixture requests. |
| `CAPTURE_C0051_KNOWLEDGE=1 node --import tsx --test tests/integration/conversation-acceptance.test.ts` | PASS, 1 test, fictional private-knowledge request evidence. |
| `npm run test:e2e -- tests/e2e/live-wire.spec.ts tests/e2e/brand-assets.spec.ts --workers=2` | PASS, 7 tests, 0 skipped. The read-only asset test ran alongside the affected live-wire suite. |

The initial four-worker run had 24 failures, 68 passes and 1 opt-in skip. The unmodified baseline passed with one worker, 92 passes and 1 skip. The server creates one temporary SQLite directory for the entire browser suite and shares one execution slot. Four failures explicitly returned `BUSY` from human-interlock and operator tests. Provider-save failures also matched a route guarded by that same slot. Concurrent tests can therefore prevent provider saves and runs from starting. Subsequent UI assertions then saw Ready instead of the expected running, waiting or terminal state.

The other failures reported missing notifications, unexpected request counts or locator timeouts. The logs do not preserve a server response for every failed assertion, so individual causes for those symptoms cannot be established. Their disappearance in the serial baseline supports shared-state interference. There is no measured evidence that CPU saturation caused the timeouts. The full final serial run and the limited parallel recheck passed without changing timeouts or assertions to suppress failures.

Affected baseline tests, identified by file and line

- Explicit BUSY — human-interlock:60, :121 and operator:161, :241.
- Provider-save notification — controlled-amnesia:98, execution-visualization:4 and live-wire:103, :133.
- Run state, counts or notifications — clear-execution-data:6, context-laboratory:6, controlled-amnesia:7, execution-budget:5, graph-navigation:107, intellectual-department:47, knowledge:161, monitor:6, :46.
- Locator timeout or generic unsuccessful response — adaptive-interaction:37, copium-detector:15, expanded-surfaces:29, follow-loop:5, interactive-workspace:35, :90, workspace:68.

The first check in the restricted sandbox failed to bind loopback ports with EPERM. The same deterministic suite passed with loopback permission. This was an environment restriction.

Visual review covered all [12 captures](images/c0051/) at 1280×800 and 1920×1080. The review led to compact graph frames, a wider composer, correct participant status after a selective turn, and an explicit stop-condition message. Request inspection shows the actual recorded request. The [26-request trace](images/c0051/fixture-requests.json) covers all four templates and disconnected memory. The [private-knowledge trace](images/c0051/fixture-knowledge-requests.json) uses a fictional sentinel and shows it only on the connected participant.

No unresolved automated failures remain. Live LM Studio compatibility, response quality and physical trackpad behavior await owner acceptance. C005.2 remains deferred.

## C005.1.1 — Conversation UX polish

**Implemented / owner acceptance pending.** The presentation uses recorded events and attempts, the frozen run graph and the existing durable interaction. No live inference or provider probe was performed.

| Gate | Actual result |
|---|---|
| `npm ci --offline` | PASS, 327 packages, zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 126 deterministic unit, integration and architecture tests on Node 24.24.0. |
| `npm run build` | PASS. Existing Vite chunk-size warning remains. |
| Focused production browser tests | PASS, conversation polish and private/stopped/failed state coverage. |
| `npm run test:e2e -- --max-failures=1` | PASS, 95 passed and 1 opt-in branding capture skipped, using one worker. |
| Documentation link check | PASS, zero missing relative paths in the seven affected guides. |

The initial sandbox integration run could not listen on loopback and passed with local listener permission. An initial browser check attempted keyboard submission before the UI returned to the human-wait state. The test now waits for the visible Send action. A full rerun exposed a temporary profile left by the new privacy test, which made a later Knowledge selector ambiguous. The test now removes its profile. The focused pair and the full suite passed after that correction.

[Recording evidence](WORKFLOW_DEMOS.md#c00511-conversation-recording) uses deterministic loopback responses. The desktop and laptop captures were visually inspected against the supplied MultiChat reference. The [manual acceptance procedure](ACCEPTANCE.md#c00511-conversation-ux-polish) remains for owner review. Split view is deferred. Drafts and selected sessions are retained while the editor is open.

## C005.3 — Usability Acceptance & First-run Experience

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** Verified on macOS with Node 24.24.0. No live inference or provider probe was performed.

| Gate | Actual result |
|---|---|
| `npm ci --offline` | PASS, zero vulnerabilities reported. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 131 deterministic tests. |
| `npm run build` | PASS, existing Vite chunk-size warning remains. |
| `CAPTURE_C0053=1 npm run test:e2e -- tests/e2e/first-run.spec.ts --workers=1` | PASS, 2 tests and desktop/laptop captures. |
| `npm run test:e2e -- --workers=1 --max-failures=5` | PASS, 104 passed, 1 opt-in branding capture skipped. |

The initial restricted check could not bind loopback listeners and passed with local listener permission. An early browser run assumed the shared workspace had no configured provider. The test now creates a fresh example before checking readiness. The final serial suite passed.

The [usability report](C005_3_USABILITY.md) records developer observations, [before and after captures](images/c0053/), limitations and the Circuit Assistant recommendation. The [owner walkthrough](ACCEPTANCE.md#c0053--first-run-owner-walkthrough) remains pending. Automated checks and fixture walkthroughs do not establish human usability acceptance. Stop before C006.

## C005.3.1 — owner acceptance pending

Clean installation with Node 24 and `npm ci --offline` succeeded. npm reported unapproved install scripts for esbuild and fsevents. No external provider was used.

- `npm run check` passed lint, typecheck and 132 unit, integration and architecture tests.
- `npm run build` passed. Vite reported the existing large-chunk warning.
- `npm run test:e2e -- --workers=1` passed 107 tests. One optional recording capture was skipped.
- Local comparison captures cover 1280 × 800, 1440 × 900 and 1920 × 1080 with a 360 pixel panel. The capture script counted 14 rendered form controls before and 2 after with advanced groups closed. The count includes controls clipped by the panel.

An earlier browser run exposed outdated navigation assumptions and missing profile runtime limits in the evidence view. The navigation tests now use the shared panel explicitly and the evidence view includes the recorded profile limits. The final full run passed.

See the [review report](C005_3_1_PLAN.md) for screenshots, acceptance coverage, the HTTP 400 evidence limit and the manual review. Independent usability acceptance and live provider review remain pending. C006 has not started.

## C005.3.2 — Right Panel UX

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** See the [review](C005_3_2_REVIEW.md) for changed actions, production captures and manual acceptance.

- `npm ci --offline` passed in an isolated checkout with Node 24. npm warned about esbuild and fsevents install scripts.
- `npm run check` passed on the isolated C005.3.2 snapshot, including 132 unit, integration and architecture tests.
- `npm run build` passed with the existing Vite large-chunk warning.
- The serial production browser run reported 105 passed, 3 failed and 1 opt-in capture skipped. The failures exposed an ambiguous alert selector, a drag target covered by the panel and missing recorded provider limits in the evidence view.
- After correction, the 10-test targeted production run passed 9 tests and timed out on the covered drag target. The target was moved into the visible canvas and the knowledge test then passed in a separate run. A second full serial run has not been performed.
- Production captures cover selection changes, inline editing, panel sizing and closing, Node Focus, connection actions, failure evidence and human drafts using local fixtures.

Independent owner acceptance remains pending. C006.1 is outside this slice.

## C006.1 — Workflow Library and Project Management

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** See the [review](C006_1_REVIEW.md) for the user path, matched captures, measurements and manual acceptance.

- Node 24.24.0 and `npm ci --offline` succeeded in an isolated checkout. npm warned about esbuild and fsevents install scripts.
- `npm run check` passed 136 tests. `npm run build` passed with the existing Vite large-chunk warning.
- The production browser run passed 110 tests. One opt-in recording capture was skipped. Tests used local fixtures and isolated databases.
- The 100-project list response decreased from 223,164 to 64,207 bytes in the measured fixture. Timing results and limitations are in the review.

The implementation checkpoint is `3310c09`. C006.2 has not started.

## Node properties P1

**Implemented · owner acceptance pending.** See the [P1 review](NODE_PROPERTIES_P1_REVIEW.md).

- Clean isolated installation with Node 24.24.0 and `npm ci --offline` passed. npm reported unapproved esbuild and fsevents install scripts.
- `npm run check` passed lint, typecheck and 140 unit, integration and architecture tests.
- `npm run build` passed with the existing Vite large-chunk warning.
- The initial full browser run passed 111 tests, failed one and skipped one opt-in capture. The failing test selected a text match instead of the disclosure summary. The selector was corrected and the focused operator and P1 run passed 9 tests.
- The final production browser run `npm run test:e2e -- --workers=1 --max-failures=5` passed 114 tests and skipped one opt-in branding capture. The final focused P1 run passed 2 tests and captured the production images.
- A capture attempt encountered a canvas target covered by the navigation rail. The test now fits the canvas before selecting the result. A final lint pass also removed an unused test variable. All final gates passed. No live inference or provider probe was performed.

## C006.2 — Visual Template Gallery and Core Workflows

Node 24.24.0 clean offline install, lint, typecheck, 138 unit/integration/architecture tests and production build passed. The clean production Playwright run passed 112 tests with one opt-in recording test skipped. The test server used port 4500 in a temporary copy because 4399 was occupied. Build retains the Vite large-chunk warning. No live inference was performed. Owner visual acceptance and hardware trackpad review remain pending. See [C006.2 review](C006_2_REVIEW.md).

## C006.2.1 — Visual Template Gallery Polish

Node 24.24.0 `npm run check` passed 138 tests and the production build passed with the existing Vite chunk warning. Production Playwright passed 121 tests with one opt-in recording test skipped. Matched production captures and visual review are in [C006.2 review](C006_2_REVIEW.md). No live inference was performed. Owner visual acceptance remains pending.

## C006.2.2 — Template Catalog & Use Cases

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** See the [catalog review](C006_2_2_REVIEW.md) and [full audit](C006_2_2_CATALOG_AUDIT.md).

| Command | Actual result |
| --- | --- |
| `npm ci --offline --no-audit --no-fund` | PASS, 327 packages on Node 24.24.0. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | PASS, lint, typecheck and 139 unit, integration and architecture tests. |
| `npm run build` | PASS, existing Vite chunk-size warning. |
| `npm run test:e2e` | PASS, 123 production browser tests and 1 opt-in recording capture skipped. The isolated copy used port 4500. |
| `node scripts/capture-c00622.mjs after --create` | PASS, production captures at 1280 × 800 and 1920 × 1080 with explicit creation in an isolated database. |

An earlier browser run exposed a toast covering the template action. The detail dialog now uses the document-level portal and reports creation failures inline. The final full run passed. No live inference or provider probe was performed. C006.3 remains unstarted.

## C006.3 — Settings Architecture & Preferences

Implemented for owner review. Node 24.24.0 clean offline install, lint, typecheck, 143 deterministic tests and production build passed in the isolated implementation commit. The working tree passed 145 tests and 129 production browser tests with one opt-in capture skipped. A production restart test passed. The first browser run exposed a duplicate status role, corrected before the final run. See the [Settings guide](SETTINGS.md) and [review](C006_3_REVIEW.md) for evidence and limitations. No live inference, push or release was performed.

## C006.3.1 — Settings UI Polish

Implemented for owner review. Node 24 clean offline installation, checks and build passed. The working tree passed 145 deterministic tests and 130 production browser tests, with one opt-in capture skipped. See the [visual comparison](C006_3_1_SETTINGS_REVIEW.md) for production captures and verification.

## C006.4 — Models & Providers Experience

Implemented for owner review. Node 24 clean offline installation, checks and build passed with 144 tests. The final clean production browser run passed 129 tests with one opt-in capture skipped. See [the acceptance report](C006_4_REVIEW.md) for evidence and limitations. No live external inference was performed.

## C007.2 — Context Usage

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** See [Context Usage](CONTEXT_USAGE.md) and [review](C007_2_REVIEW.md). No external inference was used.

| Gate | Actual result |
| --- | --- |
| Node 24.24.0 clean offline install | PASS, 327 packages. npm warned about esbuild and fsevents install scripts. |
| Clean checkpoint `npm run check` | PASS, lint, typecheck and 151 tests. |
| Clean checkpoint `npm run build` | PASS, existing Vite chunk-size warning. |
| Working tree `npm run check` | PASS, 153 tests including pre-existing workspace changes. |
| Working tree production browser regression | PASS, 134 passed and 1 opt-in capture skipped. |
| Clean checkpoint focused production browser | PASS, Context Usage and recorded evidence tests. The unrelated contextual-panel test fails on the original HEAD as well, because its Task Text field is collapsed. Existing uncommitted workspace changes resolve it. |

Local production captures are under `.data/c007-2/`. The initial browser run exposed a fixture profile left behind and an outdated request assertion. Both were corrected before the final passing working-tree run. C007.3–5 remain unstarted.

## C007.2.1 — Context Measurement Accuracy & UX

**IMPLEMENTED / OWNER ACCEPTANCE PENDING.** See [audit and verification](C007_2_1_REVIEW.md). No live provider was called.

| Gate | Actual result |
| --- | --- |
| Node 24.24.0 `npm run check` | PASS, 157 tests in the working tree. |
| Clean checkpoint offline install and checks | PASS, 155 tests and production build. |
| Production browser regression | PASS, 134 passed and 1 opt-in capture skipped in the working tree. |
| Final build and focused browser checks | PASS, 2 tests in both the working tree and clean checkpoint. |

The full browser regression preceded a final draft-preview label correction. The final focused checks cover that build. The Vite chunk-size warning remains. C007.3 is unstarted.

## CW.1 — Chat Workspace

Implemented for owner review. Node 24.24.0 `npm run check` passed lint, typecheck and 158 deterministic tests. `npm run build` passed with the existing Vite chunk-size warning. Production browser regression results are recorded in [CW.1 review](CW_1_REVIEW.md). No external inference was used. CW.2–6 remain unstarted.

## CW.1.1 — Chat Generation and Context Visibility

Implemented for owner review. Node 24.24.0 `npm run check` passed 158 tests in the working tree and 156 in the isolated checkpoint. Production build and two focused Chat Reconstructed browser checks passed with local fixtures. See [CW.1.1 review](CW_1_1_REVIEW.md). No external inference was used. CW.2 remains unstarted.

## CW.1.2 — Chat Workspace UX and Context Control

Implemented for owner review. Node 24.24.0 `npm run check` passed 159 working-tree tests and 157 isolated checkpoint tests. The production build and three focused chat browser checks passed with local fixtures. See [CW.1.2 review](CW_1_2_REVIEW.md). CW.2 remains unstarted.

## Chat context and model settings follow-up

Implemented for owner review. Node 24.24.0 `npm run check` passed 159 working-tree tests and 157 isolated checkpoint tests. The production build passed with the existing chunk-size warning. Five focused production browser scenarios passed with loopback fixtures. See [the follow-up guide](CW_CHAT_CONTEXT_FOLLOWUP.md). Live provider compatibility remains unverified.

## Responsive chat context panel

The context panel now uses a flexible desktop column and a narrow-screen drawer. Long model names and request previews fit the panel width. Expanded content may scroll vertically in short windows. The isolated checkpoint passed `npm run check` (157 tests), `npm run build` (existing chunk-size warning), and three focused production browser tests. The responsive test covered six viewport sizes with a long model name. No external inference was used.

## Reasoning visibility after Stop

The current chat view retains received provider reasoning after Stop, including before response text arrives. An expanded section stays open. Reasoning remains transient and is excluded from subsequent requests and persisted history. The isolated checkpoint passed `npm run check` (157 tests), `npm run build` (existing chunk-size warning), and two focused production browser tests with a local fixture. No external inference was used.

## CW.2 — Chat Branching & Context Transfer

Implemented for owner acceptance. See [CW.2 review](CW_2_REVIEW.md) for usage, local captures, fixture request evidence and manual acceptance. No external inference, push or release was performed.

Node 24.24.0 clean checkpoint verification passed offline `npm ci --offline --no-audit --no-fund`, `npm run check` (158 tests), and `npm run build` (existing Vite chunk-size warning). The full production browser suite recorded 136 passed, 2 failed and 1 opt-in capture skipped. The failures were a reused provider profile and a collapsed inspector field in test setup. After correcting those tests, `npm run test:e2e -- tests/e2e/right-panel.spec.ts tests/e2e/execution-visualization.spec.ts --workers=1` passed all 3 tests against the production build. The full suite was not rerun after these test-only corrections.

## CW.2.1 — Branching UX Polish

Implemented for owner review. See [CW.2.1 review](CW_2_1_REVIEW.md) for the manual procedure and local evidence.

The isolated checkpoint passed offline installation, `npm run check` with 158 tests, and `npm run build` with the existing Vite chunk-size warning. Three focused production browser tests passed with loopback fixtures, covering the 56-message scenario, CW.2 and edit/regenerate behavior. The working tree passed 160 tests including unrelated pending work. No full browser regression was run for this slice.

## Platform workspace UX

The vertical sidebar remains available in the graph and chat workspaces. Workflows opens the single pipeline library. See [Platform workspace](PLATFORM_WORKSPACE_UX.md) for action semantics and verification results. Owner review remains pending.

## Conversation Viewer UX

See [Conversation Viewer UX](CONVERSATION_VIEWER_UX.md) for the reading surface, manual acceptance and local verification.

## Chat Workspace — Branching and Context Transfer

Implemented for owner review. See the [usage and acceptance report](CW_BRANCHING_CONTEXT_TRANSFER.md). Verification uses local fixtures only. Final command results are recorded in the report.

## Chat Workspace integration acceptance

See [integration acceptance](SMYS_INTEGRATION_ACCEPTANCE.md) for the combined streaming, branching and transfer review. Existing node-property changes remain separate. The focused checks passed. The full browser comparison had 45 passed, 112 failed and 1 skipped, with no passing baseline test regressing.

## CW.3 Markdown artifacts

Implemented for owner review. See [the acceptance report](CW_3_REVIEW.md) and [usage guide](MARKDOWN_ARTIFACTS.md). Node 24 production build passed. Focused Markdown browser scenarios and seven conversation regression tests passed. The full browser run was interrupted after two failures reproduced on the original commit, 17 passes and one skip. The CW.1 baseline comparison timed out. Final `npm run check` results are recorded below.

- Final Node 24 `npm run check` passed lint, typecheck and 165 tests. `npm run build` passed with the existing large-chunk warning.
- An isolated `npm ci --offline --no-audit --no-fund` passed with 327 packages and install-script warnings.
- The isolated staged CW.3 snapshot passed clean offline install, `npm run check` with 163 tests, production build and both targeted browser scenarios.

## CW.3 acceptance audit

See [CW.3 audit](CW_3_REVIEW.md#acceptance-audit-after-cd1c5a1). The working tree passed 165 tests, the production build and three focused CW.3 browser tests. The full browser run reached 17 passes, two baseline failures and one skip before the global timeout. The remaining 143 tests did not run. Stale document pins now fail with 409 during planning and launch.

## CW.3 Document Workspace

Implemented for owner review. The [workspace guide](CW_3_DOCUMENT_WORKSPACE.md) records storage decisions, manual acceptance and limitations. Node 24 `npm run check` passed 167 tests and the production build passed with the existing chunk warning. Eight focused production browser tests passed. The full browser suite and owner acceptance remain pending. No external inference was used.

## C008.1 Web research

Node 24.24.0: `npm run check` passed lint, typecheck and 173 tests. `npm run build` passed with the existing large-chunk warning. `CAPTURE_C008=1 npm run test:e2e -- tests/e2e/research.spec.ts --workers=1` passed with local search and model fixtures. The recording remains in ignored local development evidence.

The first browser attempts exposed template-gallery pointer overlap and duplicate viewer entries. Both were corrected before the final pass. Live Brave access, live inference, YouTube transcripts and full-suite browser regression were not tested. See [Web research](WEB_RESEARCH.md) for limitations and acceptance steps.

The isolated proposed checkpoint also passed `npm run check` with 171 tests, production build and the focused browser scenario. The working tree includes two additional pre-existing user tests.

## C008.1 First Real Run UX

The local browser fixture covers missing and rejected keys, rate limiting, network failure, explicit authorization and successful source inspection. See [Web research](WEB_RESEARCH.md) for reproduction. Live Brave and external inference remain untested.

Final verification passed `npm run check` with 175 tests, `npm run build` with the existing large-chunk warning, and both focused research browser tests. The browser uses local fixtures throughout.

The isolated checkpoint also passed 173 tests, production build and both focused browser scenarios.

## Graph-driven chat workspace

Implemented for owner review. The [architecture audit and acceptance guide](GRAPH_DRIVEN_CHAT.md)
documents the Send path, explicit search branch, compatibility and local verification.
No live search or inference was performed.

## C008.1 live search diagnostics

Node 24.24.0: an isolated `npm ci --offline --no-audit --no-fund` passed with install-script warnings. `npm run check` passed lint, typecheck and 192 tests. `npm run build` passed with the existing large-chunk warning. The focused production browser run of `model-research.spec.ts` and `research.spec.ts` passed three tests using fixtures.

See [live diagnostics](C008_1_SEARCH_DIAGNOSTICS.md) for the authorized local model and search results, evidence and limitations. Owner acceptance remains open.

## C008.1 final live acceptance

The Node 24 gateway successfully read public pages and a live LM Studio dialogue read the second source. Reddit and independent discussion retrieval remain limited by the configured search engines. See [the live acceptance report](C008_1_FINAL_LIVE_ACCEPTANCE.md).

An isolated offline clean install passed with install-script warnings. `npm run check` passed lint, typecheck and 195 tests. The production build passed with the existing large-chunk warning. Focused production browser checks cover the research viewer and model-driven workflow.
