# Node catalog

The runtime catalog is `GET /api/components`, built by `createRegistry` in [built-in components](../packages/components/src/index.ts) and [Human Interlock](../packages/components/src/human-interlock.ts). All built-ins below are version 1.0.0. Port types use the exact wire IDs in [the data registry](../packages/contracts/src/data.ts). The [component contract](COMPONENT_CONTRACT.md) defines presentation and validation.

## Shared behavior and limits

All node configuration and exposure settings are saved in the workflow definition. Completed outputs and inputs are local run evidence. The engine validates and stamps committed artifacts. Inference components perform provider calls. Human Interlock, Adaptive Interaction and profile review can wait for an operator action. Research nodes access authorized network destinations, and approved profile application writes local Knowledge. Inspect each manifest for capabilities and behavior. The Markdown Viewer offers explicit local copy and download in the UI.

The dock's generic presentations cover declared text, document and message editors and single text results. Selected Node can also show recorded inputs and text outputs. Nontext outputs are available in Inspector → Outputs. Provider and mode fields remain in the editor. Status and human control IDs are valid manifest metadata, but the dock renders run status and pending actions directly. No custom renderer registry exists.

## Standalone Researcher

[Researcher](RESEARCHER.md) uses Model Research Step, Web Search, Search Results to Context, Inspect Sources, Execution Date and Time, branch merges, LLM Inference and Markdown Viewer. The model supplies query filters and a source index through typed ports. Web Search Domain is an optional site filter. Empty searches the whole web, while `google.com` limits results to that site. Select the provider separately.

## Model-driven research

See [Model-driven research](MODEL_DRIVEN_RESEARCH.md) for the contract and manual acceptance procedure. Model Research Step exposes connected search and inspection tools through typed output ports. Search Results to Context converts snippets to attributed documents. Research History supplies recorded evidence, and Execution Date and Time supplies the local clock. The portable example is 33. These components use the generic node editor and recorded outputs. Model Research Step shows its connected tools in Node Focus.

## Capabilities

Each row lists purpose, ports, configuration and operator support. All fields are persisted with the definition. Unless specified, execution is deterministic, has no stream or human action, and only writes local run evidence. Example numbers refer to [portable workflows](../examples/workflows/).

| Type | Purpose and ports | Configuration and dock | Examples |
|---|---|---|---|
| `core.text` | Editable text source, no input → `text:text` | `text`; text editor and text result, both legacy defaults. Used for tasks and questions. | 01, 03, 07 |
| `core.prompt` | System instructions source, no input → `text:text` | `text`; declared text editor and result, with Prompt Library copy support. No default exposure. | 02, 03, 08 |
| `core.provider` | Symbolic local model reference, no input → `model:model-ref` | `profileAlias`; select provider in editor. No dock editor or result control. Does not call the provider. | 02–08 where Shared model is wired |
| `core.context` | Ordered context documents, no input → `context:context` | `documents` with source ID, label, text and sensitivity; declared document editor. Hashes computed on execution. No default exposure. | 02, 08 |
| `core.memory` | Explicit user and assistant messages, no input → `messages:messages` | `messages`; declared message editor. No implicit conversation history or default exposure. | 02 |
| `core.join-text` | Join multiple required `items:text` → `text:text` | No fields or declared dock controls. Selected Node shows recorded text. Wire order determines joining with blank lines. | 04 |
| `core.context-from-text` | Wrap required `text:text` → `context:context` | `label`, `sensitivity`; edit in canvas. No declared dock editor or nontext result view. Computes document hash. | 03, 07, 08 |
| `core.merge-context` | Concatenate multiple `items:context` → `context:context` | No fields or declared dock controls. Ordered inputs retain duplicates. Inspect documents in Outputs. | 08 |
| `core.context-to-text` | Required `context:context` → `text:text` | No fields or declared dock controls. Serializes context as JSON text; selected recorded text is readable. | No built-in workflow |
| `core.llm` | Required `input:text`, optional `system:text`, multiple `context:context`, `memory:messages`, `model:model-ref` → `response:text` | `modelMode`, `profileAlias`, `systemMode`, `systemPrompt`; declared system editor and default response result. Connected system/model override inline fallbacks. One bounded provider call, streamed when configured. | 01–08 where inference is used |
| `core.markdown` | Required `text:text` → no output | No fields; declared text input result. Displays committed Markdown and can preview an upstream stream. Local copy/download actions. | 01, 03, 06, 07, 08 |
| `core.human-interlock` | Required `proposal:text` → `approved:text` after action | `mode` is approval, review or response in the editor. Pending actions appear automatically in the dock. Durable wait and explicit single-use action. No inference. | 06, 07 |

The `task` and `json` data types exist in the type registry but have no dedicated built-in source or dock editor. Profile and file sources are documented in the C004.1 section below. Tool, Python and parallel execution components are unavailable. The [community example](../packages/components/src/community-example.ts) is trusted source code for manual registration, outside the default catalog.

## Source and verification

- [Component definitions](../packages/components/src/index.ts) and [human component](../packages/components/src/human-interlock.ts) contain schemas, ports and handlers.
- [Context tests](../tests/unit/context.test.ts), [human tests](../tests/unit/human-interlock.test.ts), [operator tests](../tests/unit/operator.test.ts) and [graph tests](../tests/unit/graph.test.ts) verify contracts.
- [Integration tests](../tests/integration/circuit.test.ts) cover examples, provider requests and type validation. [Interlock integration](../tests/integration/interlock.test.ts) and [restart test](../tests/integration/interlock-restart.test.ts) cover durable actions.
- [Operator browser tests](../tests/e2e/operator.spec.ts) cover dock behavior with local fixtures.

## C003.8 presentation

All registered components use the shared circuit shell and Node Focus. Supported fields render through the existing editors. Inference previews show actual partial or committed text. Human components reuse the durable interaction controls. See [Interactive workspace](INTERACTIVE_WORKSPACE.md) for examples and extension limits.

## C003.9 sources

| Component | Output | Editing |
|---|---|---|
| Number | core.number@1.0.0 | Finite value, optional bounds, step and slider |
| Boolean | core.boolean@1.0.0 | Explicit toggle |
| Sampling Settings | core.sampling-config@1.0.0 | Optional sampling fields and numeric input exposure |
| Inference Settings | core.inference-options@1.0.0 | Token limit, stop, effort and optional typed inputs |

LLM Inference accepts optional sampling and options inputs. See [Inference configuration](INFERENCE_CONFIGURATION.md).

## Node Library and metadata

Open Nodes on the navigation rail. Preview is the default view. List and Preview, bookmarks and expanded categories are stored in the browser. Search matches names, IDs, categories, descriptions, tags and registered port types. Select a preview to add a node, or drag it onto the canvas. The details button opens usage, author, version, effects, limitations and port information without adding anything. Hover a port for its purpose and fallback.

Drag a port into empty canvas space to discover compatible components. Choose a specific port to add and connect it. Configurable ports are labeled and are exposed only after the explicit selection. Compatibility uses the exact registered wire type. No conversion is inserted automatically.

The [component contract](COMPONENT_CONTRACT.md#component-metadata-and-discovery) defines the metadata and legacy fallback. The [development guide](COMPONENT_DEVELOPMENT.md#document-and-verify-a-component) describes registration and acceptance. The source example is manually registered and is outside the default catalog.

## C003.10 structured data and control flow

All components below are registered at version 1.0.0. Their manifest descriptions, examples, limitations and port types are available in Node Library previews. See [Conditional execution](CONDITIONAL_EXECUTION.md) for scheduling and authoring rules.

| Component | Ports and behavior |
|---|---|
| Structured Value | Configured bounded JSON → structured value. |
| Structured Inference | Text and optional context → validated structured value. One provider call, with local instructions or OpenAI native schema mode. |
| Field Extractor | Structured value → selected value and the configured typed output. Missing fields and mismatches fail. |
| Comparator | Two numbers → Boolean. Supports equality and numeric ordering. |
| Boolean Logic | Boolean left and optional right → Boolean. AND and OR require right, NOT uses left. |
| Numeric Answer Check | Text and expected number → Boolean. Recognizes a leading number or x = number. Reasoning requires separate evaluation. |
| Conditional Route · text / structured / context-branch | Data and Boolean → selected true or false output. |
| Branch Merge · text / structured | Two optional inputs → one active result. Two active inputs fail. |
| Loop State | Initial structured value → current state, one-based index and index text. Requires a declared feedback scope. |

The registry also exposes the versioned core.structured-json@1.0.0 type. Existing wire IDs remain unchanged.

## C003.10.1 adaptive components

| Type | Ports and behavior |
|---|---|
| `core.adaptive-interaction` | Structured spec and optional task, feedback and state → structured choice result. Suspends for a validated workflow-defined action. Optional configuration selects visible state fields and progress. The spec can hide the redundant Cancel run button with `showCancel` while retaining workspace Stop. |
| `core.structured-to-text` | Structured data → serialized text. Includes the entire input. |
| `core.text-equals` | Text → Boolean equality against a configured literal. Case sensitive. |
| `core.object-update` | Structured state and optional event, patch and Boolean match → updated structured state. Applies bounded ordered scalar rules. |

All are version 1.0.0. See [Adaptive interaction](ADAPTIVE_INTERACTION.md) for authoring and limitations.

## C004.1 knowledge sources

| Type | Contract |
|---|---|
| `core.human-profile` | Select one local profile section. No inputs → `context:context`. Private selection requires acknowledgment. |
| `core.local-text-file` | Select one explicitly imported text resource. No inputs → `context:context`. Refresh in Knowledge. Maximum 128 KiB. |

Both are version 1.0.0. Their manifest metadata drives Node Library discovery. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).


## C004.2 knowledge components

Profile Interview Source selects a revision-bound local profile. Update Knowledge Draft merges validated model suggestions. Profile Change Proposal prepares inert changes. Review Profile Changes records a human selection. Apply Profile Changes applies the verified selection transactionally. Each component exposes its contract and limitations in Node Library. See [Know Thyself](KNOW_THYSELF.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

## C005.2

`community.position-comparator@1.0.0` accepts two structured position objects and produces original positions, classification, a Boolean reversal flag and readable text. It performs no inference. See [Component Workshop](COMPONENT_WORKSHOP.md).

## Conversation Viewer presentation

`core.conversation-viewer` accepts and returns committed conversation state.
The `layout` field selects `timeline` for chronological messages or
`participants` for columns grouped by round. The editor provides descriptions
and layout previews. This setting changes presentation only. See
[CW.2.3](CW_2_3_REVIEW.md) for usage and acceptance.

## Markdown artifacts

[Markdown Artifact Version and Prepare Markdown Proposal](MARKDOWN_ARTIFACTS.md) read pinned local versions and prepare inert revision-bound changes. Review and apply a proposal in Node Focus.

## Web research

[Web Search and Inspect Sources](WEB_RESEARCH.md) provide bounded public search, attributed retrieval and model context in ordinary graphs and opt-in chat turns.

The context-branch route and merge select one context collection using a Boolean. See [Graph-driven chat workspace](GRAPH_DRIVEN_CHAT.md) for wiring and limits.
