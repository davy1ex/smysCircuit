# Product vision

SMYS Circuits is a local visual platform for composing reusable nodes into inspectable AI circuits. Like ComfyUI, it makes the graph the primary construction surface. A circuit can combine model inference, deterministic operations, explicit sources, human decisions and output viewers. Chat Workspace is one way to operate a compatible circuit.

## Audience and jobs

- Experimenters and researchers compare prompts, models, context and evidence with controlled inputs.
- Knowledge workers analyze documents, draft and review revisions, and reuse selected local knowledge.
- Workflow authors assemble bounded decision processes, multi-participant conversations and human review.
- Component contributors extend the registry with reviewed source and documented contracts.

## Key scenarios and success criteria

| Scenario | Example and observable outcome |
|---|---|
| Inference laboratory | [Temperature Bench](../examples/workflows/11-temperature-bench.json) and [Model Comparison](../examples/workflows/29-model-comparison.json) expose independent settings and outputs for comparison. Inspect actual requests and reported metrics. |
| Context experiments | [Controlled Amnesia](../examples/workflows/03-controlled-amnesia.json) and [Context Laboratory](../examples/workflows/08-context-laboratory.json) show which sources reach each model. Disconnected data stays absent. |
| Document work | [Document Analysis](../examples/workflows/26-document-analysis.json) uses an explicitly selected local file. Document Workspace supports reviewed version changes and explicit attachment across chats. |
| Research | [Web Research](../examples/workflows/31-web-research.json) and [Model-Driven Research](../examples/workflows/33-model-driven-research.json) expose bounded search, reads and source evidence. Failed reads and unknown dates remain visible. |
| Human and multi-model processes | [Brain Gym](../examples/workflows/13-brain-gym-v3.json) and [Intellectual Conference](../examples/workflows/23-intellectual-conference.json) demonstrate durable interaction and explicit participant delivery. |
| Daily conversation | [Chat with Search](../examples/workflows/32-chat-with-search.json) exposes a supported graph in Conversation Viewer. Branches retain independent histories and explicit context transfer. |
| Agent and automation direction | Tool selection exists in bounded research. General tool execution, reusable executable subworkflows, scheduling and external integrations require separate designs and approval. |

## Principles and boundaries

Graph wiring determines data flow. Configuration, run snapshots, artifacts, conversations and reusable knowledge have distinct identities. Editing or opening a view never starts inference. Inspect requests, outputs, failures and available measurements; model quality and reported usage vary by provider. Require explicit authorization for external destinations, private transfers and web access. Portable definitions exclude credentials and local bindings.

The current desktop prototype uses a sequential node executor, bounded feedback and limited research capabilities. Separate conversations may run concurrently under the restrictions in [Execution](EXECUTION.md). The platform has no general shell, arbitrary filesystem access, autonomous agent runtime, scheduler or cloud collaboration. Conversation UI supports recognized topologies; ordinary graphs remain usable in the editor.

Acceptance requires actual wired execution, inspectable inputs and outputs, persisted evidence and usable examples. Fixture tests establish behavior under controlled responses. Live quality, usability and owner acceptance require separate evidence. See [Feature inventory](FEATURE_MATRIX.md), [current status](STATUS.md) and [roadmap](ROADMAP.md).

The original requirements and historical scope remain in [PRD history](PRD_HISTORY.md).
