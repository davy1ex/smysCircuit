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

The optional specification field `showCancel` controls the shared Cancel run button. It is visible by default. Hiding it changes presentation only. The workspace Stop control remains available.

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

The corrected examples show one multiline input, Continue and End session. Continue sends the complete submission through Structured Inference for interpretation. The classifier returns independent intentions for answers, assistance, preference changes, advancement, corrections and termination. The evaluator receives the state, classified intentions and original submission. It supplies the next presentation and feedback. Explicit End session stops without inference and retains any draft as an end note. An interpreted end request is evaluated with any accompanying answer or instructions before termination.

Brain Gym stores `canonicalTask` and `expected` separately from the displayed `task`. An accepted language change updates the stored language. The evaluator receives the canonical problem and current language on subsequent turns and is instructed to preserve the equations and requirements in the displayed task. A requested topic or difficulty change routes to a separate exercise-generation branch that supplies the new numeric criterion. Ordinary presentation and feedback use a smaller schema without numeric or Boolean assessment fields. The assessment uses a named result of correct, incorrect, incomplete or other. A numeric check and positive reasoning assessment are both required for completion. Answers and assistance have independent counters. A mixed submission can increment both.

The tutor permits eight interactions and at most 17 model calls including generation. The progress bar shows submitted answer attempts out of the maximum possible eight. Assistance uses interaction capacity without incrementing answer attempts. The separate interaction count and other counters appear in Session state. Lowering the run budget can stop a run sooner. Human waiting is excluded from active duration.

Adaptive Interview uses the same interpretation and presentation composition for two questions, corrections, language changes and advancement. It now requires a configured provider. Its ten-iteration limit and 20-call ceiling bound the session. Explicit End session uses no provider call. Both examples require owner approval before live inference.

Model output can be wrong or malformed. Invalid structured output fails without repair or retry. Numeric checking recognizes a leading decimal or `x = number`; reasoning and translation quality depend on the model. The canonical task and expected answer remain available for inspection even if a model mistranslates the presentation. A positive evaluation is not independent proof of understanding. Live model quality and provider compatibility remain unverified.

## Live acceptance correction

See the [recorded diagnosis](C003_10_1_LIVE_DIAGNOSIS.md) for the observed request, response and state transition.

The owner’s saved interaction showed an explicit Clarify question action with the text `пиши на русском`. The classifier was inactive because only the separate free-text action routed to it. The evaluator returned a Russian task and feedback with the original expected number. The state update copied feedback but copied task only for language, topic or difficulty actions. It retained language English. The next pending request therefore displayed the original English task and Russian acknowledgment. The requested language was acknowledged in feedback and was not persisted.

The correction routes supplementary text with every non-termination action through interpretation, preserves the canonical problem, and stores accepted language independently of the selected action. Both examples share the same workflow composition. The generic action contract remains available for approval and other deterministic decisions. The optional `showCancel` presentation setting defaults to visible and lets these examples omit the redundant Cancel run button. Stop remains available in the workspace.

## Extension

A trusted source component can declare human behavior and implement `requestInteraction` and `resume` through the [component contract](COMPONENT_CONTRACT.md). Register it through the existing registry and supply manifest documentation, typed ports, configuration validation and deterministic tests. Return a validated specification when using the shared adaptive controls. Use the runtime-provided interaction identity and never execute model-suggested actions automatically. See [component development](COMPONENT_DEVELOPMENT.md) for registration and trust boundaries.

A community author can construct a different adaptive workflow using the existing components and specifications without application-specific frontend or scheduler code. The current surface supports text fields, actions, scalar state and progress. Specialized widgets, persistent human profiles, external tools and arbitrary action handlers require separate reviewed changes. Know Thyself, Deep Query, Copium Detector, Chat Reconstructed and Editorial Machine can reuse explicit state and interaction patterns. Their full product workflows remain future work.

## Examples and evidence

The original C003.10.1 traces below describe the earlier workflow definitions. The correction traces record the current definitions using deterministic loopback fixtures.

- [Corrected tutor trace](images/c003101/correction-tutor-trace.json)
- [Corrected interview trace](images/c003101/correction-interview-trace.json)
- [Tutor in Russian](images/c003101/correction-tutor-russian.png) and [interview in Node Focus](images/c003101/correction-interview-focus.png)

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

## Structured response correction

A later live off-topic submission reached the evaluator successfully. Its JSON contained `expected: null` and `correct: null`. The declared schema required a number and a Boolean, so validation stopped the run. The ordinary presentation branch now omits both fields. The numeric expected answer is requested only when generating a replacement exercise. The existing strict validator and no-retry behavior remain unchanged. Live model compliance with the smaller schema remains unverified.
