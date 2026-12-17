# Durable human interaction

A registered component with human behavior supplies requestInteraction and resume. The request carries a mode and the original typed value. The runtime validates the value, persists a pending interaction and the continuation, and releases the execution stack. The single global run slot remains occupied while waiting. No provider request is held open.

```mermaid
sequenceDiagram
  participant E as Sequential engine
  participant C as Registered component
  participant D as SQLite
  participant U as Operator
  E->>C: Request interaction
  C-->>E: Mode and original value
  E->>D: Save waiting run and continuation
  Note over E,D: No downstream work
  U->>E: Submit action with workflow, run and request IDs
  E->>C: Resolve validated action
  E->>D: Atomically accept action and commit output
  E->>E: Continue frozen execution
```

The request, action, original inputs, committed outputs and immutable workflow snapshot are local execution evidence. Actions are scoped to a workflow, run and request. The server validates allowed actions and atomically changes pending state before committing output. Repeated or obsolete actions fail. Reject and cancel terminate the run. Stop cancels only the specified run.

```mermaid
flowchart TD
  A[Server starts] --> B{Persisted run state}
  B -->|Waiting| C[Restore occupied slot and pending request]
  B -->|Queued or running| D[Mark interrupted without replay]
  C --> E[Operator action]
  E --> F[Commit and resume original snapshot]
```

A restart during active work interrupts the run without retrying it. An external provider may have received a request before the process stopped. Exactly-once external execution is not guaranteed. A crash after accepting an action and before continuation starts is treated as an interrupted active run. Historical approvals never authorize new work. Node-only and replay operations targeting an interlock or its descendants are rejected. Pins beyond an interlock cannot bypass it. Run Upstream or a full run requests a new decision.

Local execution records contain plaintext human responses, like other artifact values. Portable definitions exclude run history and decisions. Human approval controls workflow execution only. Provider trust and private-transfer authorization remain separate.

## Repeated interaction

Each loop iteration creates a fresh interaction ID tied to its invocation. A previous action cannot resolve a later request. The pending interaction and continuation survive restart. Previous questions and answers remain available in the human view and Node Focus. No human action is submitted automatically.

## Workflow-defined actions

Adaptive Interaction extends the same durable lifecycle with validated action specifications and structured results. See [Adaptive interaction](ADAPTIVE_INTERACTION.md) for action validation, state, budgets and authoring.
