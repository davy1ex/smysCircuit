# Adaptive human interaction

SMYS Circuits supports workflow-defined human actions on the existing sequential executor. Brain Gym v3 and Adaptive Interview are editable examples of the same contract. Human Interlock 1.0 remains available with its original approval, review and response modes.

## Architecture

Computational nodes transform data. Human nodes present a task and suspend until an operator makes an explicit choice. Both use the component registry, typed ports, normal artifact provenance and the same frozen workflow snapshot. The canvas, Operator Dock and Node Focus share the pending request and in-memory drafts. Opening or closing a view never submits an action.

The runtime owns interaction identity and continuation. A component supplies a request and resumes with the validated action. SQLite stores the pending request and continuation before the run releases its execution stack. The global slot remains occupied. A restart restores a waiting request without repeating earlier calls. An interrupted active call is never retried automatically. Actions are single-use and bound to the workflow, run and request. Cancellation terminates the run. Node-only execution and pins cannot bypass a human boundary.

## Specification

`core.adaptive-interaction@1.0.0` takes a required structured `spec` and optional `task` text, `feedback` text and `state` structured object. The latter inputs override the corresponding presentation values. The shared schema is in [adaptive contracts](../packages/contracts/src/adaptive.ts).

```json
{
  "title": "Requirements review",
  "instructions": "Review the proposed requirement.",
  "task": "Should the export include a summary?",
  "context": "The current export contains only the source.",
  "feedback": "The earlier proposal omitted the summary.",
  "progress": {"current": 1, "total": 3, "label": "Questions"},
  "state": {"section": "Export"},
  "fields": [{"id": "text", "label": "Revision notes", "maxLength": 2000}],
  "actions": [
    {"id": "approve", "label": "Approve", "presentation": "primary"},
    {"id": "revise", "label": "Request revision", "requiredFields": ["text"]}
  ]
}
```

Fields have stable IDs, labels, optional placeholders, a required flag and a length limit. Actions have stable IDs, labels, optional descriptions, an enabled flag, required field IDs and primary, secondary or danger presentation. Defaults are applied by the schema. IDs must be unique within each collection and references must exist. At least one action must be enabled. The specification allows up to 20 actions and 20 multiline fields. Presentation metadata has no execution authority.

The component exposes only the state fields named in its comma-separated `stateFields` configuration. An optional `progressField`, `progressTotal` and `progressLabel` derive progress from a numeric state value. Only explicitly named scalar values are displayed. Avoid exposing answers, private data or internal identifiers in presentation fields. The complete input remains local execution evidence.

The UI sends a choice such as `{"action":"choose","id":"revise","values":{"text":"Include the summary."}}`. The runtime rejects unknown or disabled actions, unknown fields, missing required values, stale requests and duplicate submissions. The output is structured JSON such as `{"action":"revise","values":{"text":"Include the summary."},"text":"Include the summary.","interactionId":"<runtime identity>"}`. The identity is assigned by the runtime. Cancel run is a runtime operation and does not produce a successful choice. An authored end action can instead produce a normal result with an explicit termination reason.

## Authoring

1. Create a Structured Value with the specification above and connect it to Adaptive Interaction.
2. Connect its result to Field Extractor to read the action, text or another field. Use Text Equals and Conditional Route to branch on an action. Branch Merge joins mutually exclusive results.
3. For adaptive sessions, initialize a structured object, connect Loop State and declare a finite feedback scope. Use Object Update for explicit state changes and a Boolean field as the stop condition. The loop carries only the declared state source.
4. Use Structured Inference on the free-text branch when classification is useful. Validate the output against an explicit schema. Give ambiguous and off-topic classifications their own handling. Direct actions already contain an ID and need no classification.
5. Expose relevant text inputs and results in the Operator Dock. The shared human request appears automatically while waiting. Inspect earlier requests in Previous interactions, Results or Node Focus.

[Object Update](../packages/components/src/adaptive-data.ts) copies a base object and applies ordered scalar set or increment rules. References can read state, event, patch or a Boolean match. Conditions use exact equality. Rules see preceding updates to state. Missing required references and nonnumeric counters fail. Text Equals compares a configured literal. Structured to Text serializes the connected value. These operations have no external side effects.

## Session and budgets

Brain Gym v3 generates a numeric exercise, evaluates explicit actions, and carries task, feedback, language, difficulty and counters in Loop State. Check Answer increments answers. Incorrect numeric answers and evaluator-reported incorrect answers increment incorrect. Hint, explanation and clarification increment assistance. Every accepted action increments interactions. Free text is classified only on the authored message branch. Language, topic and difficulty changes update state through the workflow. Completion requires both a matching numeric check and a positive reasoning assessment. End session records early termination and bypasses inference.

The tutor permits eight interactions, with at most 17 model calls including initial generation and classification. Lowering the run budget can stop a run sooner. Runtime call counts and active duration are independent of answer and assistance counters. Human waiting is excluded from active duration. The interview uses two questions, supports correction and clarification, and produces a structured summary without model calls. Its ten-iteration limit also bounds repeated clarification.

Model output can be wrong or malformed. Invalid structured output fails without repair or retry. Numeric checking recognizes a leading decimal or `x = number`; conceptual reasoning is evaluated by the configured model. A positive evaluation is not independent proof of understanding. The examples require author review when changing the topic or expected answer. Free-text classification quality and live provider compatibility remain unverified.

## Extension

A trusted source component can declare human behavior and implement `requestInteraction` and `resume` through the [component contract](COMPONENT_CONTRACT.md). Register it through the existing registry and supply manifest documentation, typed ports, configuration validation and deterministic tests. Return a validated specification when using the shared adaptive controls. Use the runtime-provided interaction identity and never execute model-suggested actions automatically. See [component development](COMPONENT_DEVELOPMENT.md) for registration and trust boundaries.

A community author can construct a different adaptive workflow using the existing components and specifications without application-specific frontend or scheduler code. The current surface supports text fields, actions, scalar state and progress. Specialized widgets, persistent human profiles, external tools and arbitrary action handlers require separate reviewed changes. Know Thyself, Deep Query, Copium Detector, Chat Reconstructed and Editorial Machine can reuse explicit state and interaction patterns. Their full product workflows remain future work.

## Examples and evidence

- [Brain Gym v3](../examples/workflows/13-brain-gym-v3.json) and [Adaptive Interview](../examples/workflows/14-adaptive-interview.json) are portable definitions.
- [Tutor trace](images/c003101/tutor-trace.json) records actual deterministic fixture requests, actions and final state.
- [Interview trace](images/c003101/interview-trace.json) records corrections and continuation.
- [Budget and termination](images/c003101/budget-and-termination.json) records an early end and a limited run.
- [Acceptance guide](ACCEPTANCE.md#c003101-adaptive-interaction) links screenshots and manual procedures.

Drafts survive ordinary view switching while the editor is mounted. Browser reload restores the pending request and submitted history, and discards unsent drafts. No persistent human profile or implicit conversation history is created.

## Design reference

[Lu Wilson, Beyond Chat: Bringing Models to the Canvas](https://gotopia.tech/sessions/3532/beyond-chat-bringing-models-to-the-canvas) motivates direct interaction with computational objects. The implementation retains React Flow and the existing runtime.

## Validation examples

The specification above is valid. The action `{"action":"choose","id":"revise","values":{"text":"Add a summary."}}` is valid for that specification. The following choices are rejected before continuation.

- `{"action":"choose","id":"revise","values":{}}` omits a required field.
- `{"action":"choose","id":"delete","values":{}}` names an unknown action.
- `{"action":"choose","id":"approve","values":{"other":"x"}}` supplies an unknown field.

A specification with duplicate IDs, no enabled actions or a required field reference that does not exist is invalid. A valid choice also requires the current single-use request identity. Resubmitting it after continuation is rejected.
