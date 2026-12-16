# Execution semantics v1

## Planning
Run is explicit. Editing and autosave never execute. The editor serializes debounced saves, preserves newer edits when responses arrive, and flushes before starting. Revision conflicts require an explicit resolution. Run pins the saved workflow revision and the server rejects a changed revision or plan before execution. Each run stores its immutable snapshot. The user’s Run action authorizes ordinary inference through configured trusted providers, with the planned call limit. Preview is optional. No automatic retries occur.

Validate component versions/configs, endpoint references, enabled edges, exact port types, cardinality, required inputs, cycles, local bindings, capability grants and bounds. Reject before effects on structural errors. Whole workflow targets all nodes; partial execution targets one node and optionally its enabled ancestor closure. Stable topological order (node ID lexical order for ties); multi-input edges sorted by explicit order then edge ID. No semantic dependence on canvas coordinates.

One active workflow or provider probe across the server in P0; no queue of external requests. A waiting gate holds the logical active run slot but no HTTP request or network resource. User can cancel to release it. Each run has an immutable definition snapshot, resolved provider revision, prompt text and binding metadata. Local source values are read once when their node executes, recorded as artifacts and reused for that run; do not claim that all files were read at run start. UI edits apply only to future runs. Reject conflicting provider/credential mutations while active, or require cancellation first.

## Run modes (explicit selection)
| Mode | Inputs | Scope |
|---|---|---|
| workflow | Fresh source values, explicit selected pins | All nodes in graph |
| upstream | Fresh prerequisites and selected pins | Target and its enabled ancestor closure only |
| node | Current config and explicitly selected compatible completed upstream artifacts | Only target; no upstream or downstream inference |
| replay | Recorded resolved inputs from one named attempt and current target config (display diff); validate against current ports | Only target; changed config is recorded, not silently reverted |

A literal/config-only source can execute alone. Missing required inputs in node/replay mode block execution; no silent old-result fallback. If graph edits invalidate a recorded input, require explicit reselection or reject. Old artifacts may be chosen deliberately with source run, stale warning and preview; this is not automatic caching. Replay creates a new run/attempt, never mutates history. Node-only runs do not activate downstream viewers or effects; inspector displays their new result. A user may explicitly refresh a viewer with that artifact. Whole run or upstream closure can use pins only for eligible data outputs; pinning an effect or interlock is forbidden. V1 pins substitute the complete output set for a pure single-output node or validated LLM node; skip the node and its ancestors only if no other live target needs them. Pins visibly recorded with original artifact provenance and not silently exported. Unpin restores fresh execution. Stale is a UI annotation derived from relevant definition/config/edge/local revision changes or known changed upstream artifacts, not a run state; unknown external file freshness remains unknown until re-read.

## State machine
Execution: `queued -> running -> waiting_for_human -> running -> succeeded` or terminal `failed/cancelled/interrupted`. NodeAttempt: `queued -> running -> succeeded/failed/cancelled/interrupted/waiting_for_human`; waiting may resume to succeeded or end cancelled/failed/interrupted; `skipped` for pinned/blocked/unneeded planned nodes with reason. All transitions compare-and-set. Terminal outcomes immutable. V1 fail-fast: first failure stops scheduling, remaining planned nodes skipped with dependency or fail-fast reason. Committed earlier outputs remain inspectable. No retries by default. Explicit retry is a new run. On process restart mark abandoned running/queued attempts and runs interrupted; an already persisted waiting gate may remain waiting, re-acquire slot and resume only upon explicit approval, with frozen inputs and compatible provider revision. If incompatible, block approval and require cancel/restart. Never auto-replay effects.

## Streaming and events
The adapter receives SSE (or validated nonstream JSON); server normalizes ordered events `run.started`, `node.started`, `inputs.resolved`, `request.sent`, `response.delta`, `usage.reported`, `gate.waiting`, `gate.resolved`, `artifact.committed`, `node.terminal`, `run.terminal`. Each persisted event has run ID and monotonic seq; reconnect uses afterSeq and snapshot reconciliation, de-duplicates seq. Bound/coalesce transient deltas; keep exact final text and enough observed stream summary for debugging. If raw deltas not retained, clearly label. Event retention must not erase terminal state. Partial text is not a committed artifact. Validate successful terminal marker, nonempty expected output and size/schema. A length finish is marked truncated; structured roles fail if incomplete. No downstream consumption of partial, malformed, failed or cancelled output. First content time measured on receipt; reported usage optional, no fabricated tokens/cost. Never expose auth headers.

## Human gate
Task Decoder emits typed task. Interlock records the task and upstream references, transitions to waiting, releases model resources. UI submits run/attempt/revision and validated edited task or rejection. Atomically consume the single-use decision, create approved task artifact and resume. Reject cancels the run; cancel is also allowed during wait. Approval double-click, stale approval or approval after cancellation must not trigger calls. This gate authorizes task continuation, not unrelated data disclosure or file overwrite.

## Limits and failure
Proposed defaults (owner-adjustable downward/upward with explicit validation): max 100 nodes, 250 edges, 20 model calls per run, 60s per model call, 10min active execution excluding human wait, 256KiB assembled request, 256KiB output per node, 1MiB file-source aggregate, 10MiB total persisted run payload. Count calls before sending; no auto retry. Provider usage/cost only if reliable; call count and time bounds are real limits, monetary budget not promised. Cancel with AbortController, commit terminal once and stop future scheduling. Upstream may already have consumed resources; cancellation cannot refund tokens. File writes atomic within authorized root; cancellation cannot undo committed side effects. Keep receipt and indicate outcome unknown if crash occurs between write and receipt; never repeat automatically.

## Future control flow
Ordinary edge disable is graph editing, not IF. IF would emit activated branch and explicit skipped state; join policy must distinguish skipped from missing/error. Repeat should execute an explicit bounded subgraph, iteration IDs, carry values and stop condition; no arbitrary back-edge v1. Parallel scheduling later may use independent ready nodes with per-provider concurrency, cancellation fan-out, stable artifact mapping and tests against the same sequential semantics. Do not implement these until approved.

## C002 implemented execution

Whole workflow execution follows enabled edges from terminal nodes. Run Upstream visits the selected node and its enabled ancestors. Explicit pins stop traversal at the pinned node. Run Node executes only the target and uses pinned inputs or committed outputs from the selected run when upstream fingerprints still match. Missing or stale dependencies require Run Upstream or an explicit pin. Rerun inputs copies the compatible successful attempt's inputs and uses current configuration. C002.2 also supports replay for pure components. It creates a new run.

Fingerprints include configuration, enabled incoming edges, upstream fingerprints and bound provider revisions. Pins identify the original committed artifact and remain local to the workflow. Only successful single-output pure or inference nodes can be pinned. Reused outputs retain their original identity. Disabled wires contribute no inputs or dependencies. Results from partial scopes are never automatically selected as input.

System and model ports override inline fallbacks. Explicit Messages supports ordered user and assistant messages. The provider body uses the versioned request construction in [Data Protocol](DATA_PROTOCOL.md). Context items and Join Text inputs follow edge order followed by edge ID. Join Text separates items with a blank line. The inspector records the exact body supplied to the HTTP adapter.

## C002.1 presentation

The browser maintains a run-scoped execution view keyed by node ID. Existing sequenced node events update each node independently. Events from another run or an already applied sequence are ignored. Terminal events stop active presentation. Resolved inputs carry committed artifact identities and trigger a finite wire indication. Response deltas remain partial until commit.

Selection, viewport, dirty state and workflow revisions do not determine whether an attempt is running. A real editor change may mark a result stale while its frozen run continues. Selecting a historical run initializes a separate view without replaying delivery animations. Scheduling remains sequential.

## C002.2 context delivery

The sequential executor validates every committed output against the shared type registry. Context hashes are verified at commit. Enabled edges deliver committed artifacts in order by edge order then ID. Context merges retain duplicates. Input artifact IDs and sensitivity propagate to outputs. Historical string context artifacts are converted for delivery without rewriting the stored run. Pins preserve the original artifact identity.

Changes to document content, metadata, ordering or enabled source edges affect dependency fingerprints. Run Node rejects stale inputs; Run Upstream refreshes prerequisites. Rerun uses its explicitly selected recorded inputs. Request construction follows [Data Protocol](DATA_PROTOCOL.md).
