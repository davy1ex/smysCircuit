# Component contract

The actual interfaces are in packages/component-sdk/src/index.ts and packages/contracts/src/index.ts. ComponentDefinition contains manifest, config and execute. The manifest declares exact identity, ports, fields, defaults, configSchema, behavior and capabilities. The Zod config schema is authoritative for validation. The JSON configSchema is manually supplied metadata.

ComponentContext contains nodeId, config, ordered inputs, AbortSignal and services. The only service is optional infer. A handler returns a record of ArtifactValue objects keyed by output port. The engine validates and stamps committed outputs. Inputs are resolved from committed artifacts only. Readonly types do not provide runtime isolation.

ComponentRegistry rejects duplicate identities, unknown types, duplicate ports and non-value connection kinds. RegistryPort exposes get, catalog and types. Components are registered in source. The engine uses registry dispatch and capability metadata, with special handling for inference planning and the Markdown sink. It does not switch on core component IDs.

Only llm is a declared capability today. A generic field renderer exists for the supported field kinds. Custom renderers, effect services, durable gates and control-flow execution are not implemented. See [development guide](COMPONENT_DEVELOPMENT.md) for practical steps and limitations.

## C003 interaction contract

Human behavior declares no inference capabilities. A registered component supplies requestInteraction and resume. The engine persists the request and invokes resume only for a valid explicit operator action. The component returns typed outputs through the normal validation and commitment path. See [Human interaction](HUMAN_INTERACTION.md).
