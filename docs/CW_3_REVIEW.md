# CW.3 acceptance report

## Delivered

Local Markdown documents can be saved from a message or selected passage, edited, attached to another conversation at a specific version, compared, restored and updated through explicit review. The original conversation and prior versions remain available. Branches copy current document pins. Selective transfers do not copy pins.

SQLite stores documents in `markdown_artifacts` and immutable versions in `markdown_versions`. A transaction checks the expected revision and advances the current pointer. Restoring creates a new revision. `conversation_markdown` stores conversation pins. Execution artifacts and snapshots remain unchanged.

The registered Markdown Artifact Version node reads a specific revision. Prepare Markdown Proposal produces inert structured data. Node Focus opens the same review surface for explicit application. See [the guide](MARKDOWN_ARTIFACTS.md) and [the portable example](../examples/workflows/markdown-artifact-review.json).

## Verification

- Node 24, `npm run check` and `npm run build` are recorded in [Status](STATUS.md).
- Production Playwright tests `markdown-artifacts.spec.ts` and `markdown-artifact-graph.spec.ts` passed. The first records creation, attachment, discard, application, history and restart. The second runs the ordinary graph, opens Markdown Viewer and applies an edited proposal.
- Seven focused conversation regression tests passed, including branching, side chat, reviewed return, selective transfer, navigation and context.
- The full browser run was interrupted after 17 passes, two failures and one skipped test. Both branding failures also occurred on the isolated original commit, where the tests searched for the obsolete “Search workflows” label. The interrupted CW.1 test encountered the template gallery behind the editor. Its isolated baseline run reached the 25-second global timeout, so that comparison remains incomplete. The remaining 140 tests did not run.
- Local recording and the actual fixture request bodies are in ignored `.data/cw3/outline-versioning.webm` and `.data/cw3/fixture-requests.json`. The second request contains the pinned outline in `additionalContext` with its document ID, revision and hash. No external inference was used.

## Review

Use Node 24, run `npm ci`, `npm run build` and `npm start`. Follow [the manual acceptance guide](MARKDOWN_ARTIFACTS.md). The graph example requires replacing its placeholder ID with a local document ID.

The diff displays a changed block between common prefix and suffix. Proposals replace full documents. There is no automatic merge or external file synchronization. Owner acceptance remains pending. CW.4 has not started.

The isolated staged snapshot also passed `npm ci --offline`, lint, typecheck, 163 tests, production build and both CW.3 browser scenarios. The working tree includes two additional pre-existing user tests.

## Acceptance audit after cd1c5a1

The audit used temporary SQLite directories and loopback fixtures. No live inference was used. The following results supersede the earlier verification summary for the current working tree.

| Scenario | Confirmed evidence |
| --- | --- |
| A | Production browser saved a full response with a title and edited Markdown, saved a selected passage separately, restarted the server and reopened version 1. |
| B | A second conversation attached v1. The fixture request contained the document text, ID, revision and content hash in `additionalContext`. |
| C | The browser reviewed a diff, discarded it and applied the proposal. Stop and a fixture HTTP error left the document's version count unchanged. |
| D | Two browser tabs pinned v1. One created v2. The other sent v1, and the first explicitly attached v2 before sending it. Two editors then produced a conflict. The rejected draft remained visible. Restart and restore retained versions 1–3 and created v4. |
| E | The production browser opened the ordinary graph from `examples/workflows/markdown-artifact-review.json` with a local ID substituted. Run read v1 into Markdown Viewer and produced a proposal. Node Focus reviewed an edited proposal and Apply changes created v2. No Conversation Viewer or model was used. |
| F | Focused browser tests passed branching, selected transfer, side chat, reviewed return, Stop, conversation navigation and restart. |

The storage check opened a temporary database and queried `markdown_versions` directly. Both original and revised content were present. The database is the source of truth. See [physical files](MARKDOWN_ARTIFACTS.md#physical-files-and-concurrent-tabs).

### Defect corrected

A stale tab could previously submit a document version after another tab detached or replaced its pin. The server now checks the pin at plan and run preparation. The integration test verifies a 409 both for a stale plan and for starting a previously approved plan after detachment, with no additional fixture call. Restore errors also remain visible after reloading the document.

### Verification

- `npm run check` passed lint, typecheck and 165 tests. Production build passed with the existing bundle-size warning.
- Three CW.3 browser tests passed. A focused run of 12 CW.3 and conversation regression tests passed.
- The full browser run used `--workers=1 --max-failures=3 --timeout=8000 --global-timeout=110000`. It ended with 17 passed, 2 failed, 1 skipped and 143 not run. The global timeout interrupted the CW.1 test and teardown.
- Both `branding-shell.spec.ts` failures, at lines 46 and 79, waited for `Search workflows`. The current UI labels the field `Search workspace`. The same two tests failed on original commit `07e6d67` with the same 8-second timeout.
- A separate 20-second CW.1 test run timed out on both the current snapshot and original commit. Both snapshots showed the template gallery open. The earlier full-run trace showed the editor intercepting the gallery click. This test remains unverified beyond that point.

### Unverified and absent

The 143 remaining full-suite tests were not run in that pass. Physical trackpad behavior and owner visual acceptance remain unverified. External file synchronization and direct document `.md` import/export are absent. Manual copy and paste is available. The source-run control displays run metadata; it does not open the full historical run in the graph editor. No automatic merge is provided.
