# Component development

Source extensions are trusted application code with the operator's OS permissions. Review and register them at the composition root. Workflow JSON cannot install code.

## Add a deterministic component

1. Read packages/component-sdk/src/index.ts and packages/components/src/index.ts. Define a ComponentDefinition with a namespaced type ID, exact version, manifest, Zod config schema and async execute handler. Declare input/output IDs, registered types, required and multiple flags, defaults, UI fields and capabilities.
2. Read only ctx.inputs and ctx.config. Return an object keyed by output port with typed values. Honor ctx.signal for long work. The executor checks output types and assigns provenance and sensitivity. Throw safe errors where appropriate.
3. Register the definition in createRegistry or compose a reviewed registry before createApp. Register custom types first. The registry checks identity, port uniqueness and known value types.
4. Add deterministic tests for valid and invalid config, output validation and graph execution. Update the catalog and examples. Verify palette, controls, inspection, persistence and roundtrip.
5. Run npm run check, npm run build and npm run test:e2e. No live inference is needed.

## Configurable inference

Declare behavior inference and capability llm. The handler may call ctx.services.infer with profileAlias, system, input and optional context and memory. core.llm demonstrates connected overrides and inline fallbacks. Bind a symbolic provider alias locally. The engine plans one call per declared inference component and enforces the per-handler call limit. The current service cannot set arbitrary model parameters. Dynamic provider references must be resolvable at planning time.

## Custom types and UI

The reviewed community example in packages/components/src/community-example.ts registers a Zod-backed type with wire ID community.document-count@1.0.0, a source, producer and consumer. Call registerCommunityExample(createRegistry()) at the trusted composition root. Integration tests inject that registry into createApp. The example is not enabled by default.

Generic controls are selected by manifest fields in features/circuit-node. Text, provider, documents, sensitivity and messages controls exist. A custom visual control currently requires editing the shared renderer and its field contract. Only the Markdown renderer selector is built in. There is no pluggable renderer registry.

## Boundaries

Ordinary components do not require scheduler, route or database changes. New capabilities, side effects, resource/control ports or arbitrary services do require security design and changes to contracts and execution authorization. Do not mark an effect pure. The SDK has no sandbox or filesystem service. The engine's capability checks are not a security boundary against malicious source code.

Portable definitions retain exact type/version and config. Unknown versions can be saved as unresolved drafts and block execution. Existing exports do not install extensions. Include source review, tests and docs with every contribution.

## Walk through the existing example

At the server composition point, create the registry and pass it to createApp. The following illustrates the integration for a reviewed development checkout.

```ts
import { createRegistry } from '@circuits/components';
import { registerCommunityExample } from '../../../../packages/components/src/community-example.ts';
import { createApp } from './server.ts';

const registry = registerCommunityExample(createRegistry());
const { app } = createApp({ directory: '/path/to/owner-only-data', registry });
```

This example replaces the composition in main.ts. Preserve its loopback listener and lifecycle handling. The normal main.ts does not register the community example. A portable graph referencing these components needs the same reviewed registration on the receiving installation.

The example registers a document-count schema, then a Context source, a counter and a label converter. The generic renderer uses the documents field for the source and standard port controls for the others. tests/unit/context.test.ts exercises the handlers. The custom type integration case in tests/integration/circuit.test.ts injects the registry and verifies commitment, provenance and invalid output rejection. No database migration or scheduler switch is involved.

Config schemas are parsed for validity during graph validation. The parsed result is not substituted for the stored config. Handlers should parse explicitly when relying on Zod defaults or transformations. Manifest configSchema is manually maintained and can drift from config.

## Human components

A reviewed source component may declare human behavior and implement requestInteraction and resume. It must return a typed request and validate the resumed action. No inference capability is available during resume. Register and test it through the existing registry. See [Human interaction](HUMAN_INTERACTION.md).

## Operator presentation

Declare optional controls in the manifest using stable IDs. Reference existing text fields or explicitly supported document and message editors for inputs. Reference a single text port for results. Declare human behavior for human controls. Add registry and presentation tests for new control kinds. Exposure settings remain workflow data and cannot install renderers or code.

## Add a dock presentation

Start with the existing `OperatorControl` union in [contracts](../packages/contracts/src/index.ts). Add an input only for a compatible field or a result for a single text port. Use stable IDs. Set `defaultExposure` only for content suitable for automatic display. Do not mark system instructions, private documents or messages as defaults. The registry rejects incompatible references.

This minimal trusted source definition uses the existing interfaces. Register it with `createRegistry().register(definition)` at the composition root and add deterministic tests.

```ts
import { z } from 'zod';
import type { ComponentDefinition } from '@circuits/component-sdk';

const definition: ComponentDefinition = {
  manifest: {
    typeId: 'example.note', version: '1.0.0', label: 'Note',
    category: 'Sources', description: 'Text note', behavior: 'pure',
    capabilities: [], inputs: [], outputs: [{ id: 'text', type: 'text' }],
    defaults: { text: '' },
    fields: [{ key: 'text', label: 'Note', kind: 'text', multiline: true }],
    configSchema: { type: 'object', properties: { text: { type: 'string' } },
      required: ['text'], additionalProperties: false },
    operator: [
      { id: 'note', kind: 'input', field: 'text' },
      { id: 'result', kind: 'result', port: 'text', direction: 'output' }
    ]
  },
  config: z.object({ text: z.string().max(200000) }).strict(),
  async execute(ctx) {
    return { text: { type: 'text', value: ctx.config.text } };
  }
};
```

The [built-in text component](../packages/components/src/index.ts) shows the same pattern. The example above is illustrative source and is not registered by default. A workflow author selects controls in Inspector Settings. The application stores exposure as data in the node definition.

For documents use `editor: 'documents'` with a `documents` field. For messages use `editor: 'messages'` with a `json` field. The existing generic editors are in [config editors](../apps/web/src/shared/config-editors/index.tsx). Inspect [OperatorDock](../apps/web/src/features/operator-workspace/index.tsx) for rendering and [Bench](../apps/web/src/pages/workbench/editor.tsx) for shared state and callbacks. No custom widget registration hook exists. Implementing a new widget requires changes to central frontend code, its field contract and tests.

## Human components and evidence

Implement `requestInteraction` and `resume` on `ComponentDefinition` with behavior `human` and no inference capability. The [built-in interlock](../packages/components/src/human-interlock.ts) demonstrates the supported modes. The engine validates action ownership and mode before resume, commits typed output, and resumes the frozen schedule. Resume receives no inference service. The UI shares drafts in the mounted Bench and never submits automatically.

Use the existing run evidence for results. Streaming is available through the inference service and engine delta path. There is no general progress callback on `ComponentContext` for arbitrary components. Custom nontext values can use the registered type and Inspector; a specialized dock viewer needs frontend work. Test invalid configurations and outputs, exposure roundtrip, historical and partial display, and single-use actions where relevant.

## Verification

Run `npm run check`, `npm run build` and `npm run test:e2e` for a user-facing contribution. Use isolated deterministic fixtures. Follow [acceptance](ACCEPTANCE.md) and [operator guide](OPERATOR_GUIDE.md). Live inference and probes require owner approval.

For state ownership, follow [the presentation contract](COMPONENT_CONTRACT.md#state-ownership). The existing `update` callback writes configuration through autosave. Human actions use the separate validated response callback. New controls must preserve workflow isolation and the explicit submission boundary.

## Working inside frames

A registered component requires no changes to appear in a frame. Authors can add its node ID to a frame's members after validating the workflow. Do not use membership to pass data or schedule work. See [Group Frames](GROUP_FRAMES.md).

## Reviewing components in Monitor Mode

Register components through the existing registry and declare typed ports and capabilities. Verify status, committed output and failure inspection on the shared canvas. Custom renderers and presentation-driven events are outside this slice. See [Monitor Guide](MONITOR_GUIDE.md).

## Presentation in C003.8

Declare supported fields and operator controls in the manifest. [ConfigField](../apps/web/src/shared/config-editors/field.tsx) renders existing field kinds in Focus. [CircuitCard](../apps/web/src/features/circuit-node/index.tsx) supplies the shared shell and ports. New specialized widgets require a reviewed frontend change. See [Interactive workspace](INTERACTIVE_WORKSPACE.md).

## Canvas component layout

The shared card owns six regions in order. The header contains the title and inspection control. The typed port bank follows it. The primary content scrolls independently. A dedicated expansion action opens the existing Node Focus View at the relevant editor, response, output, context or human request. Optional secondary controls follow the action. The status footer stays visible. Double-clicking the header also opens Focus.

The React Flow wrapper owns the rectangle. The card fills it and never grows with text or streaming. Resizing persists the rectangle. The minimum width is 230 pixels. The minimum height is the greater of 150 pixels and 112 plus 12 pixels per port row. A row is one input or output in the larger port column. Existing smaller heights are displayed at the minimum. The resize maximum is 1000 pixels in each direction.

The header reserves 32 pixels and the status footer 22 pixels. Normal port rows use 18 pixels. Cards at most 220 pixels tall use 12-pixel rows and hide secondary controls, which remain available in Focus. Text and Markdown scroll within the primary region. Secondary controls have their own bounded scroll area. Titles wrap to two lines and retain the full title in the tooltip and Focus. Semantic zoom changes displayed detail while preserving the node rectangle and handle positions. See [UX](UX.md#canvas-component-layout) for operator behavior.

Community components must use the same shell and declared manifest fields and ports. Do not position content over other regions or add a competing expansion surface. Verify minimum, wide and tall sizes, long content, state changes and the supported zoom levels with the browser geometry tests. A specialized renderer requires review of this contract and equivalent visual evidence.

## Typed configuration components

Declare parameterPorts only for eligible fields and use registered value types. Resolve committed inputs in the handler, then validate the merged configuration with the shared schema. Test missing and disabled connections, invalid integers and zero or false. Register explicit operator controls when useful. See [Inference configuration](INFERENCE_CONFIGURATION.md).

## Document and verify a component

Add meaningful metadata to the manifest at the source definition. Reuse `label`, `description`, `category` and `version`. Supply `documentation` with searchable tags, usage examples, author, side effects and limitations. Add a repository documentation reference when available. Describe the purpose of each port and its fallback when one exists. Declare the optional `presentation.accent` only when the default accent is unsuitable.

```ts
documentation: {
  tags: ['text', 'adapter'],
  examples: ['Connect a text source to the input.'],
  author: 'Example contributor',
  documentation: 'docs/NODE_CATALOG.md',
  sideEffects: [],
  limitations: ['Accepts text values only.']
},
presentation: { accent: 'cyan' },
inputs: [{ id: 'text', type: 'text', required: true,
  description: 'Text to process.' }]
```

Register the definition with the existing registry and register any new data types first. The library automatically uses the manifest, including optional parameter ports. It cannot run code or render custom widgets. For older definitions the registry supplies explicitly incomplete documentation and generic port descriptions. Update the source metadata when maintaining those definitions.

Test registration, port compatibility, preview, search and details. Verify default and configurable ports, fallback behavior, effects and limits in the catalog and manual acceptance guide. Use a deterministic execution test for the component and browser tests for user-facing behavior. See [Node catalog](NODE_CATALOG.md) and [acceptance](ACCEPTANCE.md).

## Conditional components

Register any new type and its exact ports in source. A component with `inputPolicy: 'one-active'` receives only available connected inputs and must reject multiple active values. Optional outputs declared with `required: false` may be absent. A component marked `loopState` is reserved for the declared state boundary. Keep control decisions deterministic and declare all capabilities. Test missing values, inactive paths and output validation. See [Conditional execution](CONDITIONAL_EXECUTION.md).

## Adaptive human components

Use the registered Adaptive Interaction for workflow-authored tasks and actions. A trusted source extension can return a specification validated by `interactionSpecSchema` and implement resume with the runtime-assigned interaction ID. Keep execution and permissions in the existing runtime. Test unknown actions, required fields, stale requests, cancellation and restart. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## Presentation in large circuits

Component manifests continue to define ports and controls. Shared semantic zoom retains handle positions and exposes full controls on focus. See [Graph navigation](GRAPH_NAVIGATION.md).

## Knowledge source extensions

Use the registered Context type and preserve source identity, sensitivity and revision provenance. A new resource kind requires reviewed resolver and authorization changes. Do not add general filesystem access or profile writes to a pure component. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).

## Knowledge library insertion

The Knowledge library discovers the registered source manifest by its `resourceSource` declaration. It creates nodes through the existing canvas insertion path using a validated resource reference and the source's ordinary configuration. The drag payload contains IDs only. Private selection remains disabled until the operator explicitly enables it in Node Focus.

A new resource kind needs an approved resolver, manifest and configuration contract before the library can offer it. Extend the library's selection validation and creation mapping alongside those contracts. Keep execution and authorization in the existing registry and engine. Test keyboard insertion, drag and drop, missing resources and private selection without running inference.


## C004.2 acquisition patterns

Compose profile acquisition with Profile Interview Source, Update Knowledge Draft, Profile Change Proposal, Review Profile Changes and Apply Profile Changes. Review the [Know Thyself guide](KNOW_THYSELF.md) and manifests before extending the graph. The write service grants no general database access.

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

## C005.2 deterministic extension walkthrough

1. Choose a stable namespace and version. Put reviewed source in `packages/components/src/` or a reviewed source package imported by the composition root. The [Position Comparator](../packages/components/src/position-comparator.ts) is the complete reference.
2. Define a `ComponentDefinition` using the SDK. Declare name, category, description, typed ports, required inputs, defaults, fields, JSON schema metadata, behavior and capabilities. Supply author, tags, examples, limitations and effects. Register new data types first only when existing types cannot express the value.
3. Validate configuration with a strict Zod schema. The handler reads explicit inputs, checks their types and values, and returns typed artifacts. Throw a useful `ComponentError` on malformed input. Never contact external services from a pure component.
4. Add the definition to `createRegistry` in [the composition root](../packages/components/src/index.ts). The catalog automatically supplies Node Library previews, search, ports and generic fields. Add a custom widget only through reviewed contract and frontend changes.
5. Test all valid and invalid inputs, config and output types. Validate a graph and execute through the registry. Check discovery, insertion, roundtrip and error presentation in the production browser.
6. Keep existing versions compatible. Introduce a new version for incompatible contracts and provide explicit migrations when needed. Declare capabilities and effects honestly. New services or side effects require separate security and authorization design.
7. Submit reviewed source, tests, documentation and an executable portable example where applicable. Follow [Contributing](../CONTRIBUTING.md). The operator registers trusted code manually.

Position Comparator changed its source file, the registry import/export and registration in `packages/components/src/index.ts`, its unit and integration tests, the portable example and its catalog entries in the server and workspace. No scheduler or generic renderer change was required. The browser test is in `tests/e2e/component-workshop.spec.ts`.

For reusable configuration, declare `presetFields` only for safe fields. Exclude provider aliases, knowledge and runtime state. Explicitly selected text may contain private content. See [Component Workshop](COMPONENT_WORKSHOP.md).

### Position Comparator change inventory

- `packages/components/src/position-comparator.ts` defines the component and handler.
- `packages/components/src/index.ts` exports and registers it.
- `apps/server/src/app/server.ts` exposes the demonstration in the example catalog.
- `apps/web/src/pages/workbench/workspace.tsx` lists the example in New.
- `examples/workflows/25-flip-flop-detector.json` contains the portable circuit.
- `tests/unit/position-comparator.test.ts` covers all position pairs and malformed inputs.
- `tests/integration/component-workshop.test.ts` verifies registry execution and unavailable versions.
- `tests/e2e/component-workshop.spec.ts` checks discovery and ordinary workspace execution.

The catalog and example entries make the demonstration available by name. A component alone needs its definition and registration, with tests and documentation. No execution-engine or generic node-renderer changes were needed for the comparator.
