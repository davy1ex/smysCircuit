# Domain model

Shared shapes live in packages/contracts/src/index.ts and data.ts. Runtime validation is strongest at workflow and artifact boundaries. TypeScript DTOs alone are not runtime validators.

| Entity | Actual representation |
|---|---|
| WorkflowRecord | Local ID, integer revision, definition. Definition contains name, nodes, edges, viewport and symbolic bindings. |
| CircuitNode | Workflow-scoped ID, exact component type and version, label, position, optional size and config. |
| CircuitEdge | ID, endpoint IDs and port IDs, enabled flag and nonnegative order. Disabled edges remain in the definition. |
| Manifest | Registry metadata, ports, defaults, fields, capability and behavior declarations, config schema for display. Executable validation uses the definition's Zod schema. |
| ArtifactValue | Type and value, committed UUID and producer node/port/run, sensitivity and immediate input artifact IDs. No content hash for general artifacts. |
| Run / Attempt | Run has workflow ID, revision, status, scope, call count and timestamps. Attempts are embedded in the run body and keyed by node ID. |
| Provider | Safe profile DTO with local ID, alias, endpoint, model, stream flag, revision, trust and key-presence indicators. |
| PromptPreset | Local ID, name, content, revision and builtin flag. Loading copies text into a node. |
| Pin | Local workflow/node mapping to a successful run. Reuse retains the original artifact identity. |
| RunEvent | Run-local sequence, timestamp, type, optional node ID and data. |

Graph validation rejects duplicate IDs, duplicate endpoint pairs, incompatible ports, enabled cycles and multiple enabled connections to single inputs. Required inputs are checked when preparing the selected scope. Graph layout has no scheduling meaning. See [Data Protocol](DATA_PROTOCOL.md) and [Workflow Format](WORKFLOW_FORMAT.md).

There is no human profile, file binding implementation or separate attempt table. The reserved task data type accepts a JSON-valued object and has no task-specific schema.

C003 adds Interaction with a request ID, workflow/run/node identity, mode, original typed value, timestamps and optional accepted action. The interactions table retains the request and continuation. A waiting attempt has no committed output.

## Group Frame

A Group Frame has an ID, title, optional description, position, size, palette color, fill opacity and explicit member node IDs. A node belongs to at most one frame. Frame IDs are distinct from node IDs. Frames have no execution identity or artifacts. Run records retain the frame metadata captured at start.

## Generation evidence

An attempt may retain a generation resolution with requested and effective values, field sources, API fields and warnings. Provider metadata and actual request bodies are captured independently. Historical attempts without generation evidence remain readable.

## C003.10 invocation identity

A run may contain multiple attempts for the same node. Each new attempt has its own ID and optional loop ID and iteration. Artifact provenance includes the attempt identity. Human interactions reference the exact attempt. Optional workflow loop scopes and budgets are portable definition data.

## Adaptive interaction

An Interaction may carry a workflow-defined specification and a single recorded choice. The result is a structured artifact with runtime-assigned interaction identity. Session state remains an explicit workflow artifact. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## Personal knowledge

Human profiles and local text files are separate revisioned resources. Profile sections have stable IDs, ordered content and sensitivity. Context documents may carry resource and section provenance. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md) for the schemas and lifecycle.


## C004.2 proposals

A profile proposal binds section additions and updates to a profile revision and records existing content, proposed content, sensitivity and provenance. Review produces the selected edited proposal. Application receipts are stored separately from profile content. See [Know Thyself](KNOW_THYSELF.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.
