# Component contract

The actual interfaces are in packages/component-sdk/src/index.ts and packages/contracts/src/index.ts. ComponentDefinition contains manifest, config and execute. The manifest declares exact identity, ports, fields, defaults, configSchema, behavior and capabilities. The Zod config schema is authoritative for validation. The JSON configSchema is manually supplied metadata.

ComponentContext contains nodeId, config, ordered inputs, AbortSignal and services. Services include optional infer and node-scoped read-only knowledge for declared resource sources. A handler returns a record of ArtifactValue objects keyed by output port. The engine validates and stamps committed outputs. Inputs are resolved from committed artifacts only. Readonly types do not provide runtime isolation.

ComponentRegistry rejects duplicate identities, unknown types, duplicate ports and non-value connection kinds. RegistryPort exposes get, catalog and types. Components are registered in source. The engine uses registry dispatch and capability metadata, with special handling for inference planning and the Markdown sink. It does not switch on core component IDs.

Only llm is a declared capability today. A generic field renderer exists for the supported field kinds. Custom renderers, effect services and control-flow execution are not implemented. Human behavior uses the durable interaction contract. See [development guide](COMPONENT_DEVELOPMENT.md) for practical steps and limitations.

## C003 interaction contract

Human behavior declares no inference capabilities. A registered component supplies requestInteraction and resume. The engine persists the request and invokes resume only for a valid explicit operator action. The component returns typed outputs through the normal validation and commitment path. See [Human interaction](HUMAN_INTERACTION.md).

## C003.5 operator controls

A manifest may declare an `operator` list. Input controls reference a field with a text, documents or messages editor. Result controls reference a single text input or output port. Status and human control IDs are validated metadata. The dock displays run status and pending interactions directly. The registry checks references. Workflow nodes optionally store control IDs, labels, order and result collapse preferences. Provider fields cannot be exposed as input controls.

## C003.5.1 default presentations

A manifest input or result may set `defaultExposure` for legacy workflows whose nodes have no exposure configuration. The built-in defaults cover ordinary text input and model response. System instructions, context and messages have no default exposure. Explicit node settings, including an empty list, remain authoritative. Node can inspect declared presentations independently of exposure, with sensitive editors behind a disclosure. Human actions are always available while waiting.

## Current operator presentation boundary

The source of truth for the interface is `OperatorControl` and `Manifest` in [contracts](../packages/contracts/src/index.ts). [ComponentRegistry.register](../packages/component-sdk/src/index.ts) checks unique control IDs, compatible field references, single text result ports and human behavior for human controls. [Graph validation](../apps/server/src/modules/workflows/domain/graph.ts) checks each node's exposure IDs and permits collapse only on results.

| Declaration | Current behavior |
|---|---|
| `{id, kind:'input', field, editor?}` | Edits a declared text field, or documents/messages with the matching editor and field kind. A wired override is shown as connected. |
| `{id, kind:'result', port, direction}` | Reads a single text port from a succeeded attempt. An upstream stream may be previewed as uncommitted. |
| `{id, kind:'status'}` | Valid metadata. The dock renders execution status from the run, without a separate status control renderer. |
| `{id, kind:'human'}` | Valid for human behavior. Pending interactions render independently of exposure through the shared human view. |

Input and result controls can carry `defaultExposure`. The dock uses these defaults only when every node lacks the `operator` property. Explicit arrays, including empty arrays, take precedence. Workflow authors store `controlId`, `label`, `order` and optional result `collapsed` on each node. Settings are portable and revisioned. Dock size and visibility are browser preferences.

[OperatorDock and ExposureEditor](../apps/web/src/features/operator-workspace/index.tsx) consume the catalog, graph, selected node, run and action callbacks from [Bench](../apps/web/src/pages/workbench/editor.tsx). Follow Run uses observed attempts. Node uses the selected component's manifest fields and recorded data. Text outputs can be rendered as Markdown. Context, messages and system editors use disclosures in Operate. Other input values can be inspected through disclosures or the Inspector. The dock's built-in sensitivity handling recognizes documents, messages, the system override and `core.prompt`. Custom text fields do not have a general sensitivity annotation. Review defaults before exposing them.

## C003.6 result inspection

Results reads scheduled attempts and their recorded outputs for every component type. Sinks can display their recorded inputs. The optional model filter uses the registry's `llm` capability. Attempt labels and component identities are captured at run creation for historical browsing. Older records fall back to the current node label or ID. Node shows current manifest fields separately from run evidence, including the recorded provider request where present. Private artifact values require an explicit disclosure. No additional component contract or execution path is required.

The [execution engine](../apps/server/src/modules/execution/application/engine.ts) resolves committed artifacts into `Attempt.inputs`. Provider deltas are buffered into `Attempt.partial` and events. Successful validation commits `Attempt.outputs` and clears the partial. Failed or cancelled partial text remains uncommitted. Historical runs are read from local snapshots, and stale labels reflect the current definition revision. Raw request evidence may contain sensitive text. The Inspector provides deliberate access to it.

Human components return `HumanRequest` with kind `human`, a supported mode and a typed value. `HumanInteraction` renders the request and submits a `HumanAction`. `Engine.act` checks the action schema, workflow/run/request identity, pending state and mode before calling `resume`. SQLite records the action and continuation. Repeated actions fail. See [human interaction](HUMAN_INTERACTION.md).

There is no plugin renderer registry or arbitrary component JSX in manifests. New control kinds, specialized editors, structured result views or new human action modes require reviewed changes to shared contracts and frontend rendering. New action semantics also require server validation and persistence review. The canvas `renderer: 'markdown'` selector does not register a dock renderer.

## State ownership

The `update` callback in `Bench` applies field edits through the workflow persistence hook. `ExposureEditor` updates the node's portable exposure array through the same revisioned path. The workspace stores dock preferences by workflow ID in browser storage. `HumanDraftProvider` keeps unsent answers by interaction ID while the Bench is mounted. A custom field editor would need to call the existing update path and respect connected overrides. It must not maintain a second graph or submit a human action on edit.

## Presentation frames

Group Frames are document metadata outside the component registry. They declare no manifest, ports, capabilities, operator controls or execution handler. Components retain their existing contracts inside frames.

## Monitor presentation

Registered components participate through their existing manifest ports, capabilities, attempts and artifacts. Monitor Mode adds no component execution hooks. The generic canvas presents status and bounded inference previews.

## C003.8 presentation

The shared circuit shell renders manifest fields and typed ports. Node Focus uses the same manifest, current configuration, run attempt and human action callbacks. Its field renderer is [ConfigField](../apps/web/src/shared/config-editors/field.tsx). Connected overrides remain read-only. Recorded configuration is fetched explicitly from the immutable run snapshot. The [Node Focus](../apps/web/src/features/node-focus/index.tsx) layout adapts to inference, text, Markdown and human components.

Custom registered components using existing field kinds and text artifacts inherit these surfaces. New field kinds or specialized widgets require reviewed frontend and contract changes. The manifest cannot supply arbitrary JSX. Presentation never initiates inference on edit.
## Canvas presentation

The shared [canvas layout contract](COMPONENT_DEVELOPMENT.md#canvas-component-layout) governs core and community cards. Manifest fields and typed ports feed the existing renderer. Expansion opens the shared Node Focus workspace with the same editing and human-action state. Streaming and semantic zoom preserve node geometry and wire endpoints.

## Optional parameter ports

A manifest may declare parameterPorts with stable IDs, field keys and registered types. Nodes expose a subset with exposedInputs. manifestForNode resolves the active ports. Components validate connected values against their own schemas and retain local configuration as fallback.

## Component metadata and discovery

Details opens bundled catalog, contract and development guides for their repository references. HTTPS references open on explicit selection. Other local references are displayed as paths for review.

The registry manifest is the source for the Node Library, canvas ports and component details. Its existing `label`, `category`, `description`, `typeId` and `version` identify and describe the component. Each input and output may include `description` and `fallback` alongside its existing `id`, exact registered `type`, `required` and `multiple` flags. An omitted `required` or `multiple` means optional or single-valued respectively. Parameter ports may include the same descriptive fields and are exposed per node.

`documentation` contains `tags`, `examples`, `author`, `sideEffects`, `limitations` and an optional `documentation` reference. Examples are concise usage instructions. Effects describe behavior such as sending data to a configured provider or waiting for an operator. An empty effects list declares no effects. `presentation.accent` optionally selects cyan, violet, amber, neutral or green. The shared canvas and preview use the same accent and type colors.

Existing source definitions without these fields remain valid. Registration supplies generic port descriptions and marks missing authorship as Unspecified, with a documentation limitation. No workflow migration is required. Authors must replace fallback metadata with accurate descriptions before a new component is accepted. Versions remain the existing manifest versions.

The library renders manifests as lightweight read-only markup. It includes declared parameter ports as configurable and connects them only after explicit selection and exposure. Search uses names, IDs, categories, descriptions, tags and port types. Details show usage, effects and limitations without creating a node. Library preferences and bookmarks are local browser settings.

## C003.10 control metadata

An optional `inputPolicy: 'one-active'` permits a merge to receive only the connected inputs that produced values. The handler must reject more than one active value. Optional output ports use `required: false`. A `loopState` manifest identifies the state boundary for a declared scope. The scheduler retains execution authority. See [Conditional execution](CONDITIONAL_EXECUTION.md).

## C003.10.1 adaptive interaction

Human components may return a validated optional `specification` with the existing request. The runtime validates `choose` actions against the persisted specification before calling resume. The component context supplies the runtime interaction ID on resume. The legacy Human Interlock contract remains unchanged. See [Adaptive interaction](ADAPTIVE_INTERACTION.md) for the schema, limits and examples.

## Knowledge sources

A manifest may declare `resourceSource` as profile or file. The executor supplies the node-scoped frozen Context through `services.knowledge`. Source configuration holds references and explicit private-selection permission. The service has no write operation. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).


## C004.2 profile components

The reviewed manifest markers `profileApproval` and `profileWrite` identify the human review and scoped write boundary. A write receives a runtime-scoped application service only after the direct approved artifact is verified. See [Know Thyself](KNOW_THYSELF.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

## C005.2 extension and preset contract

The SDK's `ComponentDefinition` couples a manifest, authoritative Zod configuration schema and execution handler. Manifest identity and version select the implementation. Ports reference registered exact wire types. Defaults must validate. Capabilities and behavior govern available services. The registry checks identity, ports, control references and preset field eligibility.

Optional `presetFields` explicitly lists eligible declared configuration fields. The SDK permits text, mode, number, Boolean, sampling and inference fields. Authors must exclude secrets, resource references and transient state. Text is copied only after operator selection. The server validates the merged configuration against the component schema and persists only selected fields. Presets carry the exact component version. Missing versions remain unavailable for insertion.

The Node Library consumes the catalog and renders generic controls and previews. Imported definitions remain data. Unknown component versions are retained in drafts, shown as unresolved and rejected during planning with their identity. See [Component Workshop](COMPONENT_WORKSHOP.md).

## C005.3.1 presentation metadata

An optional `presentation.fields` map is keyed by declared configuration field. Each entry has a `level` of `essential` or `advanced` and may include `group`, numeric `order`, `hint`, `required` and `when: {field, equals}`. Conditions compare an existing local configuration field with a literal value. Required is a presentation marker and the configuration schema remains responsible for validation.

Advanced fields are grouped into disclosures. Without metadata, ordinary fields remain visible and sampling and inference fields are grouped as advanced. The registry validates field references and ordering. Presentation never changes execution, wiring or provider precedence. Avoid placing private text or secrets in summaries.

## Projection evidence

A reviewed component may attach `metadata.projection.visible` to an output artifact as a count of participant-visible events. The executor accepts integers from 1 through 100 and preserves sensitivity independently. The inference summary uses this evidence only for a directly connected input. See [Context Usage](CONTEXT_USAGE.md).

[Researcher](RESEARCHER.md) demonstrates the existing research tool ports and branch contracts without a conversation. Its portable definition introduces no new capability or execution behavior.
