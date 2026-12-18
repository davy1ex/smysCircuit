# Settings and preferences

Open **Settings** at the bottom of the workspace rail. Search by setting name or topic, or select a grouped category. Tab reaches navigation controls. Up, Down, Home and End move between categories. **Models** opens the same window on **Models & Providers**. Changes to preference fields save on change for switches and on Enter or leaving a numeric field. Value sources appear beside overridden settings or through the information button. Reset appears for modified values and restores the default. Reset category clears that category's application preferences. A revision conflict is shown and the latest stored values are reloaded.

## Scope and ownership

| Surface | Scope and defaults | Editing and source |
|---|---|---|
| General | Installation, animations on | Settings. System reduced motion remains respected. |
| Canvas & Editor | Installation defaults, overview and follow off | Settings. Canvas controls can override the current view. Follow starts on a newly observed run when enabled and manual navigation stops it. |
| Models & Providers | Local profile, 60-second request and inactivity deadlines, no output ceiling by default | Existing profile editor. Keys are write-only. Trust belongs to the destination and is cleared when it changes. Saving does not contact the provider. |
| Inference | Installation sampling fallback, temperature and top P unset | Settings. Select a profile in the preview to see its resolved values and sources. |
| Execution | Installation defaults, 20 model calls and 300 active seconds | Settings. A workflow's explicit execution budget takes priority. Edit or remove it in Execution budgets. |
| Knowledge & Privacy | Local resources and per-selection privacy | Knowledge library and node controls. Private external transfer requires separate plan approval. |
| Storage | SQLite and vault in the data directory | Preferences-only export in Settings. Workspace tabs, dock and library preferences remain in browser storage. |
| About | Application information | Read-only. |
| Canvas view | Per workflow viewport and zoom | Canvas controls, saved with the workflow. |
| Component Workshop | Local named presets | Node actions and Node Library. Presets copy selected allowed fields. They remain outside preferences export. |
| Component configuration | Per node and portable workflow | Canvas, Inspect and Node Focus. Connected values take priority where declared. |

## Resolution

Generation fields resolve individually from application fallback, legacy profile output limit, provider generation defaults, local node settings and connected parameter inputs. The legacy output limit remains a ceiling. Unsupported application fallback fields are omitted for a profile with a warning. Explicit unsupported settings still fail validation. Profile preview shows the values before node and wire overrides. Recorded Node Focus evidence shows the actual effective values and field sources for an attempt.

The workflow budget overrides application defaults as a whole. Provider deadlines and inactivity limits remain separate. Human waiting is excluded from active time. The plan hash includes effective execution defaults and sampling fallbacks. Each run captures them in its snapshot, including across a durable human wait. Changing preferences does not rewrite workflows or historical evidence. Legacy snapshots without settings use the original built-in budget and no application sampling overrides.

## Storage and privacy

Application preferences are revisioned in SQLite. Export contains only validated registered preference overrides and a format version. Provider profiles, endpoints, credentials, trust, resources, workflow contents, presets and run evidence are excluded. Export is a local download. Back up the entire private data directory, including its matching vault key, for recovery. Browser workspace state can be lost when browser storage is cleared.

## Extending the registry

Add a category and a setting to `createSettingsRegistry` in the shared contracts. Supply a unique ID, description, scope, validated default, Zod schema and editor metadata. Categories are ordered by their numeric order. The generic Settings view renders registered scalar fields and supports search and reset. Add a consumer that resolves the value through the registry and document its ownership. Settings intended for execution require snapshot and precedence tests. Never register secrets or private resource selections as exportable preferences. Source changes require review and a rebuild.

## Verification and limits

See the [C006.3 review](C006_3_REVIEW.md) for production captures, manual acceptance and test evidence. Provider management retains the existing functionality. Provider experience improvements belong to C006.4. No dynamic extension installation or new provider adapters are included.

## Process configuration

Launch-time configuration remains in environment variables. `PORT` selects the loopback port and `CIRCUITS_DATA_DIR` selects the owner-only data directory. Environment-managed provider configuration uses `CIRCUITS_PROVIDER_ENDPOINT`, `CIRCUITS_PROVIDER_MODEL`, `CIRCUITS_PROVIDER_KEY` and the optional provider runtime limit variables documented in the operator guide. Managed profiles remain read-only in Settings and still require explicit external destination trust. These process settings are excluded from preferences export.

## Existing local controls

The workspace key `thinking-circuits.workspace.v1` stores open tabs and per-workflow dock width, visibility, mode, Follow Run and selected result. Monitor Mode uses `thinking-circuits.monitor.v1`. Node Library view, bookmarks and collapsed sections use `thinking-circuits.component-library.v1`. Canvas follow and overview can be changed for the mounted canvas. Pan and zoom are saved with the workflow. Execution pins and provider bindings are local workflow associations. Prompt presets, component presets and Knowledge resources have separate SQLite libraries.

Optional environment provider limits are `CIRCUITS_PROVIDER_REQUEST_DEADLINE_SECONDS`, `CIRCUITS_PROVIDER_STREAM_INACTIVITY_SECONDS` and `CIRCUITS_PROVIDER_MAX_OUTPUT_TOKENS`. Each is validated at startup. Provider transport size limits and hard execution bounds are application constraints and have no global editor.

[Settings UI comparison](C006_3_1_SETTINGS_REVIEW.md) documents the C006.3.1 visual review.

## Models and providers

The embedded Models page supports connection presets, explicit model discovery, manual IDs and a local default. See [Models & Providers](MODELS_PROVIDERS.md). Provider configuration remains outside registered preferences and preferences export. Settings category and field registration remain available for source extensions.
