# Portable workflow format

The outer format is version 1. Runtime validation is in packages/contracts/src/index.ts and apps/server/src/modules/workflows/domain/graph.ts. The JSON schema in spec/workflow.schema.json describes the outer shape. Registry validation additionally checks config, versions, ports, cardinality and enabled cycles.

```json
{
  "formatVersion": 1,
  "name": "Example",
  "nodes": [
    {"id":"input","type":"core.text","version":"1.0.0","label":"Question","position":{"x":0,"y":0},"config":{"text":"What evidence is missing?"}}
  ],
  "edges": [],
  "viewport": {"x":0,"y":0,"zoom":1},
  "bindings": []
}
```

Nodes may include size with width and height. Edges have id, source, sourcePort, target, targetPort, enabled and order. Bindings declare alias, kind and label. Provider aliases map locally to provider IDs. Other binding kinds are reserved. Node config is component-specific. core.llm currently uses inline mode fields with optional wired system and model overrides.

Browser export includes the current definition, literal text and viewport. Import posts the graph to create a new local record. It does not execute, bind providers, copy pins or transfer history. Unknown component versions can be retained as unresolved drafts and block execution. Invalid known configurations and graph connections are rejected. No source code is loaded.

Legacy context configuration containing only text is migrated on read or validation and written in document form on save. Historical runs are preserved. Review embedded text before sharing. Local credentials and provider mappings are excluded by construction.

The checked-in JSON schema is a shape aid. It omits the runtime limit of 100 bindings and does not enforce unique context source IDs. Server validation also enforces component config, credential-field rejection, port compatibility and topology. See TC-17 in [Technical debt](TECHNICAL_DEBT.md).

## Workspace operations

Import always creates a new workflow ID and leaves provider mappings unresolved. Duplicate copies the definition and safe local provider mappings, with no pins or history. Rename changes the definition through revisioned save.

Clipboard fragments use a separate validated, versioned in-memory/text representation. They include selected nodes and internal edges, including disabled edges. Paste creates fresh identities and preserves relative positions and dimensions. Across workflows, provider aliases are replaced with new unbound declarations. Users select local providers explicitly. The portable workflow format remains version 1.

## C003 portability

Human Interlock mode and literal node configuration are portable. Pending requests, decisions, responses, run snapshots, local bindings and pins are excluded. Both C003 examples import as inert editable definitions.

## C003.5 optional node exposure

A node may include an `operator` array containing `controlId`, `label` and integer `order`. Result entries may include `collapsed` to place them under Additional results. IDs must match the registered manifest and be unique within the node. Older version 1 workflows without this property remain valid. When every node omits it, the dock uses manifest default exposures for safe text and model results. Explicit arrays remain authoritative. Human requests remain accessible during a wait. Duplication and portable import and export preserve exposure settings. Run history, drafts and local provider bindings remain excluded.

## C003.6 optional groups

Version 1 accepts an optional `groups` array. The server rejects duplicate identities, missing or repeated members, invalid colors and dimensions. Frame references do not affect edges or execution. See [the serialized example and validation guide](GROUP_FRAMES.md). Clipboard fragments optionally carry groups and remap their members on paste.

## Optional parameter exposure

A node may carry an exposedInputs array of declared parameter port IDs, such as `["param.temperature"]`. Edges referencing those ports remain ordinary typed edges. Unknown IDs and incompatible connections are rejected. Clipboard and export preserve exposure. Provider mappings and run evidence stay local.

## C003.10 optional fields

Format version 1 accepts optional `loops` and `budget` fields. A loop has id, label, members, stateNode, stateSource and condition output references, and maxIterations. A budget contains maxModelCalls and activeSeconds. Both are portable definition data. Existing definitions without these fields retain DAG execution and finite defaults. See [Conditional execution](CONDITIONAL_EXECUTION.md) for validation rules.

## Adaptive examples

The portable format remains version 1. Adaptive specifications and update rules are ordinary component configuration or structured values. Run requests, choices and local drafts are excluded from exports. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## Knowledge references

Human Profile and Local Text File node configurations contain local resource IDs and selection settings. Portable workflows exclude resource contents. Missing IDs require explicit reselection in the source configuration. Separate profile export and import are documented in [Personal Knowledge](PERSONAL_KNOWLEDGE.md).
