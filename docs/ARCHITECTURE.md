# Architecture

Greenfield npm workspace. Node 24, TypeScript, React/Vite, @xyflow/react, Fastify, Zod, node:sqlite. Pin actual versions and lockfile during bootstrap. No dependency versions or platform results assumed from predecessor.

```text
apps/web/src/{app,pages,widgets,features,entities,shared}/
apps/server/src/app/                  # composition, config, lifecycle
apps/server/src/modules/
  providers/{domain,application,infrastructure,http}/
  workflows/{domain,application,infrastructure,http}/
  execution/{domain,application,infrastructure,http}/
  context/{domain,application,infrastructure,http}/
apps/server/src/shared/               # db, vault, errors, policies
packages/contracts/src/               # wire schemas and portable types
packages/component-sdk/src/           # server-neutral definitions, narrow service ports
packages/components/src/{core,presets,community}/
prompts/                              # versioned editable default instructions
examples/{workflows,profile}/
tests/{architecture,unit,integration,e2e,fixtures}/
```
Create directories only when used by approved slices. Example layout is a design constraint for dependency direction, not a mandate to generate empty modules.

## Dependency rules
Frontend FSD app > pages > widgets > features > entities > shared. Cross-slice imports through public entry points; no same-layer peer imports. React Flow lives in presentation, never defines domain identity or scheduling. Browser cannot import server code or vault types. Backend domain has no HTTP/DB/UI imports; application depends on domain ports; infrastructure implements ports; HTTP adapts DTOs; composition wires dependencies. Cross-module dependencies use narrow public application contracts. Shared code cannot import modules. Components depend on SDK, browser-safe contracts and declared services; execution engine depends on registry interface, not concrete node types. A composition registry wires actual components. Add static dependency checks and negative cases.

## Runtime
One loopback Fastify process serves built UI and same-origin API; Vite dev proxy on loopback. SQLite WAL, foreign keys, versioned migrations, owner-only data directory. OS process/DB instance lock to prevent multiple writers; recover stale state on restart. No transaction spans model I/O or human wait. Transactions for state transitions, artifact commits and revision checks. Use server-side SSE with sequenced events and resume/reconciliation. The UI never schedules downstream work.

## Provider gateway
Reuse safe patterns from predecessor only if available, inspected and permitted. One OpenAI-compatible Chat Completions adapter with streaming/nonstream response validation, cancellation, timeouts, safe error mapping, exact base URL/model, optional bearer. Named local profiles + optional environment profile (write-only credentials); no implicit mixing or fallback. Profile reference and model options captured in execution snapshot, no secrets. A node may reference configured default explicitly or consume a model-ref wire, never both. Reject unsupported parameters or expose capabilities; no silent drops. No arbitrary provider adapter claims without test. Tools port deferred until explicit tool execution contract.

## Execution registry and data
Registry validates type/version/config/ports and dispatches to handlers. Handler uses injected narrow services (LLM, profile read, authorized filesystem) and cancellation signal. Engine owns scheduling, limits, events, persistence and approvals. Components cannot mutate graph or schedule arbitrary downstream nodes. Same logical artifact may feed multiple downstream ports; immutable snapshots prevent cross-branch contamination. File/profile source values captured on execution and preserved with provenance; no raw secrets in snapshots.

## Persistence
Versioned SQLite tables for workflow definitions/revisions, viewport, local bindings/profiles/prompt library, runs, attempts, artifacts, event sequence, pins, gates; only create tables required by each slice. Bounded artifact sizes and retention; deletion explicit. Store workspace-managed UTF-8 documents as files, with records for authorized roots and profile section metadata; portable definitions do not embed personal file data. Profile editing and file writes follow SECURITY.

## Trust model
Single local operator, not multi-tenant. Loopback is necessary but not sufficient: Host/Origin checks, CSRF defenses, CSP, no remote page access. Imported JSON is untrusted. Source-installed code is trusted as the OS account, not sandboxed. See SECURITY.

## C002.1 presentation state

The browser's shared execution view consumes the existing run event stream and tracks node status and resolved artifact deliveries by run identity. React Flow selection and viewport state remain editor concerns. Node and wire renderers receive derived presentation data without mutating workflow definitions. Snapshot refreshes are guarded by run ID.

The previous canvas click could produce a move-end event without a viewport change. Its unconditional save advanced the workflow revision, and wire animation was gated on a matching revision and clean editor. The fix compares move-start and move-end coordinates before saving and removes revision and selection from activity decisions.

## C002.2 shared protocol

Browser-safe contracts define type schemas, registry descriptors, document hashing and request construction. The server component registry owns the type registry. The editor obtains its descriptors from the server and applies the same exact compatibility rule. The executor validates values and records provenance. The provider adapter sends the body built by the shared request function. Reviewed extensions register types before components at the composition root.
