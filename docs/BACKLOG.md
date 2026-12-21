# Deferred capabilities

> This backlog retains historical proposals. Check the [current inventory](FEATURE_MATRIX.md) and [roadmap](ROADMAP.md) before treating an item as unimplemented.


These commitments remain open and require separate owner approval.

| Capability | Dependency or direction |
|---|---|
| C003.11 Context Engineering and Resource Awareness, Context Usage | C007 measurement and provider evidence |
| Context compression | Context measurement and explicit transformation contracts |
| C004.3 Deep Query | Personal knowledge and bounded human interaction |
| Failure recovery | Explicit recovery semantics and durable execution evidence |
| Reusable subgraphs and subworkflows | C009 typed interfaces and execution semantics |
| Circuit Architect | C009 registry-based proposals and human review |
| Benchmarking, parameter sweeps and controlled model experiments | C007 budgets and measurements |
| Folder access and broader filesystem permissions | C009 security design |
| Autonomous evolution and parallel scheduling | Separate designs and bounded execution approval |
| Bounded Run Series | Separate approval and demonstrated need |

The historical roadmap retains earlier commitments. No deferred capability is declared complete by this backlog.

C005.2 implements reviewed source registration and local component presets. Dynamic plugin installation, executable subgraphs, tools, MCP, Skills, web research and inference instrumentation remain deferred. Future milestone scope follows the canonical roadmap.

## C006 release-readiness candidates from C005.3

These items record first-run friction for owner triage during release preparation. They do not authorize C006 implementation or a new C005.3 slice. See the [interaction review](C005_3_INTERACTION_REVIEW.md) for proposed reductions and evidence limits.

| Priority | Candidate | Release review evidence |
|---|---|---|
| First successful use | Verify the path from an unbound example to a saved, selected and reachable model. Readiness can coexist with an unavailable server. | Observe a first-time participant configure an existing LM Studio server and interpret a connection failure. |
| First successful use | Check Copium setup with a local profile. Three separate source selections and the provider must be understood. | Observe whether the participant can select the intended sections and identify what is sent. Preserve private-source and external-transfer approval. |
| Significant friction | Review the provider form at laptop size. Runtime settings precede the save action in the scrollable form. | Compare time and actions to save with advanced settings collapsed, if a change is separately approved. |
| Significant friction | Review stage discovery in complex workflows. Stage links remain under How to use this workflow and depend on authored guidance. | Ask a participant to find the inputs, independent audits and final result in Copium. |
| Significant friction | Review construction after the first node. The empty-canvas instruction disappears and connections, provider binding and validation remain manual. | Observe a three-node build, including recovery from an incompatible connection. |
| Significant friction | Review preset discovery. Saving requires selection and Node actions; reuse requires opening Nodes and finding the preset. | Observe saving selected fields and inserting a copy without developer hints. |
| Significant friction | Review error recovery. Missing-provider guidance is clearer, but Run remains available and network errors can require Provider evidence. | Observe recovery from an unavailable endpoint without automatic retries. |
| Minor polish | Check density and scroll behavior in the example list, provider form and narrow dock. | Compare matched 1280×800 and 1920×1080 views. |
| Future opportunity | Consider explanations of arbitrary graphs and reviewable proposals within Agent Engineering after measuring unmet needs. | Keep Circuit Assistant separately authorized. No new assistant, provider discovery or profile automation is included. |

These are open review items. Automated functional checks do not establish independent first-time usability. No new release scope or acceptance is implied.

### C006.2 template dependencies

User-authored templates and a marketplace remain deferred. A future resource-creation shortcut in the template detail would need an explicit Knowledge editor integration. Current templates select existing local resources in the gallery and use existing provider settings. No additional execution capability is required for the seven Core scenarios.

## C006.2.2 — Workspace and research dependencies

| Capability | Existing foundation | Missing dependency |
| --- | --- | --- |
| Chat Workspace | Chat with Memory uses explicit bounded conversation state and adaptive interaction. | Context selection, budgets and provenance. Stop and cancellation semantics, branching and replay, and separately authorized tool contracts. |
| Deep Query | Brain Gym demonstrates bounded feedback and numeric checks. Loop State, routing and merge nodes provide explicit control flow. Copium and review workflows provide model-based checks and human review. | Approved search and retrieval, source identity and provenance, evidence extraction, claim-to-source verification, research budgets and cancellation, and a reviewable cited synthesis. Model judgments alone cannot verify sources. |
| Reusable subgraphs | Group Frames organize a flat graph. Component Workshop registers reviewed source and saves configuration presets. Typed ports validate connections. | C009 requires versioned typed subworkflow interfaces, boundary validation, nested execution and inspection, recursion and budget rules, and portable versioning. There is no executable subgraph insertion today. |

These are design dependencies for separate owner approval. No web integration or tool execution is supplied by the catalog.

### C006.4 — Models & Providers Experience

The next slice remains separately authorized. Improve profile setup and discovery while retaining explicit destination trust, write-only credentials, runtime limits and bounded connection tests. C006.3 keeps the existing provider editor in the shared Settings window.

## Chat Workspace deferred work

- Historical proposal. CW.2 and CW.3 have implementations, and C008.1 covers bounded web research. See [current roadmap](ROADMAP.md) for remaining CW scope.
- Voice dictation with editable transcripts and speech playback with pause, seeking and speed control have low priority. Both are excluded from first-release acceptance.
- Temporary chats, independent personal contexts, writing profiles, attachment behavior and partial deletion across derived data need explicit retention and permission designs.
- C008.1 provides bounded search and source inspection. Reliable Reddit retrieval and YouTube transcript support remain unresolved. See [research limits](WEB_RESEARCH.md).
- Authorized project reading, revocation, reviewed writes and publication remain dependent on C009 and separate approval.
