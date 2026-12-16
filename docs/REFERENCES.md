# Design references and provenance

Primary product inputs: owner discussion of 1D chat, electronic circuit metaphor, three video scenarios, explicit profile/context, in-node observability, output sinks and community components; previous project design documents (ROADMAP, ACCEPTANCE, ARCHITECTURE, DOMAIN_MODEL, HANDOFF) and screenshot of S002.1 workspace; provided Idea Generator demonstration transcript and earlier video scripts. Those are design inputs, not evidence that the new project works. No private personal details or original transcript copied into public examples.

Public technical references checked on 2026-12-16:
- [ComfyUI custom node properties](https://docs.comfy.org/custom-nodes/backend/server_overview): typed inputs/outputs, node schema and output-node execution. This is inspiration, not API compatibility; the actual ComfyUI backend reference is Python.
- [n8n execution types](https://docs.n8n.io/build/understand-workflows/understand-executions/types-of-executions.md): manual/partial execution including prerequisites.
- [n8n pin and mock data](https://docs.n8n.io/build/work-with-data/pin-and-mock-data.md): freeze data for testing. Our explicit pin semantics differ; do not assume production n8n semantics.
- [React Flow custom nodes](https://reactflow.dev/learn/customization/custom-nodes), [handles](https://reactflow.dev/learn/customization/handles), [validation](https://reactflow.dev/examples/interaction/validation): suitable UI primitives, not an execution engine.

No existing product's code or license is incorporated in this design package. No novelty or comparative performance claim. The references inform the proposed interface/contract rather than mandate imitation.
