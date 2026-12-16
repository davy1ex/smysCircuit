# Node catalog

All built-in components use version 1.0.0. The runtime catalog is GET /api/components and is constructed by createRegistry in packages/components/src/index.ts.

| Type | Inputs | Outputs | Behavior |
|---|---|---|---|
| core.text | — | text | Editable text |
| core.prompt | — | text | Editable system instructions, optional preset copy |
| core.provider | — | model | Local symbolic provider alias |
| core.context | — | context | Ordered editable documents with computed hashes |
| core.memory | — | messages | Explicit user and assistant messages |
| core.join-text | items:text, multiple required | text | Join in wire order with blank lines |
| core.context-from-text | text | context | Wrap text with label and sensitivity |
| core.merge-context | items:context, multiple | context | Concatenate in wire order, including duplicates |
| core.context-to-text | context | text | Indented JSON |
| core.llm | input:text required, system:text, context:context multiple, memory:messages, model:model-ref | response:text | One explicit inference, connected system/model override inline fallbacks |
| core.markdown | text | — | Display input, copy or download |

The source-only community example registers community.context-source, community.context-count and community.count-label plus a custom type. It is not in the default catalog. Role prompts are editable presets, not structured role components.

## Planned

Human Interlock and Task Decoder belong to C003. Human Profile, file context and Copium Detector roles belong to C004. Component Workshop is planned for C006. Conditional branches, loops, tools and Python have no runtime implementation. See [Roadmap](ROADMAP.md).

## Human Interlock

Human Interlock accepts a TEXT proposal and emits TEXT after approval, editing or an independent response. Approval, Review & Edit and Human Response are selected in the mode field. Rejection, cancellation and scoped Stop terminate the run. The component performs no inference. Original and accepted values remain in local run evidence.
