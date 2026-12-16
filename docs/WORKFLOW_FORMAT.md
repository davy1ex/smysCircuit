# Portable workflow format v1

JSON, UTF-8, max 1MiB by default. Schema: [workflow.schema.json](../spec/workflow.schema.json). It validates the outer portable shape; registry and semantic validator additionally check ports, component-specific config, bindings, versions, graph topology and limits. Examples under `examples/workflows` are design fixtures, not proof of implementation.

```json
{
  "formatVersion": 1,
  "name": "Example",
  "nodes": [{"id":"input","type":"core.text","version":"1.0.0","label":"Question","position":{"x":0,"y":0},"config":{"text":"What evidence is missing?"}}],
  "edges": [],
  "viewport": {"x":0,"y":0,"zoom":1},
  "bindings": []
}
```
C001 adds an optional node `size` object with bounded `width` and `height` for resized viewers. Provider binding values are stored locally per workflow and remain outside the definition. C001 implements editing and persistence; portable import/export remains a later slice.

IDs unique within definition; import creates a new local workflow UUID and revision. Edges have `id`, `source`, `sourcePort`, `target`, `targetPort`, `enabled`, `order`. Bindings declare symbolic `alias`, `kind` and label; map locally after import. Config `profileAlias`/`bindingAlias` reference declared aliases; `modelMode` = `inline` (profileAlias) or `wired`; `systemMode` = `inline` (systemPrompt or promptAlias) or `wired`. Preset instructions default to versioned registry prompt if inline override absent; raw custom LLM defaults empty. Explicit mode conflicts invalid. Prompt alias uses kind `prompt`; local values never in portable binding declarations. Node config schemas distinguish ordinary literal text from selected private source. Export shows preview/warning: literal user-entered node text and prompts are included by design, so user may redact before sharing; imported examples contain fictional data only. Private profile sections, actual local paths, vault IDs/keys, artifacts and run histories excluded by default. Unknown type/version preserved as unresolved draft, not executed. No automatic migration or install. JSON property order irrelevant; explicit edge order relevant. Layout not used for scheduling.
