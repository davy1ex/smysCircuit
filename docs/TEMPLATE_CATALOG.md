# Template catalog

## Using the gallery

Open **Templates** in the workspace rail. Choose Core, Applications, Laboratory or Playground, or search by task, name or input. Core contains seven starting workflows. Open a card to inspect the prepared example, switch to **View graph**, and review the inputs, result, limits and required resources. **Use template** creates and opens an independent editable workflow. Configure its provider and any required sources before explicitly running it.

**Browse archive** opens historical demonstrations. The original identifiers still work for existing projects and example links. An archived entry can point to its current alternative. Experimental entries remain in their relevant categories with an experimental label.

Viewing the gallery, switching filters and inspecting a graph only read catalog data. Example results are prepared fictional excerpts. They do not represent executed runs. Selecting a profile or file reads local resource metadata. Private sources require explicit consent. Three historical or laboratory examples create fictional Knowledge resources when explicitly used, as disclosed in their details.

## Contract and extension

The catalog maps stable IDs to portable files in `examples/workflows`. `use-cases.ts` supplies category, readiness, scenario, audience, task, inputs, outcome, limitations, distinction and an optional successor ID. The browser-safe contract lives in `packages/contracts/src/template-catalog.ts`. Graph previews are projected from the existing registry. Preview compositions use prepared data and fall back to the graph thumbnail.

To add a template, register a portable graph using existing components, add a unique ID and use-case entry, and provide a prepared preview and example transcript. Validate the graph and add deterministic tests. Give each active scenario one entry. Move superseded variants to historical status while retaining their IDs and files. Component Workshop presets copy selected configuration fields and do not execute subworkflows.

The existing instantiate endpoint creates the workflow and any example resources in one SQLite transaction. A request ID makes repeated submissions idempotent. A new deliberate use gets a new ID. Provider bindings are configured separately. No run begins during creation.

## Verification

Run `npm run check`, `npm run build` and `npm run test:e2e` with Node 24. The [catalog audit](C006_2_2_CATALOG_AUDIT.md) lists all entries and their registered components. Regenerate it with `node --import tsx scripts/document-c00622.mjs`. See the [review](C006_2_2_REVIEW.md) for screenshots, manual checks and remaining limits.

[Researcher](RESEARCHER.md) is a standalone template with a text task, bounded model-selected search and source reading. Opening it makes no provider calls.

## Research and conversation limits

Chat with Memory stores bounded explicit conversation state. Context budgets, dedicated workspace stop and branching controls, replay and authorized tool access need separate designs. Deep Query remains planned. Search, retrieval, claim verification and citation provenance require approved capabilities. Existing typed routing, bounded loops, checks and human review can support parts of a future circuit. Visual frames and clipboard copies do not provide executable reusable subgraphs. See [roadmap](ROADMAP.md) and [backlog](BACKLOG.md).
