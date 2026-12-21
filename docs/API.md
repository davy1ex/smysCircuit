# HTTP API

> This endpoint summary originated at an earlier checkpoint. The complete current route definitions and validation are in [server.ts](../apps/server/src/app/server.ts), including human actions, knowledge, document and search operations.


All routes are served by app/server.ts under /api. Browser mutations require an accepted Origin and Host. Bodies are JSON with a 1 MiB server limit. Errors contain code, message and requestId. These are local API contracts, not a public authenticated service.

| Method and path | Behavior |
|---|---|
| GET /health | Status and busy flag |
| GET /execution/active | Active run identity, workflow ID and status or null, plus provider probe status |
| GET /components, /data-types | Registry manifests and type descriptors |
| GET /examples/:id | Inert Controlled Amnesia, Context Laboratory, Internet Argument Machine or Broken Telephone definition |
| GET /workflows | List records |
| POST /workflows | Create from {graph}, including import |
| GET /workflows/:id | Read record |
| POST /workflows/:id/duplicate | {revision, name}, create independent copy with local provider mappings |
| DELETE /workflows/:id | {revision}, remove workflow and its local history and pins unless running |
| PUT /workflows/:id | {revision, graph, providerBindings?}, reject stale revision; local binding edits apply to future runs |
| GET /workflows/:id/provider-bindings | Local alias to provider ID map |
| PUT /workflows/:id/provider-bindings/:alias | {providerId}, advance revision on change; available during execution |
| GET /workflows/:id/pins | Node to run ID map |
| GET /workflows/:id/execution-data | Preview counts, active flag and confirmation token for clearing |
| DELETE /workflows/:id/execution-data | {confirmation: workflow ID, token}, transactionally clear recorded execution data and pins |
| PUT /workflows/:id/pins/:nodeId | {runId} to pin, {} to unpin |
| GET, POST /providers | List safe DTOs or create profile |
| PUT /providers/:id | Update profile, optional key or removeKey and trustEndpoint |
| POST /providers/:id/trust | {approved:true, revision, endpoint} |
| POST /providers/:id/probe | {approved:true, revision, endpoint, model, maxCalls:1, sensitivity:'non-sensitive'} |
| GET, POST /prompts | List or create {name, content} |
| PUT /prompts/:id | Update {name, content, revision} |
| DELETE /prompts/:id | Delete user preset with {revision} |
| POST /workflows/:id/plan | {revision?, scope?} returns hash, calls, destinations, sources, derived and optional requiresPrivateTransfer |
| POST /workflows/:id/runs | {mode:'configured', revision, scope?, approved:true, planHash, maxCalls, privateTransferApproved?} returns 202 |
| GET /workflows/:id/runs | Latest 50 run bodies |
| GET /runs/:id | Run body and attempts |
| POST /runs/:id/cancel | Abort active run if matching |
| GET /runs/:id/nodes/:nodeId | Recorded attempt |
| GET /runs/:id/events?afterSeq=N | SSE with id and JSON data, honors Last-Event-ID |
| GET /artifacts/:id | Committed artifact |

Scope modes are workflow, node, upstream and replay with nodeId, optional runId and usePins. The legacy authorization form with sensitivity instead of configured mode remains accepted. Prefer configured mode. Plan and start must use matching scope and call count. Rename uses the revisioned workflow PUT. Provider deletion and arbitrary filesystem access are unavailable. Human decisions use the interaction endpoint documented below. Registered Markdown working copies have separate review and import endpoints. Workflow export is generated in the browser.

Provider input requires alias, endpoint, model and stream. Credentials are write-only. External endpoint changes require trust. Prompt builtins cannot be edited or deleted. See [Execution](EXECUTION.md) and [Security](SECURITY.md).

## Human actions

POST `/api/workflows/:id/runs/:runId/interactions/:interactionId` with an action of approve, edit with value, submit with value, reject or cancel. The server validates the mode and scope and returns the updated run. Obsolete requests return 409. GET run and event endpoints expose waiting state and local decision evidence. The active endpoint includes waiting runs.

## Provider runtime limits

POST and PUT /api/providers accept an optional `runtimeLimits` object with integer `requestDeadlineSeconds` (1–3600, default 60), integer `streamInactivitySeconds` (1–3600, default 60), and optional integer `maxOutputTokens` (1–131072). Unknown fields are rejected. Omitting the object on creation uses defaults. Omitting it on update preserves the stored limits. Providing the object applies defaults to omitted time fields and clears an omitted token limit.

Safe provider DTOs include the effective limits. When configured, the OpenAI-compatible adapter sends `max_tokens` in the actual request. Omitting the token limit leaves it to the provider. Providers that reject the parameter return an error without a retry. Attempts retain the provider snapshot, sanitized request and diagnostic. The request.sent event includes runtimeLimits. Diagnostics can include code, stage, phase, timeoutMs, elapsedMs and httpStatus.

The read-only environment profile accepts optional `CIRCUITS_PROVIDER_REQUEST_DEADLINE_SECONDS`, `CIRCUITS_PROVIDER_STREAM_INACTIVITY_SECONDS` and `CIRCUITS_PROVIDER_MAX_OUTPUT_TOKENS` alongside its existing endpoint and model variables. The same ranges and defaults apply. Invalid values prevent startup.

### Recorded component configuration

`GET /api/runs/:id/nodes/:nodeId/config` returns the node identity, type, version and configuration from the stored run snapshot. Configuration can contain private text. The focused workspace requests it on explicit disclosure.

## Generation profile fields

Provider POST and PUT accept optional dialect, reasoningModel and generationDefaults. Dialect is generic, openai, lm-studio or vllm. Defaults contain optional sampling and options objects. Unsupported settings are rejected. The legacy maximum output token value remains a ceiling. See [Inference configuration](INFERENCE_CONFIGURATION.md).
