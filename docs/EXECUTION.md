# Execution lifecycle

Implementation lives in apps/server/src/modules/execution/application/engine.ts, workflows/domain/graph.ts and providers/infrastructure/provider.ts. The server is the scheduling authority. [Run policy](RUN_POLICY.md) supplies admission and effective loop bounds.

```mermaid
sequenceDiagram
  participant UI
  participant E as Engine
  participant DB as Repository
  participant C as Component
  participant P as Provider
  UI->>E: Plan saved revision and scope
  E->>E: Validate graph, resolve dependencies and bindings
  E-->>UI: Plan hash and call count
  UI->>E: Start with hash and approval
  E->>DB: Snapshot and queued event
  loop Stable topological order
    E->>E: Resolve enabled inputs or reuse pin
    E->>C: Execute with config, inputs and signal
    opt Inference
      C->>P: Narrow infer service
      P-->>E: Sent, delta and usage callbacks
    end
    E->>E: Validate output types and context hashes
    E->>DB: Commit artifacts, attempt and events
  end
  E->>DB: Terminal status and event
  UI->>DB: SSE via API and snapshot refresh
```

validateGraph checks shape, config, versions, endpoints, exact types, cardinality and enabled DAG topology. prepare selects the scope, checks required inputs and provider bindings, computes fingerprints and plan hash. Start re-prepares, checks revision on configured requests, compares hash and call count, and checks private-transfer approval. The snapshot includes the workflow and safe provider DTOs. Ordinary workflow runs are exclusive. Different conversations may each have one active turn concurrently; node scheduling within each run remains sequential. Topological ties use lexical node ID. Incoming edges are ordered by order then ID. Components receive committed values, not streams.

The executor dispatches through RegistryPort.get and the handler. It exposes infer only for the llm capability. The adapter sends one Chat Completions request, with no retry. It validates nonstream responses or parses SSE until a normal finish and DONE. Request bodies and usage are recorded without authorization headers. Server events are persisted and streamed by a polling SSE route. The UI refreshes snapshots and reduces events by run and sequence. Delta text is partial until commit. A successful node commit validates all output ports, schema, size and context hashes, assigns artifact IDs and provenance, and writes in a transaction.

## Modes

| Action | Actual behavior |
|---|---|
| Run Workflow | Visit terminal nodes and enabled ancestors, with local pins enabled by default. All DAG nodes are covered unless pruned by pins. |
| Run Upstream | Visit the target and enabled ancestors, stopping at pins. No downstream execution. |
| Run Node | Execute only the target. Each enabled direct input must come from a pin or the explicitly selected run with a matching upstream fingerprint. The UI supplies the selected run. Missing inputs block planning. |
| Rerun inputs | Replay a successful compatible node's recorded inputs with current config. Creates a new run. Validate input port types and required inputs; no downstream execution. |
| Pin Output | Map a workflow node to a successful compatible single-output run. Reuse stops traversal and retains artifact identity. Unpin removes the mapping. Pins deliberately bypass freshness checks. |

Node-only reuse compares fingerprints including config, enabled upstream edges and bound provider metadata. Replay uses recorded inputs even after upstream edits. Graph validation still checks the entire graph, so an unresolved unrelated component can block a scoped run. Pins cannot be made for sinks or multi-output nodes.

## States and failure

```mermaid
stateDiagram-v2
  queued --> running
  running --> succeeded
  running --> failed
  running --> cancelled
  queued --> interrupted: restart
  running --> interrupted: restart
```

A failure stops the sequence. Remaining queued attempts become skipped. Previously committed artifacts remain. Cancellation aborts the active request and prevents later scheduling. A timed-out run fails. Restart marks unfinished runs interrupted without replay. Each provider call has its own hard request deadline and, for streaming, an inactivity timer. The deadline includes waiting for DNS and the response. Generation progress resets only inactivity. No provider timer is active during Human Interlock waiting. The run signal carries operator cancellation. Request and output values are limited to 256 KiB, nonstream responses to 1 MiB, streaming responses to 16 MiB and individual SSE frames to 1 MiB. The run-size check is 10 MiB before each commit. Maximum planned calls is 20. These are implementation bounds, not monetary limits.

The scheduler is sequential. C003.10 adds Boolean branch activation and explicitly bounded feedback scopes. A future parallel executor would require atomic attempt transitions, concurrent event ordering, call reservations and cancellation fan-out. See [Conditional execution](CONDITIONAL_EXECUTION.md) for current loop and join semantics.

## Workspace ownership

Switching or closing tabs never cancels a server run. The workspace reports the single global execution slot. Each open editor retains its selected run and receives its own events while hidden. Closing a tab ends its browser subscription, and reopening loads its workflow history. Stop is enabled only for the workflow owning the active run. Deletion rejects a workflow with a queued or running execution.

## C003 durable waiting

A component can request an interaction through its registered contract. The engine persists the request and continuation, then returns without an active provider request. A validated operator action commits one output and resumes the frozen snapshot. Active work interrupted by a restart is never automatically retried. See [Human interaction](HUMAN_INTERACTION.md).

## Provider runtime limits

A call starts its timers before DNS resolution. The total deadline never resets. For streaming, inactivity starts at call initiation and resets on nonempty content or reasoning generation deltas. Role-only chunks, usage, SSE comments and keepalives do not reset it. Reasoning deltas count as progress and are never stored or shown as output. Nonstream calls use the total deadline alone. The adapter requires a normal finish and [DONE] for streaming success.

Timeout or Stop aborts the matching HTTP request. Buffered text is retained as uncommitted partial evidence. No artifact is committed for the failed attempt and downstream attempts are skipped. The terminal event includes the safe diagnostic and error. The request event and attempt retain effective profile limits. No retry is performed.

The request event and attempt also record the effective deadline, inactivity and byte limits in `requestRuntime`. Provider failures include these values in diagnostics, even if connection setup fails before dispatch. Stream byte limits include SSE framing and reasoning deltas. Visible output has its own limit. See [runtime diagnosis](RUNTIME_LIMIT_DIAGNOSIS.md).

## C003.6 frame summaries

At run creation the server copies frame metadata into the run record. The canvas derives summaries from that membership and the displayed run's attempts. A partial run counts only scheduled attempts. Subsequent edits do not change the recorded membership. Frames add no scheduler work, dependencies or model calls.

## Monitoring evidence

The status strip uses run wall time, scheduled and succeeded attempts, requests started and committed inference outputs. Token totals require reported usage for every started call. Preview text is uncommitted. Monitor Mode consumes existing events and never starts or cancels a run on mode changes.

## C003.9 generation resolution

The inference service resolves profile, local and connected settings against the selected dialect before sending. Attempts retain the resolution and transmitted body. Connected parameter components validate committed values before producing configuration artifacts. Runtime deadlines and the single sequential slot remain unchanged.

## C003.10

Conditional routes emit one output. Missing connected values make ordinary downstream nodes inactive. Branch Merge accepts exactly one active input. Bounded feedback scopes carry one declared structured artifact, check a Boolean after the body, and stop at the finite limit. Waiting excludes human time from the active budget. See [Conditional execution](CONDITIONAL_EXECUTION.md).

## Adaptive human requests

The existing durable suspension lifecycle also accepts a validated interaction specification. Choices are checked against the persisted request before the component resumes. The output records the selected action, values and runtime interaction identity. See [Adaptive interaction](ADAPTIVE_INTERACTION.md) for budgets and lifecycle details.

## Knowledge resolution

Planning resolves selected resources and includes their content and revision in the plan hash. Start freezes resolved documents in the run snapshot. The registered source returns that node's frozen Context. Private input propagates through committed artifacts and the existing external transfer gate. Knowledge-dependent pins are rejected. Fully isolated resource nodes are skipped in whole-workflow runs. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).


## C004.2 approved profile writes

The optional loop setting `stopOnModelBudget` requires one inference component and stops at an iteration boundary when the call budget is spent. The final state remains available downstream. Apply Profile Changes requires a direct current-run accepted review artifact. See [Know Thyself](KNOW_THYSELF.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.
