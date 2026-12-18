# Component Workshop

Core components ship with SMYS Circuits. Community components are reviewed source registered by the project operator. Both use the same SDK, catalog, validation and sequential executor. A component preset is a local named copy of selected configuration fields. A workflow template contains a complete graph, wires and portable bindings. Preset insertion creates an independent node. Renaming or deleting a preset leaves existing nodes unchanged.

## Save and reuse a preset

1. Configure an LLM Inference or Structured Inference node in Node Focus.
2. Select the node, open **Node actions → Save as preset**, enter a name and select the fields to copy.
3. Review text for private information. Only manifest-allowed fields can be saved. Provider references, knowledge selections, document inputs and runtime evidence are excluded.
4. Search the name in **Nodes**, then click or drag the preset onto the canvas. Configure its provider independently.
5. Use **Edit** beside a preset to rename or delete it. Presets persist in the local SQLite store across restarts.

Unselected fields use component defaults. Presets are local and are not exported with workflows. Text deliberately selected by the operator can contain sensitive information. Review it before saving or sharing a workflow containing the inserted node.

## Position Comparator

The Flip-Flop Detector / Переобувометр compares two structured objects of the form `{"position":"support"}`. Allowed values are support, oppose, conditional and undetermined. Only support ↔ oppose is a categorical reversal. The outputs retain both positions, the classification, a Boolean reversal flag and readable text. Invalid objects fail validation. The component makes no model calls and does not measure truthfulness, objectivity or intellectual quality.

Open **New → Flip-Flop Detector**. Edit the shared proposition and either context, bind both providers in the Operator Dock, then explicitly run. Each Structured Inference requests a position using its own context. Inspect the comparison and recorded requests. The two bindings may point to the same provider. A model may return identical positions or fail schema validation. No retries occur.

## Review and limitations

Run the deterministic tests and production browser checks described in [Testing](TESTING.md). The [portable example](../examples/workflows/25-flip-flop-detector.json) uses symbolic provider aliases and fictional example context. Live inference requires separate owner authorization. Source extensions run with application permissions and have no sandbox. Dynamic installation, arbitrary tools and executable subgraphs remain outside this slice.

[Development walkthrough](COMPONENT_DEVELOPMENT.md) · [Contract](COMPONENT_CONTRACT.md) · [Acceptance](ACCEPTANCE.md)

## Browser evidence

| Capture | View |
|---|---|
| [01](images/c0052/01-component-discovery.png) | Node Library discovery |
| [02](images/c0052/02-comparator-canvas.png) | Registered comparator on canvas |
| [03](images/c0052/03-save-preset.png) | Explicit preset field selection |
| [04](images/c0052/04-reuse-preset.png) | Preset search and reuse |
| [05](images/c0052/05-completed-detector.png) | Completed fixture comparison |
| [06](images/c0052/06-unavailable-component.png) | Unresolved component and planning error |
| [07](images/c0052/07-multichat-narrow-dock.png) | Narrow MultiChat dock |
| [08](images/c0052/08-inserted-preset.png) | Preset inserted as an independent node |

The narrow-dock review confirmed clipping of the pending composer. The correction constrains the existing composer to the dock width. The regression test checks response panel overflow and the Send button boundary. The conversation execution and presentation lifecycle remain unchanged.

## C005.3.1 presentation for component authors

Keep the common editable fields essential. Group optional fields with `presentation.fields`, using short group names and a stable order. Use `when` for controls dependent on another local field, and describe requirements in the authoritative configuration schema. Set `required` to show a marker and `hint` for concise context. Existing components work with the generic defaults.

Review the component in Inspect and Node Focus. Check connected overrides, collapsed summaries, keyboard disclosure and read-only views. Keep operator exposure separate from editor presentation. Use the existing manifest and registry, as described in the [component contract](COMPONENT_CONTRACT.md#c00531-presentation-metadata).
