# Domain model

| Entity | Meaning and invariants |
|---|---|
| Workflow | Stable UUID, name, revision, created/updated, nodes and edges. Layout/camera changes separate from execution-affecting graph revision. |
| Node | Stable workflow-scoped ID, component type/version, validated config, label and layout. Position never controls semantics. |
| Connection | Stable ID, source node/port, target node/port, enabled, order (for multiple inputs). Unique endpoint pair. Disabled edges retained visually; ignored for evaluation. |
| ComponentDefinition | Stable namespaced ID and version, metadata, input/output port definitions, configuration schema, capabilities, handler identity. Registry-owned. |
| PromptTemplate | ID/version, editable text; source preset may be copied or referenced explicitly. Resolved text frozen for execution. |
| ProviderProfile | Local ID, endpoint, model, auth mode, revision, encrypted key reference; key never travels in workflow. |
| ModelRef | Nonsecret resolved profile reference plus model options; revision pinned at run start. No credential material. |
| HumanProfile | Local editable named sections, revision, text or authorized file reference; no model-inferred personal traits. |
| LocalBinding | Symbolic alias mapped by operator to local provider/profile/file/directory, separate from portable graph. |
| Execution | UUID, workflow/revision, mode, target, immutable definition and local binding metadata snapshot, limits, state, timestamps. |
| NodeAttempt | UUID, run/node, ordinal, state, exact resolved inputs/artifact refs, sanitized request, execution events and error/usage. |
| Artifact | Immutable typed value, content hash, producer attempt/port, source provenance, sensitivity, createdAt. Large data bounded. |
| Pin | Explicit selected artifact and destination node/output port; carries original source and stale/pinned labels. Not an implicit cache. |
| HumanGate | Execution/node/attempt, proposed task artifact, allowed edit schema, approval/rejection decision and timestamps. Single-use compare-and-set. |
| RunEvent | Run-local monotonically increasing sequence, event type, node attempt if relevant, timestamp, safe payload. |

## Value types
`text`, `json`, `task`, `context`, `messages`, `model-ref`. P0 no active tool descriptor connection (reserved future `tools-ref` only). `context` is an ordered array of document objects (`sourceId`, `label`, `text`, `contentHash`, `sensitivity`); `messages` is explicit ordered user/assistant pairs, not hidden conversation history. `task` is a validated object (`intent`, `objective`, `constraints`, `successCriteria`, `plan`, `openQuestions`). JSON is validated by component-specific schemas where needed. No implicit conversions between types. Text and context may be represented as Markdown but remain distinct wire types.

## Lifecycle
Definition editable until run snapshot; edits do not affect in-flight runs. Execution status and NodeAttempt status are separate. A rerun creates new attempts in a new execution referencing prior input artifacts. Pinning does not mutate prior attempts. Save File creates an effect receipt, not a mutable inference output. Provenance includes prompt version/hash, actual resolved input hashes, model/profile revision, source run/attempt, reported usage; never key material.

## C002.2 data definitions

The authoritative [Data Protocol](DATA_PROTOCOL.md) separates type identity, port role, connection kind, cardinality, execution state and committed artifacts. Context configuration stores ordered editable documents. Resolved context adds application-computed SHA-256 hashes. Artifacts carry sensitivity and immediate input artifact IDs in addition to their producer identity. Prompts and workflow definitions remain separate from execution artifacts.
