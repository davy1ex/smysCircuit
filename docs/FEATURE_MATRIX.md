# Feature inventory

Status refers to C002.2 baseline. Evidence names point to tests, not owner acceptance.

| Capability | Status | Behavior and implementation | Evidence | Limits |
|---|---|---|---|---|
| Workflow creation | Implemented | POST workflows, New dialog | controlled-amnesia.spec, circuit.test | One active editor |
| Saving | Implemented | Revisioned autosave, persistence hook | live-wire delayed save/conflict | No durable unsaved drafts |
| Switching | Partial | Selector loads one workflow after flush, workbench | browser workflow examples | No tabs or independent open state |
| Renaming | Missing | Definition has name | schema only | No rename control |
| Workflow duplication | Missing | Export/import creates a copy | circuit.test roundtrip | No dedicated action |
| Workflow deletion | Missing | No route | route inspection | No delete |
| Canvas | Implemented | React Flow pan, zoom, drag, resize | live-wire, execution-visualization | Physical trackpad pending |
| Node creation/configuration | Implemented | Catalog and inline fields, circuit-node | controlled-amnesia, context-laboratory | Generic controls only |
| Node duplication | Implemented | Selection action copies node | workbench source | Does not copy wires |
| Connections | Implemented | Typed ports, toggle and order | context-laboratory, graph.test | Server authoritative |
| Prompt library | Implemented | Revisioned CRUD and copy into node | circuit.test, controlled-amnesia | Builtins read-only |
| Provider management | Partial | Create/edit, trust, probe, environment profile | circuit.test, live-wire | No delete UI or route |
| Context | Implemented | Ordered documents and adapters | context.test, context-laboratory | No file/profile sources |
| Execution | Implemented | Workflow, node, upstream, replay, local pins | circuit.test | Sequential single slot |
| Streaming | Implemented | SSE events, partial preview, cancel | live-wire, circuit.test | Snapshot polling behind UI |
| Artifact inspection | Implemented | Node outputs, input and raw request tabs | live-wire, context-laboratory | Local sensitive data visible |
| Run history | Partial | Latest 50 per workflow, selector | circuit.test, workbench source | No deletion or retention UI |
| JSON portability | Implemented | Import creates inert record, export definition | controlled-amnesia, circuit.test | Local bindings excluded |
| Community extensibility | Partial | Trusted source registry example | custom type integration test | Manual registration, no custom renderer plug-in |
| Human Interlock | Planned | Example is a design fixture | examples/workflows/02-human-interlock.json | No durable gate |
| Copium Detector | Planned | Example is a design fixture | examples/workflows/03-copium-detector.json | No profile/file or role engines |

See [Audit](ARCHITECTURE_AUDIT.md) and [Testing](TESTING.md) for verification scope.
