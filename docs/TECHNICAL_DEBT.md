# Findings register

Priorities reflect upcoming workspace and video needs. Findings are based on source inspection unless test evidence is named.

| ID | Severity | Class | Evidence and impact | Remediation | Timing |
|---|---|---|---|---|---|
| TC-01 | High | Missing capability | workbench/index.tsx Bench and useWorkflowPersistence own one active graph. Switching flushes and replaces it. No independent tabs or background edits. | Introduce workflow-keyed document state and save coordinators. | C002.3 blocker |
| TC-02 | High | Missing capability | server.ts exposes create/read/update but no workflow delete. Workbench has no rename or workflow duplicate action. Video workspace management is incomplete. | Define retention and bindings policy, then add lifecycle actions and tests. | C002.3 |
| TC-03 | High | Architectural weakness | Workbench's run subscription follows selected run, and openRecord replaces it. Switching or selecting history can hide active work and Stop. | Track active execution independently of selected history and document. Preserve server single slot. | C002.3 blocker |
| TC-04 | Medium | Confirmed defect | engine.ts checks run JSON size before adding the current committed output. The final output can take the persisted body beyond the nominal limit. | Check projected body size before commit, including output metadata. | Backlog before stronger size guarantees |
| TC-05 | Medium | Architectural weakness | Store creates tables and inserts migration markers without an ordered schema migration runner. Existing tables cannot acquire new columns through CREATE IF NOT EXISTS. | Add versioned migration and backup/upgrade tests when schema changes. | Before schema evolution |
| TC-06 | Medium | Security risk | engine.ts private planning recognizes config sensitivity and documents plus upstream data. Trusted extensions can produce sensitive values dynamically. Runtime blocks unapproved transfers, but approval is plan-wide. | Before new sensitive sources, bind disclosure to actual data and destinations, with a fresh gate when unknown. | Before C004 |
| TC-07 | Medium | Architectural weakness | component-sdk exposes only infer and generic field kinds. circuit-node owns all controls and Markdown rendering. Custom UI and effects need core changes. | Specify reviewed renderer registration and capability contracts when needed. | C006 or earlier approved capability |
| TC-08 | Medium | Maintainability issue | server.ts owns workflow SQL and HTTP, provider.ts combines policy and transport, graph.ts contains context migration. Ownership changes can affect several layers. | Extract narrow services as workspace lifecycle grows, with regression coverage. | C002.3 where required |
| TC-09 | Medium | Missing capability | No run deletion or retention exists in server.ts; events and bodies remain in SQLite. Sensitive data and disk use accumulate. | Define retention, pin references and explicit deletion policy. | Backlog before personal file sources |
| TC-10 | Medium | Documentation discrepancy | Prior API, architecture and component documents described planned gates, routes, renderer registration and separate attempt tables. Source has none. | Current reference documents now distinguish implemented and target behavior. | Audit corrected |
| TC-11 | Medium | Security risk | The provider deadline now bounds waiting for DNS. The OS lookup may continue after cancellation without a request. | Review resolver cancellation behavior before expanding network capabilities. | Before expanded network capabilities |
| TC-12 | Medium | Architectural weakness | engine.ts uses node config fingerprints for node-only reuse, while replay assigns a different fingerprint shape. A replayed upstream result may not satisfy later node-only reuse. | Add a regression for replay-to-node reuse and define deliberate reuse policy. | Backlog |
| TC-13 | Low | Maintainability issue | tests/architecture/layers.test.ts checks static import patterns and selected forbidden dependencies. It cannot prove absence of all cycles or backend layer violations. | Add targeted dependency graph checks when boundaries expand. | Backlog |
| TC-14 | Medium | Missing capability | At the audit checkpoint, examples/workflows/02-human-interlock.json and 03-copium-detector.json referenced planned components. Default registry cannot run them. | Deliver approved C003/C004 contracts and source capabilities before demos. | Video blockers in respective slices |
| TC-15 | Low | Unverified hypothesis | useWorkflowPersistence.load has no generation check on pending save; normal switching flushes first. Overlapping asynchronous open actions merit a targeted race test. | Test rapid switching and save completion against document identity. | C002.3 |
| TC-16 | Low | Security risk | Store and engine retain safe provider metadata and text in run snapshots and events, while export only warns about embedded text. Local data is plaintext outside credentials. | Make retention and sharing warnings explicit. Evaluate encryption needs with owner. | Backlog before private sources |

| TC-17 | Low | Documentation discrepancy | spec/workflow.schema.json omits the 100-binding maximum from workflowSchema. Its embedded context schema also cannot enforce unique source IDs. External schema validation can accept data rejected by the server. | Synchronize the portable schema where expressible and document semantic checks. | Backlog |

TC-16 describes a confirmed storage property and privacy exposure, not a credential leak. No credential leak was demonstrated. No implementation defects were fixed during this audit.

## C002.3 follow-up

TC-01, TC-02 and TC-03 are addressed by workflow-keyed mounted editors, lifecycle routes and independent active-run ownership. The per-editor save loop and delayed-switch browser test address TC-15 for normal tab switching. Cross-window edits still require revision conflict recovery.

The workspace keeps open editors mounted, so memory and SSE subscriptions grow with tab count. Drafts are not crash durable. Clipboard validation checks shape, registered ports, credential fields and cycles, with server validation on save. Cross-workflow provider references are deliberately left unbound. Deleting a workflow removes its local run history and pins after confirmation.

## C003 follow-up

TC-14 records the historical state. Human Interlock is now implemented and its portable definition is examples/workflows/06-human-interlock.json. The historical design fixture is examples/planned/copium-detector.json. C004.4 now supplies a reusable [Copium Detector](COPIUM_DETECTOR.md) at examples/workflows/20-copium-detector.json. Active execution interrupted by process failure is never replayed automatically. Local interaction evidence is plaintext and shares the existing run retention limitations. The single global slot remains occupied while waiting. Physical trackpad review and owner acceptance remain pending.

## C003.5.2 operator audit

| ID | Class | Evidence and impact | Next action |
|---|---|---|---|
| TC-18 | Extension limitation | `OperatorControl` supports fixed field and text-result presentations. There is no custom dock renderer registration, general sensitivity annotation for text fields or structured result widget. | Design a reviewed presentation contract before adding specialized widgets. Keep sensitive defaults off. |
| TC-19 | Interaction limitation | Human requests use the fixed `HumanRequest` modes and shared `HumanInteraction` form. New action types or richer questions require contract, validation and UI changes. | Review action compatibility and durable continuation before extending. |
| TC-20 | State limitation | Dock preferences use browser storage and human drafts live in the mounted Bench. Reload or closing the tab loses unsent drafts. | Consider a separately approved draft persistence design if needed. |
| TC-21 | Execution limitation | The scheduler is sequential and rejects cycles. A multi-stage interview can use fixed interlocks and explicit wires. | Seek separate approval for conditional or repeated execution semantics. |

These findings describe the current implementation. No runtime changes were made in C003.5.2.

## C003.6 limits

Frames are flat and can overlap. Resizing can leave members outside the frame until Fit to Contents. Very low zoom can truncate titles. Historical runs without frame metadata have no frame summaries. Collapsing, nesting, reusable subgraphs and subworkflow contracts require a future design. Physical trackpad and live provider acceptance remain pending.

## C003.9 limits

Provider capabilities are manually selected assumptions and may vary by model or server version. Only declared numeric and Boolean settings can become ports. No automatic capability discovery, parameter sweep, structured output or conditional execution is implemented. Physical trackpad and live LM Studio review remain pending.

## C003.10 limits

Loop bodies are disjoint and sequential. State is one structured JSON value, and loop-dependent partial runs and pins are disabled. The numeric answer check recognizes a limited leading-number syntax. Model evaluation can misjudge reasoning. Native structured output requires a compatible OpenAI-dialect endpoint. Physical trackpad and live provider acceptance remain owner checks.

## C003.10.1 limits

Adaptive presentation supports text fields and action buttons. Free-text intent and conceptual assessment depend on the configured model. Live quality remains unverified. Drafts are in memory until reload. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## C003.10.2 limits

Flat graphs can still have long crossing wires. Overview labels have finite space. Loop outlines bound explicit members and intersecting frames. Physical trackpad and live provider review remain pending. See [Graph navigation](GRAPH_NAVIGATION.md).

## C004.1 limits

Personal resources and run evidence are plaintext. Retention and encrypted personal storage remain open. File copies require reselection to refresh. Folder access and approved profile writes require separate design. Knowledge-dependent pins are disabled to prevent stale resource reuse. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).


## C004.2 limits

Model quality and LM Studio compatibility require separately authorized owner testing. Structured output has no automatic repair. Profile snapshots and derived artifacts share the existing size bound. Interrupted active calls are not retried. See [Know Thyself](KNOW_THYSELF.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

### C005.1 acceptance limits

Conversation calls execute sequentially through the existing global slot. MultiChat presents independent histories, with each selected participant invoked in order. The shared and autonomous templates use explicitly addressed events and bounded loops. The workspace does not provide an independent chat service or background inference.

The graph and recorded request inspector remain the authoritative views for wiring and actual inputs. The viewer has no automatic history truncation, summarization or provider context-window management. Long histories can reach artifact or provider limits. Local evidence can contain private text and follows existing plaintext retention limits. Live LM Studio compatibility, response quality and physical trackpad behavior await owner review.


## Current audit follow-up

- Supported chat topology and snapshot adaptation couple the specialized controls to recognized node identities. Other circuits remain usable in the editor. See [continuation](../apps/server/src/modules/execution/application/conversation-continuation.ts).
- External search quality and page availability vary. [Live acceptance](C008_1_FINAL_LIVE_ACCEPTANCE.md) found blocked Reddit access and no independent discussions. Search fixtures do not establish live retrieval quality.
- The full browser regression and clean installation were not repeated in the documentation audit. [Status](STATUS.md) records the focused checks.
- The production bundle still produces a Vite size warning. General tool execution, reusable executable subworkflows and scheduling need separate capability decisions. See [roadmap](ROADMAP.md).
