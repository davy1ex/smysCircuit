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
