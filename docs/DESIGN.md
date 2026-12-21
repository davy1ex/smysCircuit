# Design document — SMYS Circuits

> This document retains early design intent. The [current architecture](ARCHITECTURE.md) and linked code describe the implemented platform.


## Design thesis
The application exposes the wiring around LLM inference: instructions, user input, contextual documents, explicit memory, configuration, and eventually tools. It treats the resulting computation as an instrument that can be inspected, modified and reused. An artifact is data, not a conversation message. A node is an operation or source/sink, not an idea card.

## Design anchors
- ComfyUI: components, ports, configuration and distinct preview/save sinks.
- n8n: inspectable execution data, partial execution and pinning.
- Electronics workbench: disconnectable lines, test probes, interlocks, activity indicators and explicit power/run controls.
- Obsidian-style Markdown: user-controlled plain text as inputs, personal profile and durable knowledge. No external vault integration is assumed.

## Logical system
```mermaid
flowchart LR
  T[Text / Task] --> L[LLM Inference]
  P[System Prompt] --> L
  H[Human Profile] --> L
  F[File / Folder] --> L
  M[Model configuration] --> L
  L --> V[Markdown Viewer]
  L --> S[Save File]
  L --> C[Critic]
  C --> G[Human Interlock]
  G --> E[Executor]
```
Connections define data dependencies, not physical streaming channels. The executor captures a revision of the circuit and runs ready nodes in stable order. Stream events update the selected node and console, but downstream nodes consume committed artifacts only. A preview sink can display an explicitly labeled live preview of an upstream text stream; this is UI subscription, not a completed artifact or downstream execution.

## Three distinct planes
| Plane | Responsibility |
|---|---|
| Definition | Editable node configuration, typed edges, layout, versions, references. |
| Execution | Immutable definition/input snapshot, scheduling, node attempts, state transitions, cancellation, limits. |
| Observation | Per-node inspector, trace stream, status, request view, artifacts and console. |

## Deliberate complexity
The visible library should feel rich; shared mechanisms should remain small. A specialist preset is a component definition with named typed ports, default instructions, validated settings and output schema. It delegates LLM calls through the same provider gateway. A component with new behavior implements the same registry contract. A deterministic selector or file writer is not another LLM prompt.

## Key tradeoffs
- Single active execution slot and sequential topological scheduling for the initial release. Branches may be independent without concurrency. Do not promise parallel inference.
- No arbitrary graph cycles in v1. Later Repeat encapsulates an explicitly bounded subgraph, with iteration identity and limits.
- No hidden context or automatic inference upon editing, importing, opening a project or wiring ports. No automatic side-effect replay.
- Human profile is a first-class reusable local source, not a universal system prompt.
- Rich in-node inspection is a first-class requirement, not a future debug feature. Observability is of the API boundary, not the model's hidden internal reasoning or activations.
- JSON workflow portability is separate from local profile bindings, credentials, artifacts and history.

## Release boundaries
See PRD and ROADMAP. Old application foundations are references only. No compatibility or migration from Idea Generator/Thinking Workbench is promised. The codebase is greenfield; reuse individual verified techniques rather than importing a mismatched domain.

## C003 human boundary

The Human Interlock is a registered TEXT component. A pending interaction is stored with the execution snapshot and resumes through an explicit operator action. The component has no inference capability. See [Human interaction](HUMAN_INTERACTION.md) for the sequence and recovery rules.
