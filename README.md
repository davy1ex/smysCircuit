# Thinking Circuits

**Stop chatting with computers. Start wiring them.**

A local visual workbench for building and inspecting reusable LLM circuits. C002 adds explicit context, reusable prompts, scoped execution and portable workflows to the registry-driven canvas.

## Run locally

Use Node 24 and npm on macOS.

```sh
npm ci
npm run build
npm start
```

Open [the workbench](http://127.0.0.1:4317). The initial circuit is editable and unconfigured. Open **Providers**, enter an OpenAI-compatible base URL such as `http://127.0.0.1:1234/v1`, the exact model ID and an optional bearer key. Trust external destinations when configuring a profile. Select the profile on the inference node. Changes autosave, and **Run** executes the latest editor state immediately. Use the inspector’s **Circuit** tab to preview destinations and call count. **Test connection** requires explicit authorization for one request.

The provider endpoint is a base URL. The adapter appends `/chat/completions`. No provider is contacted on startup or while editing. Remote HTTPS and explicit loopback HTTP are supported. Remote destinations must resolve to public IPv4 addresses. Redirects are rejected.

Data defaults to `~/.thinking-circuits`. Set `CIRCUITS_DATA_DIR` to a dedicated owner-only directory and `PORT` to change the loopback port. The optional read-only environment profile uses `CIRCUITS_PROVIDER_ENDPOINT`, `CIRCUITS_PROVIDER_MODEL` and optionally `CIRCUITS_PROVIDER_KEY`. It must be selected explicitly. Keep credentials out of shell history.

## Develop and verify

```sh
npm run dev
npm run check
npm run build
npm run test:e2e
```

Development opens the Vite endpoint at [127.0.0.1:5173](http://127.0.0.1:5173) with the API on port 4317. Browser tests use an installed Google Chrome on macOS or the Playwright Chromium installation. Tests use isolated data and a deterministic loopback HTTP fixture. They make no live model calls.

See [STATUS](docs/STATUS.md) for evidence and outstanding acceptance, [HANDOFF](HANDOFF.md) for review steps, and [C001 plan](docs/C001-PLAN.md) for scope.

## Workbench

Drag nodes by their headers. Connect typed handles by dragging, or focus the output and input port buttons and press Enter. Double-click empty canvas to add a node at that position. Search the library with `/`, save with Command/Ctrl+S, and use Escape to dismiss dialogs or a pending connection. Select a wire to disable it. The inspector exposes recorded inputs, request, execution details and outputs. The console shows sequenced events. Viewer content can be copied or downloaded.

## Architecture and extension

The workspace uses TypeScript, React Flow, Fastify, Zod and SQLite. Shared browser-safe contracts live in `packages/contracts`, the source extension interface in `packages/component-sdk`, and registered components in `packages/components`. The server owns scheduling and execution. Definitions, run snapshots, artifacts, and local provider bindings are separate.

Read [AGENTS.md](AGENTS.md), [architecture](docs/ARCHITECTURE.md), [component contract](docs/COMPONENT_CONTRACT.md), [security](docs/SECURITY.md), and [acceptance matrix](docs/ACCEPTANCE.md) before extending the project. Later slices remain unimplemented. Source extensions execute with local OS permissions and require manual review and registration.

The design package also includes the [PRD](docs/PRD.md), [UX](docs/UX.md), [roadmap](docs/ROADMAP.md), [execution semantics](docs/EXECUTION.md), [workflow format](docs/WORKFLOW_FORMAT.md), [node catalog](docs/NODE_CATALOG.md), [video scenarios](docs/VIDEO_MVP.md), and [decisions](docs/DECISIONS.md). Live Wire and Controlled Amnesia are runnable with a configured provider. Later examples remain design fixtures.

License target is MIT, pending owner approval and identification of the copyright holder. See [LICENSE.template](LICENSE.template).

## Controlled Amnesia

Choose **New → Controlled Amnesia example**, configure a trusted provider, then select it on the Shared model node. Run the circuit to compare the two viewers. Select the opinion wire and disable it. Select Opinion-aware critic and choose **Run Node** to reuse the explicitly selected run's unchanged upstream outputs. Inspect **Raw** to see the outgoing request. Use **Run Upstream** if inputs are missing or stale.

Select an inference node to pin its committed output or replay recorded inputs with current settings. The Prompts toolbar opens the persistent library. System Prompt nodes can load copied instructions or save them as a preset. Import creates an inert new circuit and requires local provider binding. Export includes embedded text and instructions, so review them before sharing.

Review [C002 handoff](HANDOFF.md) and [fixture evidence](docs/STATUS.md).

## Context Laboratory

Choose **New → Context Laboratory example**, then select a configured provider on Shared model. Edit or reorder documents on Field notes and reorder source connections on Combined context. Run to inspect both inference requests in Raw. Disable the context wire into With context and run that node again using the selected compatible run. Pin a committed context output to reuse it on subsequent runs.

See [Data Protocol](docs/DATA_PROTOCOL.md) and [C002.2 review steps](HANDOFF.md).
