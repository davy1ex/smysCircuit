# C001 review handoff

## Launch

1. Use Node 24 on macOS and run `npm ci && npm run build && npm start`.
2. Open [127.0.0.1:4317](http://127.0.0.1:4317).
3. Review the initial connected circuit, edit text, drag nodes, save and reload. Add nodes from the library and connect their typed ports.
4. Configure a provider only when ready. Select it on the inference node. Changes autosave. Run executes the latest edits. The inspector’s Circuit tab optionally previews endpoints, inputs and call count. Trust an external destination when configuring it.
5. Inspect Inputs, Raw, Execution and Outputs after a run. Observe partial text and Stop behavior with a streaming provider. A cancelled stream never commits to the viewer.
6. Review keyboard port buttons, shortcuts, zoom, pan, text scrolling, viewer resizing, and physical trackpad behavior at 1280×800.

No live provider has been used. For the required live smoke, the owner must approve the exact endpoint, model, input sensitivity and maximum of one request. A connection test is a separate request requiring separate approval.

## Verification

Run `npm run check && npm run build && npm run test:e2e`. See [STATUS](docs/STATUS.md) for actual results. Browser tests use a local deterministic provider fixture and do not establish remote provider compatibility.

## Extension review

Read [COMPONENT_CONTRACT](docs/COMPONENT_CONTRACT.md). Register a reviewed definition in `packages/components/src/index.ts` with its manifest, Zod configuration, typed ports, capability declaration and handler. The server composes the registry. The scheduler uses its interface. A test-only registered transformation exercises this path.

## Limits

C002 and later functionality remain outside this checkpoint. The initial LLM component uses inline instructions and a locally bound provider. The full catalog, portable import/export, partial runs, pins, profile sources and human interlocks remain future work. Remote IPv6 endpoints are unsupported. Provider compatibility and live output await owner authorization. Physical trackpad behavior and product acceptance require owner review. License approval remains pending.
