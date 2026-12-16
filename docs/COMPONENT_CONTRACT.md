# Component extension contract v1

C001 implements the initial source contract in `packages/component-sdk`. A definition supplies a manifest, Zod configuration schema and an async `execute` handler returning typed outputs. The context contains explicit inputs, configuration, cancellation and declared services. The registry rejects duplicate identities and ports. The executor validates output types and commits artifacts. The initial renderer supports Markdown, and the catalog supplies generic field controls. Human gates and their result union remain future work.

## Node presentation

Core and community nodes use the compact shared renderer described in [UX](UX.md#compact-node-rules). Supply meaningful field labels and typed ports through the manifest. Choose a purpose-appropriate default width in the presentation layer when a generic width is insufficient. Reviewed custom controls should preserve resizing, disclosure, keyboard access and inspection.

## Full design contract

Goal: contributors or coding agents can add a component through a reviewed source change, without modifying engine scheduling logic. Runtime plugin downloads and sandboxing are not promised.

## Manifest
Each component supplies namespaced `typeId` (e.g. `community.word-count`), exact semantic `version`, display label, category, description, ordered input/output ports (ID, value type, required/multiple/min count), JSON-compatible configuration schema, defaults, UI field descriptors and declared capabilities (`llm`, `profile.read`, `file.read`, `file.write`; future capabilities rejected until supported). Pure vs effectful metadata governs pin/replay. No secret defaults. A registry rejects duplicate type/version and mismatched descriptors/handlers. Frontend consumes browser-safe catalog DTO; generic config controls from descriptors, optional reviewed custom React renderer for special views. Server remains validation authority.

## Handler interface (illustrative TypeScript)
```ts
interface ComponentHandler {
  execute(ctx: NodeContext): Promise<NodeResult>;
}
interface NodeContext {
  readonly runId: string;
  readonly attemptId: string;
  readonly config: Readonly<Record<string, unknown>>;
  readonly inputs: Readonly<Record<string, readonly ArtifactValue[]>>;
  readonly signal: AbortSignal;
  readonly services: DeclaredCapabilityServices;
  emit(event: SafeProgressEvent): void;
}
type NodeResult =
  | { kind: 'completed'; outputs: Record<string, ArtifactValue> }
  | { kind: 'await-human'; gate: GateProposal };
```
`ArtifactValue`, `DeclaredCapabilityServices`, `SafeProgressEvent` and `GateProposal` are shared contract types to implement in relevant slices, not existing exported symbols. Engine checks declared output keys, types, schemas and limits before commit. For gates, registry marks gate-capable handler; engine owns persistence/resume using typed approved output. Handler must not retain callbacks across restart or decide scheduling. Expected failures use safe typed errors. No direct global memory, DB, raw provider key or arbitrary HTTP/filesystem access through SDK. Source code is trusted, so capabilities are architectural restrictions and review aids, not an OS sandbox.

## Adding components
1. Pick namespaced ID, define port/config schemas, example values and capabilities.
2. Add implementation under packages/components/src/community or approved core/preset directory; use shared LLM executor for role presets. Add versioned prompt file if appropriate.
3. Register manifest + handler in composition registry and optional reviewed renderer registry; no scheduler switch.
4. Add deterministic unit fixture, bad-input/abort/error test as applicable, example workflow and docs. Ensure component works via generic inspector and actual execution engine.
5. Run checks and submit reviewed source contribution. User rebuilds/restarts; no remote package auto-install.

## Concrete extension example
`community.word-count` consumes text and emits JSON `{words: number}`; define word as nonempty whitespace-delimited segment (empty input = 0). No services or network. Test `"one two" -> {"words":2}` and empty input, wrong port type rejection. It should appear in library, connect via typed port, execute and expose result; `core.to-text` can feed viewer. This is the acceptance example to implement, not prewritten application code.

## Compatibility
Portable workflow references exact versions. Unknown types/versions render unresolved placeholders; execution blocked if in target plan. No silent upgrades, fallback or auto-install. Version migrations explicit and previewable, preserve source JSON. Registry contract version separate from workflow format version. Extensions must not ship secrets, downloaded executables or hidden calls. Document ownership and third-party licenses.

## C002 additions

The manifest's optional `overriddenBy` field identifies the input port controlling an inline field. The editor displays its connected source. `promptField` enables the copy-based prompt library controls. The `json` field control currently edits ordered explicit messages. The existing typed port contract supports context, messages and model references.

Source components return values without invoking a model. Model Provider emits a symbolic local alias. The shared inference service accepts explicit context and messages and resolves approved provider references on the server. Contributions must declare capabilities, validate configuration and outputs, and include deterministic tests and documentation. No runtime source installation is supported.

## C002.2 type and component registration

The registry owns a shared `DataTypeRegistry`. Register a namespaced type with a semantic version, wire ID, Zod schema, JSON serialization, value connection kind and exact compatibility before registering components using it. Non-value ports remain unsupported. The runtime validates output values against the registered schema before commit. Port roles are defined by the component's port IDs. `orderedInputs` exposes source reordering, and the `documents` field uses the inline document editor.

[Community source example](../packages/components/src/community-example.ts) registers a Context source, a document-count type, its producer and a consumer. Call `registerCommunityExample(createRegistry())` at the trusted composition root and pass the resulting registry to `createApp` or use it in the server composition. The example is exercised by integration tests and is not installed by default. Review the source and schema before registration. No scheduler changes are needed.
