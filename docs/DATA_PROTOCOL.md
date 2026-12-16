# Data protocol

This document specifies component connections and values. The shared implementation lives in `packages/contracts/src/data.ts` and `request.ts`.

## Independent concepts

| Concept | Meaning |
|---|---|
| Data type | The validated value carried by a port |
| Port role | How the receiving component uses a value, such as input, system or memory |
| Connection kind | Value, resource or control. Only value connections execute in this slice |
| Cardinality | A port accepts one value or an ordered sequence of values |
| Execution state | Activity of a run or node attempt, independent of value type |
| Artifact | Immutable committed output with producer identity, sensitivity and input artifact references |

System instructions, user requests and textual responses all use `text`. Their destination ports determine their roles. Connections do not infer meaning from canvas position. An artifact's ID and source identify its committed producer. Derived references point to immediate input artifacts.

## Types and compatibility

Existing wire IDs remain `text`, `context`, `messages`, `model-ref`, `json` and the reserved `task`. Their definitions have namespaced IDs such as `core.context` and version `1.0.0`. New wire IDs use `namespace.name@version`. TEXT is UTF-8 text, CONTEXT is ordered resolved documents, MESSAGES is explicit user/assistant history, MODEL_REF is a safe local alias, and JSON is a structured JSON value. TASK remains reserved for future execution.

Each definition supplies a Zod runtime schema, JSON serialization, connection kind, exact compatibility policy, name, description and optional presentation metadata. The registry exposes JSON schemas at `GET /api/data-types`. The editor and server share the exact-identity compatibility rule. The server validates graph connections and validates every output before committing it. Values are never implicitly coerced. Resource and control execution, NUMBER, BOOLEAN, FILE, IMAGE, TABLE, TOOL_REF and typed collections remain extension points.

## Context protocol v1

A context value is an ordered array of documents with `sourceId`, `label`, `text`, `contentHash` and `sensitivity` (`normal` or `private`). Hashes are lowercase SHA-256 of UTF-8 text. The application computes hashes and checks them at commit. A document contains resolved text, never an unresolved path. An empty array is valid. Source IDs identify documents within their source. Artifact provenance identifies the producing attempt and immediate input artifacts.

Context configuration stores editable documents without hashes. The Context component resolves them on execution. Legacy C002 string configurations migrate to one document with a stable source ID and normal sensitivity. Historical string-valued context artifacts are upgraded in memory when delivered, retaining their original artifact identity. Historical records are unchanged.

Context From Text wraps explicit text with a label and sensitivity. Private input remains private. Merge Context concatenates collections by connection order and then edge ID, ignoring disabled edges. It preserves duplicates, boundaries and metadata. Reordering source connections changes their explicit order. Context to Text emits indented JSON with all document fields and retains artifact provenance and sensitivity. No operation invokes a model.

Future file readers, directory readers, Human Profile components, researchers and reviewed community sources can emit the same array of resolved documents with appropriate sensitivity and artifact provenance. They require their own approved capability design. None are implemented here.

## Messages and provider request protocol v1

MESSAGES is ordered explicit user and assistant messages. System instructions use a separate TEXT port. Tool calls and multimodal content require a future versioned message contract. No global memory or automatic history is loaded.

`buildChatPayload` constructs the exact OpenAI-compatible JSON body. It emits `model`, `stream` and `messages`. Messages contain the nonempty resolved system instruction first, explicit history next, and the current user request last. With nonempty context the final user content is the literal prefix `Context protocol v1\n` (where `\n` denotes a line feed) followed by compact JSON with keys `request` and `additionalContext`. The latter contains the ordered full documents. JSON escaping preserves document boundaries and arbitrary text. Without documents the final user content is the original request. Disconnected ports contribute nothing. Context never enters the system role. Role separation alone does not prevent prompt injection.

The adapter sends this body and records it for the Raw inspector. Authorization headers and credentials are excluded. Explicit replay uses recorded inputs with current settings. Pins retain their original artifact and provenance.

## Extensions

Register a reviewed type on the component registry's `types` before registering components that use its wire ID. Define producers and consumers with matching ports and schemas. The scheduler uses the registry interface and needs no type-specific dispatch. See [the source example](../packages/components/src/community-example.ts) and [component contract](COMPONENT_CONTRACT.md). Installation is manual source review and registration.
