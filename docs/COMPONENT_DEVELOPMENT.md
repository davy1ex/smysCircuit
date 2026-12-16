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
