# Contributing

Thinking Circuits is intended to be extensible by humans and coding agents. See AGENTS.md and docs/COMPONENT_CONTRACT.md before modifying code.

## Add a component
Choose a namespaced type ID, explicit version, declared ports, settings, capabilities, handler and tests. Put reusable role instructions in `prompts/` and use the shared inference service. Register a component through the composition registry; do not change scheduler logic for an ordinary node. Use the generic inspector; custom renderer only where needed. Provide a sample workflow and document error behavior, permissions and external effects. Test with deterministic services, not paid API calls. Do not include private data, credentials, executable downloads or copied third-party code without license compliance.

## Share a workflow or prompt
Use portable JSON, exact component versions, symbolic local bindings and fictional/sample data. Review literal text for private information before publishing. Document expected input, output, required capabilities and any known limits. Never claim a model output is guaranteed. Do not export keys, profile sections or execution histories by default.

## Review
Submit source for review, not remote installation scripts. Runtime plugin downloads are out of scope. The operator must trust source-installed components, which run with local OS permissions. Verify lint/typecheck/tests/build, attach reproducible evidence, disclose limitations, keep change scoped. No live model calls or publishing without approval. Contributions must be legally distributable under the project license once approved.

## Data types and community components

Read [Data Protocol](docs/DATA_PROTOCOL.md) and [Component Contract](docs/COMPONENT_CONTRACT.md). Register a reviewed type on the registry before registering components that use it. Supply a JSON-compatible runtime schema, exact wire identity, manifest, config validation, typed ports, capability declaration and deterministic tests. Preserve sensitivity and provenance through transformations.

The [community example](packages/components/src/community-example.ts) contains a Context source and a custom document-count type with a producer and consumer. Its registration is exercised in tests. Extensions run with local OS permissions and require manual review and registration.
