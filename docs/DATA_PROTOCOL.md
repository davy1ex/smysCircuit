# Data protocol

The source of truth is packages/contracts/src/data.ts, index.ts and request.ts. Runtime types are Zod schemas in DataTypeRegistry. The server exposes descriptors through GET /api/data-types. The browser applies compatibleTypes to those descriptors. The server validates again.

| Wire ID | Value |
|---|---|
| text | String up to 262144 characters |
| context | Ordered array of up to 200 resolved documents |
| messages | Up to 100 explicit user or assistant messages with content |
| model-ref | String symbolic provider alias, up to 200 characters |
| json | JSON value |
| task | JSON-valued object, reserved without task-specific validation |

Builtins have version 1.0.0 and legacy wire IDs. Custom types use namespace.name@semver. Compatibility requires identical wire ID, connection kind and exact policy. Only value connections are accepted by the component registry. Port roles and cardinality are separate from data types. Enabled edges supply inputs in order then ID order. Disabled edges are ignored for execution and topology. Single ports accept at most one enabled edge.

Context configuration has documents with sourceId, label, text and sensitivity. Resolved documents add a lowercase SHA-256 contentHash of UTF-8 text. makeContextDocument computes it in the application. The executor verifies context hashes at commit. Source IDs must be unique within an editable source. Merge retains duplicates across sources and preserves order. Context From Text wraps text and preserves private input sensitivity. Context to Text emits indented JSON. Join Text joins with blank lines. No implicit coercion occurs.

## Request trace

The inline document editor writes core.context configuration. Its handler resolves and hashes documents. The engine validates and commits the artifact with producer identity, sensitivity and input artifact IDs. Enabled connections deliver that artifact to core.llm. The handler flattens context collections in wire order and passes explicit context to infer. buildChatPayload serializes it into the final user message with the prefix `Context protocol v1\n` followed by compact JSON containing request and additionalContext. System instructions are a separate system message and explicit memory follows as user/assistant messages. Without context the final user message is plain text. The adapter sends the same body recorded by the inspector.

A sanitized example of the actual request format is available in [fixture evidence](images/c0022-isolation.json). Deterministic construction and escaping are tested in tests/unit/context.test.ts and tests/integration/circuit.test.ts. Role separation does not eliminate prompt injection.

## Compatibility and provenance

Legacy core.context config with only text migrates to one normal-sensitivity document with a stable legacy node ID. A historical string context artifact is converted in memory on delivery. Stored history is unchanged. Artifacts have UUIDs and immediate input references. Sensitivity propagates through inputs and context values. General artifacts do not have a content hash. New custom types require source registration before component registration.

## Example from the loopback fixture

The Context Laboratory request includes the following resolved document within additionalContext. The complete payload and the disconnected request are in [fixture evidence](images/c0022-isolation.json).

```json
{
  "sourceId": "notes-weather",
  "label": "Weather station",
  "text": "The fictional station recorded heavy rain on four days.",
  "sensitivity": "normal",
  "contentHash": "1200aabd40e0d7521fb3463ce48d0e27ccbcca63355d7b447026232e4192df06"
}
```

## C003 TEXT interaction

Human Interlock uses existing TEXT ports. Its output preserves the exact approved or submitted text and inherits input sensitivity. Brain Gym converts the original exercise to an explicit context document and sends the human answer as the evaluator request. No TASK schema or hidden conversation is required.

## C003.9 typed values

The registry adds `core.number@1.0.0`, `core.boolean@1.0.0`, `core.sampling-config@1.0.0` and `core.inference-options@1.0.0`. Numbers must be finite and Booleans remain explicit. Structured values use strict schemas and JSON serialization. Compatibility remains exact. See [Inference configuration](INFERENCE_CONFIGURATION.md) for field ranges and composition.

## C003.10

The versioned structured JSON type is bounded and validated without coercion. Structured Inference supports a documented JSON schema subset and retains original responses on validation failure. See [Conditional execution](CONDITIONAL_EXECUTION.md) for schema and serialization limits.

## Adaptive interaction data

The specification and result travel as bounded `core.structured-json@1.0.0` artifacts. Their additional schemas are defined in [adaptive contracts](../packages/contracts/src/adaptive.ts). The runtime assigns identity and validates choices against the pending specification. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## Knowledge provenance

A resolved Context document may include `provenance` with kind, resourceId, optional sectionId and revision. The content hash still covers UTF-8 text. The existing ordered Context protocol and user-message envelope carry this metadata. Source content remains data. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).


## C004.2 profile review

Profile proposals remain structured values. A review action selects section IDs and edited content. The runtime validates these against the pending proposal. Interview artifacts retain private sensitivity through their explicit inputs. See [Know Thyself](KNOW_THYSELF.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.
