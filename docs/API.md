# API v1

C001 implements the routes below for health, components, workflows, providers, run inspection and cancellation. The remaining routes describe later slices. The implemented C001 additions are `POST /api/workflows/:id/plan`, `GET /api/workflows/:id/provider-bindings` and `PUT /api/workflows/:id/provider-bindings/:alias`. A workflow PUT may include `providerBindings` to save bindings atomically with the definition. Direct binding changes also advance the workflow revision. The editor supplies `revision` to the plan endpoint and starts with `planHash`, `approved: true`, `maxCalls`, `mode: configured` and `revision`. The server rejects stale revisions and plans. Legacy explicitly classified authorization remains supported. External provider saves require `trustEndpoint: true` for a new destination. `POST /api/providers/:id/trust` accepts `approved: true`, `revision` and the exact `endpoint` for an existing profile. Provider probes require exact endpoint, model, revision, non-sensitive input and one-call approval.

## Design targets and route conventions

Same-origin JSON REST and server-sent events. Later-slice routes remain design targets. Zod schemas for every request/response; errors `{code,message,requestId}` with no secrets. Revisions on mutable data, 409 for stale/conflicting operations. Bound payloads. Validate server-side independent of UI.

| Method/path | Purpose |
|---|---|
| GET /api/health | Safe boot/health status |
| GET /api/components | Browser-safe registry catalog and supported capabilities |
| GET, POST /api/workflows | List/create workflows |
| GET, PUT, DELETE /api/workflows/:id | Read/update validated graph with expected revision / confirmed delete |
| PUT /api/workflows/:id/viewport | Save layout camera independently |
| POST /api/workflows/import | Validate portable JSON and return preview/new draft; no execution |
| GET /api/workflows/:id/export | Portable definition only |
| GET, POST /api/providers | List safe DTOs, create profile; keys write-only |
| PUT, DELETE /api/providers/:id | Revise/delete local profile; conflict rules |
| POST /api/providers/:id/probe | Explicit approved connection test |
| GET, PUT /api/profile | Read/edit local human profile with revision |
| GET, POST /api/bindings | List/create local aliases after root authorization |
| PUT, DELETE /api/bindings/:id | Revise/delete binding; no unrestricted path enumeration |
| GET, POST /api/prompts | List/create versioned prompt templates |
| PUT, DELETE /api/prompts/:id | Edit/version/delete, preserve recorded run references |
| POST /api/workflows/:id/plan | Validate proposed mode, target, refs, pins, effects; no inference |
| POST /api/workflows/:id/runs | Start with plan token/hash, expected revision, explicit authorization |
| GET /api/workflows/:id/runs | List execution summaries |
| GET /api/runs/:id | Snapshot and status |
| GET /api/runs/:id/events?afterSeq=N | Ordered SSE + reconnect |
| GET /api/runs/:id/nodes/:nodeId | Attempt, inputs, sanitized request, output references, metrics |
| GET /api/artifacts/:id | Local bounded artifact body |
| POST /api/runs/:id/cancel | Idempotent cancellation request |
| POST /api/runs/:id/gates/:attemptId/decision | Single-use approve/edit/reject with expected gate revision |
| POST, DELETE /api/workflows/:id/pins | Explicit artifact pin/unpin; validate eligibility and revision |
| DELETE /api/runs/:id | Confirm terminal run deletion; reject if referenced by pins or remove refs explicitly |

Start payload includes `mode: workflow|upstream|node|replay`, `targetNodeId` where relevant, selected artifact bindings keyed by port, prior attempt ID for replay, selected pins, limits, authorization scope. Plan is validated again on start; stale plan cannot run. Source contents not fully known before execution may need additional approval before external send. Gate decision never changes graph definition. Use `202` for accepted asynchronous execution, `409` for active slot/revision conflict, `422` for graph validation, `413` for limits. UI reconciles using run snapshot; disconnecting SSE alone does not cancel server run.

## C002 implemented routes

* `GET, POST /api/prompts` lists and creates presets.
* `PUT, DELETE /api/prompts/:id` edits or deletes a user preset with its expected revision. Built-ins are read-only.
* `GET /api/examples/controlled-amnesia` returns the inert example definition.
* `GET /api/workflows/:id/pins` lists local pins.
* `PUT /api/workflows/:id/pins/:nodeId` accepts a successful run ID or an empty object to unpin.
* `POST /api/workflows` accepts `{graph}` for import. The browser exports the definition directly.
* Plan and configured run requests accept an optional `scope` with `mode` set to workflow, node, upstream or replay, plus `nodeId` and `runId` as applicable. `usePins: false` disables pin reuse. Send the same scope to both routes.

Other routes in the design table remain future targets where no implementation exists.

## C002.2 routes

- `GET /api/data-types` returns registered type descriptors and JSON schemas.
- `GET /api/examples/context-laboratory` returns the inert example definition.
- Plan responses may include `requiresPrivateTransfer`. Starting that plan requires `privateTransferApproved: true` in the authorization body. The browser requests explicit approval before starting.
- The existing Raw inspector displays the exact provider payload. Context configuration migration occurs on workflow read and save.
