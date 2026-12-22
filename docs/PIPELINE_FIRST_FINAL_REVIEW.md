# Pipeline-first final review

## Scope

Stage 8 reviews stages 3–7 at baseline `7d34883`. The owner accepted PF-007 and approved this review. This checkpoint changes documentation and isolates a browser test fixture. It changes no application behavior. Owner acceptance of PF-008 remains pending.

## Architecture findings

The following findings are based on code inspection. The linked tests exercise the boundaries with deterministic data and local providers. See [Status](STATUS.md) for the actual verification results.

| Boundary | Implementation and evidence |
|---|---|
| Pipeline | A [workflow definition](../packages/contracts/src/index.ts) carries versioned nodes, typed wires and bounded loops. [Graph validation](../apps/server/src/modules/workflows/domain/graph.ts) and the [registry](../packages/components/src/index.ts) determine executable behavior. [Circuit tests](../tests/integration/circuit.test.ts) exercise ordinary graphs, custom components, immutable inputs and portable imports without a Conversation view. |
| Conversation | [Preparation](../apps/server/src/modules/execution/application/conversation-preparation.ts) applies [continuation](../apps/server/src/modules/execution/application/conversation-continuation.ts) before [workspace preparation](../apps/server/src/modules/chat-workspace/service.ts). Identity, pinned revision, local bindings and selected history belong to the conversation. [Preparation tests](../tests/integration/conversation-preparation.test.ts) verify binding changes invalidate plans and saved graphs stay unchanged. [Separation tests](../tests/integration/conversation-separation.test.ts) exercise concurrent conversations, branches, revision adoption, cancellation and restart. |
| Run | The [composition root](../apps/server/src/app/server.ts) constructs one [Engine](../apps/server/src/modules/execution/application/engine.ts). It validates, plans, authorizes, stores snapshots and dispatches through the registry. [Server policy](../apps/server/src/modules/execution/application/run-policy.ts) validates effective loop limits and admission. Ordinary runs are exclusive; verified conversation keys allow distinct chats to overlap. Nodes within a run remain sequential. [Policy tests](../tests/integration/run-policy-characterization.test.ts) reject client policy and foreign identity. |
| View | The [Workbench](../apps/web/src/pages/workbench/editor.tsx) owns shared execution state and start/stop/response handlers. [Conversation actions](../apps/web/src/features/node-focus/conversation-actions.ts) submit explicit scopes through that path. [View tests](../tests/e2e/pipeline-view-actions.spec.ts) cover canvas Run, human approval, inert opening, cancelled consent and draft recovery. |
| Sources | [Selection helpers](../packages/contracts/src/knowledge-selection.ts) and [research selection](../packages/contracts/src/research-selection.ts) map explicit choices into registered nodes or a cloned turn graph. [Source parity tests](../tests/integration/source-selection.test.ts) compare context, provenance, hashes and privacy across ordinary and chat paths. [Document tests](../tests/integration/markdown-artifacts.test.ts) verify revision pins and stale rejection. |

The saved definition remains separate from the prepared graph and persisted run snapshot. [Run graph reads](../apps/server/src/app/server.ts) return the recorded snapshot. [Snapshot reconstruction](../packages/contracts/src/chat-snapshots.ts) checks historical temporary additions, and the [legacy facade](../packages/contracts/src/conventional-chat.ts) retains existing imports. [Graph contract tests](../tests/unit/conversation-graph-contract.test.ts) cover renamed search branches, altered wires, legacy additions and immutable inputs. [Migration tests](../tests/integration/conversation-migration.test.ts) check repeated migration, aliases, foreign keys and unchanged snapshot contents.

## Compatibility and lifecycle

- [Conversation repository](../apps/server/src/modules/chat-workspace/repository.ts) stores independent identities, revision pins and bindings. Adoption applies to future turns. [Branch tests](../tests/integration/chat-branching.test.ts) cover selected transfer and reviewed return.
- The [executor](../apps/server/src/modules/execution/application/engine.ts) recomputes plans at start, checks the plan hash and call ceiling, and separately requires web and private-transfer approval. Private input to web search is rejected at execution. [Research tests](../tests/integration/research.test.ts), [model research tests](../tests/integration/model-research.test.ts) and [source tests](../tests/integration/source-selection.test.ts) cover consent, disabled paths, bounded selection and source evidence.
- Waiting Human Interlocks retain their admission slot. [Interlock restart](../tests/integration/interlock-restart.test.ts) uses a real local server restart and checks single continuation from the frozen snapshot without repeating upstream inference. [Interlock tests](../tests/integration/interlock.test.ts) cover single-use actions. Active work interrupted by shutdown is not automatically replayed. [Cancellation tests](../tests/integration/feedback-stop.test.ts) cover bounded and pure-loop stopping.
- [Browser history and stop](../tests/e2e/chat-stop-reasoning.spec.ts), [branching](../tests/e2e/chat-branching.spec.ts), [human states](../tests/e2e/conversation-states.spec.ts) and [document workspace](../tests/e2e/document-workspace.spec.ts) exercise the production UI with local fixtures.

## Regression investigation

The earlier Genesis 40% failure reported the first card as hidden while its element existed. [React Flow](../apps/web/src/pages/workbench/editor.tsx) receives node sizes through styles. Its node wrapper uses hidden visibility until dimensions are available. The [layout test](../tests/e2e/layout-regression.spec.ts) waits for visibility before checking geometry. The historical error does not establish whether measurement or another ancestor caused the timeout. Ten focused repetitions in this review passed without changing the layout or assertion. The full run results are recorded in [Status](STATUS.md). If it recurs, capture computed visibility, bounds and measurement state at failure before choosing a correction.

The first full review run failed the external destination trust test. The test edited the automatically selected profile and assumed it was creating a new one. A preselected trusted profile with the same endpoint reproduces the enabled Save button in three isolated diagnostic runs. The test now explicitly selects New profile in an isolated server with that precondition. Five focused repetitions passed. The original failing selection was not captured, so its exact identity is unknown. The trust assertions remain active.

## Limits

Conversation eligibility still depends on recognized topology and reserved node IDs. The shared run scope and server adapter retain compatibility with legacy chat fields and evidence. The executor receives the adapter for preparation and policy issuance. This review does not establish a fully independent public API for each boundary.

[Architecture checks](../tests/architecture/layers.test.ts) enforce selected static import and dispatch rules. They cannot prove all dependency cycles absent. Local plaintext evidence and plan-wide private transfer approval remain documented risks. Physical trackpad behavior, real provider quality and live search availability require separate owner review and authorization. No live inference, external search or provider probes are part of this review.

## Manual acceptance

1. Start with Node 24 using `npm ci && npm run build && npm start`. Open the local address printed by the server.
2. Open an ordinary Human Interlock workflow. Inspect its wires, Run from the canvas and review the waiting action. Approve or cancel it. A view change alone must not start a run. Use a deterministic local provider fixture or obtain separate approval for live inference.
3. Open a supported Conversation. Enter a draft, switch views and return. Send only after reviewing the selected context and any required consent. Inspect the resulting run and switch to an earlier turn. Stop a streaming turn and verify the partial remains distinguishable from committed output.
4. Open a second conversation and verify histories remain separate. Review an earlier graph snapshot after editing the saved graph. In a controlled fixture session, restart while an action is waiting and resolve it once.
5. Select a local Knowledge source and pin a Markdown version. Create a newer version and confirm the pin stays unchanged until updated. Detach it and check stale selection rejection. Inspect recorded research sources and cancel the consent dialog. Use fixtures for search checks.

Owner acceptance and any live or physical review remain separate. Record a defect reproduction for a separately approved correction if manual review finds a behavioral issue.
