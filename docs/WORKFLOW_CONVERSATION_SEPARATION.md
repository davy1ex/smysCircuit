# Workflow and conversation separation

## Scope and plan

Separate conventional chat identity and history from graph definitions. Keep the existing graph registry, executor, interaction lifecycle and chat UI. Use SQLite transactions and immutable graph revisions. Conversation creation and branching never copy a workflow. Ordinary graph runs remain supported.

1. Add revision storage, conversations and run associations. Migrate CW.2 data in one transaction, retaining legacy IDs and historical evidence.
2. Resolve chat turns against the conversation's pinned graph revision and its own history. Allow independent conversations to run concurrently, retaining one active run per conversation and the existing exclusive slot for ordinary graph runs.
3. Reuse chat screens and expose an explicit move to the latest graph revision. Keep transfer and return review explicit.
4. Verify with isolated SQLite migration copies, loopback fixtures, regression checks, production build and browser scenarios.

## Version and migration policy

New conversations pin the current graph revision. Saving a graph creates a new revision. Existing conversations keep their graph until the operator explicitly adopts the latest revision. Conversation provider choices are stored locally and resolved at each run, with the existing authorization checks. An active run always keeps its snapshot.

Legacy conversation IDs remain usable. A generated workflow is removed only when its recorded branch or transfer origin resolves to a retained graph, its revision is one, its graph matches that origin after excluding the chat name and initial history, its provider bindings match, and it has no ordinary runs or pins. Unproven copies remain workflows. Historical run IDs, snapshots, events and artifact references are retained. The migration is transactional and marked with a schema version.

## Limits

Conversation history is retained independently of durable knowledge. No projects, file memory, new sidebar or automatic inference are introduced. A graph change that no longer has the conventional chat topology cannot be adopted by a chat.

## Storage before and after

Before this change, the chat library treated every conventional workflow as a chat. Creating a branch or transfer inserted another `workflows` row. Its workflow ID doubled as the chat ID. Runs referenced that workflow ID. CW.2 stored the seed, parent and origins in `chat_workspace` and reviewed returns in `chat_returns`. Execution events used the pair `(run_id, seq)`. Conversation messages had their own event IDs inside the recorded state.

The current schema uses the following relationships.

| Resource | Storage and relationship |
|---|---|
| Workflow | `workflows.id` identifies the editable graph. `workflow_versions` stores immutable definitions by workflow ID and revision. |
| Conversation | `conversations.id` identifies the conversation. Its workflow ID and revision reference a saved graph version. The seed, parent, origins, privacy flag and viewport belong to the conversation. |
| Branch | A conversation with a parent conversation ID, source run ID where available, and message event ID. The seed contains the prefix through that message. |
| Run | `runs.id` identifies execution. `runs.workflow_id` identifies the graph and `conversation_runs` associates chat runs with a conversation. Ordinary runs have no conversation association. |
| Events and artifacts | `events` and `artifacts` retain their run references. Message source references retain artifact, node and attempt IDs. |
| Return | `conversation_returns` stores the reviewed text, source references and parent run anchor. Confirmation remains explicit. |
| Memory | Existing explicit memory and knowledge sources remain separate from conversation history. |
| Provider selection | `conversation_bindings` stores per-conversation choices. A branch starts with its source choices and can change them independently. |

Example IDs below are illustrative.

```text
Before
workflow W1 → chat W1 → run R1 → message E1
workflow W2 → branch W2 → run R2
W2 parent → W1 / E1

After
workflow W1 / revision 3
  conversation C1 → W1 / 3 → run R1 → message E1
  conversation C2 → W1 / 3 → run R2
  conversation C3 → W1 / 3
C2 parent → C1 / R1 / E1
legacy alias W2 → C2
historical R2 retains its original workflow ID and snapshot
```

Historical runs retain their original workflow IDs and snapshots. The association table resolves their conversation ownership. Legacy chat IDs resolve through `conversation_aliases`. An unproven or independently edited graph remains in the workflow library.

## Version behavior and usage

Open **Chats**, choose a workflow and select **New chat**. Branch and transfer from a message menu as before. Return opens an editable review and adds the result only after confirmation.

Saving a graph creates a new revision. Existing conversations keep their pinned revision. In **Chats**, select **Use vN** to adopt the latest compatible revision. Saving graph edits from a conversation advances that conversation when its revision is current. Other conversations remain pinned. Provider choices made in a conversation stay local to it. An in-flight run continues with its captured snapshot.

The compatibility conversation created when an older workflow-based client creates a conventional graph follows setup edits until its first turn. Migrated conversations and explicitly created chats remain pinned. Provider profiles and the application default remain locally managed settings. A missing explicit provider binding can use the current application default.

One conversation can have one active turn. Different conversations can execute concurrently. Ordinary workflow runs retain the exclusive workspace slot and cannot start while conversations are active. A waiting human interaction remains durable across restart.

## Migration and verification

Migration 17 creates the conversation tables and graph versions in a transaction. It retains IDs, run snapshots, events, artifacts, return text and source references. It removes a generated graph only when the recorded origin resolves without a cycle, the graph matches its source apart from name, viewport and initial history, the revision is one, provider bindings match, and there are no ordinary runs or pins. Migration 18 adds the setup compatibility flag to earlier installations. Both migrations can be reopened safely.

A SQLite backup of the local database was tested in a temporary directory with its matching vault key. The first observed backup had 39 workflows, 48 runs, 19,010 events and 604 artifacts. Migration produced 37 workflows, 5 conversations and 9 conversation-run links. All 48 runs, 19,010 events and 604 artifacts remained. Reopening produced the same counts, `foreign_key_check` returned no rows and `integrity_check` returned `ok`.

During the work, a later read-only inspection found migration 17 already applied to the live database, with 37 workflows, 49 runs, 19,140 events and 609 artifacts. The live server may have restarted while source files changed. No command directly wrote to the live database. A second backup of that state reopened twice with unchanged counts and passed both integrity checks. The two removed graphs had recorded branch origins. Unproven graphs were retained.

Automated coverage includes a synthetic legacy database with a reviewed return, a modified graph, an ordinary run and cyclic provenance. The conversation integration test checks three chats, two branches, concurrent requests, restart, Stop, retry, edit and revision adoption. Existing CW.2 tests cover reviewed transfer and return.

Run `npm run check`, `npm run build` and `npm run test:e2e -- tests/e2e/chat-*.spec.ts tests/e2e/conversation-separation.spec.ts --workers=1` with Node 24. Tests use loopback fixtures and temporary databases.

For manual review, open two chats on the same workflow, send distinct messages and branch one. Edit the graph and verify the older chats keep their revision. Adopt the new revision from **Chats**, then restart and inspect both histories. Back up the stopped data directory and vault key before opening an existing installation with the new version.

## Limits

Graph topology must still match the supported conventional chat for chat operations. Graphs with changed topology remain usable as ordinary workflows. Provenance cannot establish that an arbitrary similarly named graph is disposable. The migration deliberately retains those graphs. Live provider inference was not used for verification.

## Verification results

| Command | Result |
|---|---|
| `npm ci --offline` in an isolated manifest copy | Passed with 327 packages and zero reported vulnerabilities. npm warned about esbuild and fsevents install scripts. |
| `npm run check` | Passed lint, typecheck and 162 tests. |
| `npm run build` | Passed. Vite reported the existing large-chunk warning. |
| `npm run test:e2e -- tests/e2e/chat-*.spec.ts tests/e2e/conversation-separation.spec.ts --workers=1 --max-failures=1` | Passed all 9 scenarios. |
| Final build and focused browser rerun | Passed 2 scenarios after the migration compatibility update. |

The full browser regression suite outside the chat scenarios was not run. Earlier browser attempts exposed selection and Stop regressions that were corrected before the successful runs.
