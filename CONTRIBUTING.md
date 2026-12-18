# Contributing

Contributions to SMYS Circuits are welcome for review. Read [AGENTS.md](AGENTS.md) for repository invariants and the [documentation index](docs/README.md) for the architecture and workflow guides.

## Set up

Use Node.js 24 and npm. From the repository root run

```sh
npm ci
npm run dev
```

Open the development UI at [http://127.0.0.1:5173](http://127.0.0.1:5173). The API listens on loopback. Use a separate `CIRCUITS_DATA_DIR` for development if needed. Never include a personal database, provider key or private run in a contribution.

## Verify changes

```sh
npm run check
npm run build
npm run test:e2e
```

Browser tests need Playwright Chromium or the configured Chrome installation. Tests use isolated data and local deterministic provider fixtures. Live inference requires separate owner approval. Report skipped checks and environment limitations in the pull request.

## Repository boundaries

- `apps/web` owns the React editor and operator presentation.
- `apps/server` owns local APIs, persistence and execution.
- `packages/contracts` contains browser-safe types and validation.
- `packages/component-sdk` and `packages/components` define and register components.
- `examples/workflows` contains portable definitions. `docs` contains guides and acceptance evidence.

Keep workflow definitions, local bindings, execution snapshots and reusable prompts separate. Only explicit graph inputs enter a node. Preserve type and version identities, sensitivity and provenance. The registry dispatches components through the existing sequential executor.

## Contribute a workflow or documentation

Use fictional data and symbolic provider bindings in portable JSON. Review all literal text before sharing. Describe the workflow's inputs, expected behavior, limits and manual verification in the [workflow guide](docs/WORKFLOW_AUTHORING.md). Update related links and examples with documentation changes.

## Contribute a component

Follow the [component contract](docs/COMPONENT_CONTRACT.md) and [development guide](docs/COMPONENT_DEVELOPMENT.md). Register reviewed source at the composition root. Include manifest metadata, config validation, typed ports, capability declarations, usage and deterministic tests. Add an executable example and manual acceptance steps when applicable.

Source extensions run with local OS permissions. Workflow imports cannot install code. Component Workshop supports reviewed source and local presets. Arbitrary plugin installation is unavailable.

## Pull requests

Keep changes focused. Explain behavior and security implications, include test results and update affected documentation. Review third-party redistribution terms. Original project code is distributed under the [MIT License](LICENSE). Review [third-party notices](THIRD_PARTY_NOTICES.md) for other materials. Report security issues privately as described in [Security](SECURITY.md).

For the complete source registration walkthrough and working reference, see [Component Workshop](docs/COMPONENT_WORKSHOP.md) and [Component development](docs/COMPONENT_DEVELOPMENT.md). Presets are local configuration copies. Review explicitly selected text for private data.
