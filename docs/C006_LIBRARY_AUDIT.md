# C006.1–2 library audit

## Outcome and boundary

The current workspace can reopen a saved project by ID, but Workflows is a popover over the canvas and New repeats the examples catalog. Selecting an example immediately creates a project. The proposed library would let the operator recognize a saved circuit visually and return to its existing tab, then inspect a template before explicitly creating a copy.

This is the audit only. No application, schema or test changes are included. C006.1 and C006.2 below are proposals for owner review. No live inference, provider probe, publication or release action was performed.

## Baseline

- Branch `main`, HEAD `660ca1ac13c7fb56b4c9204708a0200d8cbc1f66`.
- C005.3.1 Contextual Inspector is present. Both `1a5e278` (workspace dock) and `660ca1a` (verification) are ancestors of HEAD. The inspector was preserved.
- The initial worktree contained a pre-existing, unstaged change to `AGENTS.md` adding a Russian UX instruction. It was left untouched. No overlapping application changes were present at inspection.
- [Roadmap](ROADMAP.md) still describes C006 as Public Release. The attached assignment explicitly assigns C006.1 to projects and C006.2 to templates and excludes release work. This audit follows that assignment and leaves roadmap numbering unchanged.
- [Handoff](../HANDOFF.md), [status](STATUS.md#c00531--owner-acceptance-pending), [acceptance](ACCEPTANCE.md), [backlog](BACKLOG.md), [workspace responsibility matrix](ARCHITECTURE.md) and [state ownership](STATE_MANAGEMENT.md) establish the existing boundaries. Owner acceptance remains separate from automated evidence.

## Findings and proposed checks

| Observation | Evidence | Reuse or correction | Slice | Verification |
|---|---|---|---|---|
| Same names can be separate projects | Three Hello records had distinct UUIDs, revision 1, and survived restart | Keep IDs and names; disambiguate by date and short ID | 1 | Three equal names, one card per ID |
| Reopening does not duplicate tabs | Two selections of the same ID left three existing tabs and three records | Reuse ID-based focus and mounted editors | 1 | Reopen twice; preserve draft, viewport and running state |
| Creation and duplication allow repeated names | Example selection inserts a new UUID; two duplicate requests with the same name both returned 201 | Allocate a free copy name transactionally; retain intentional independent copies | 1 | Concurrent copies, existing suffixes and long names |
| Opening loads whole definitions | `GET /workflows` returns every graph, including configs | Add a small project summary and allowlisted geometry projection | 1 | Payload inspection with private sentinel; 100 projects |
| Navigation can write viewport | Viewport PUT changes stored definition without incrementing revision | Separate opening time, graph modification and viewport persistence | 1 | Opening/search do not change modification time |
| Examples appear twice | `ExampleList` is mounted in Workflows and New | Separate Templates entry; New creates only an empty circuit | 1 | All old scenarios remain reachable |
| Knowledge creation precedes project insertion | A deliberately invalid project POST returned 422 after a profile and file had already been created | Make explicit instantiation atomic; preview reads metadata only | 2 | Failure leaves counts unchanged; retry creates one copy |
| Template metadata is split | Server file map, frontend list, category and fallback summaries differ | Consolidate catalog metadata and explicit instantiation | 2 | Inventory parity, provider-free previews, double-click guard |
| No persisted project timestamps or favorites | Workflow table has only ID, revision, definition | Add local metadata with legacy unknown dates | 1 | Upgrade a copied old database without rewriting definitions |

## Storage and navigation trace

The [SQLite store](../apps/server/src/shared/store.ts) owns the local database and migrations. The [shared contract](../packages/contracts/src/index.ts) defines `Workflow` and `WorkflowRecord`. A workflow row contains `id`, `revision`, `definition` JSON. The JSON contains name, nodes and positions, edges, optional groups, loops, budget, structured guidance description, bindings and viewport. It has no project-level free-text description, favorite, modification time or last-opened time. `description` is an authored guidance object with title, summary, use case, resources, steps, outputs and regions. Avoid overwriting it with a user-editable short description.

| Path | Reads and writes | Identity and labels |
|---|---|---|
| First startup | `createApp` checks migration 3. If not migrated and no workflows, reads and validates Hello JSON, inserts one row, records migration. Subsequent empty databases are not reseeded. | `randomUUID()`, revision 1, name and guidance from file |
| Workspace startup | `Workspace` fetches all workflows and example catalog. Browser localStorage restores valid tab IDs and active ID; without preferences it opens the first row in insertion order. Each mounted `Bench` loads bindings, runs and pins. | No new project ID. Tab labels use `definition.name`. Preferences are local to the browser. |
| Workflows | `Workspace` renders `records` in a popover. Name-only filter operates in memory. Selecting an open ID focuses it. Otherwise `openExisting` GETs the row and `opened` adds its ID once. | No insert on open. The row has no date or short ID. |
| New | `openNew` opens a modal. `create()` builds `blank(name)` or loads an example, then POSTs `/workflows`. | Server allocates UUID, revision 1. Blank uses entered name or Untitled circuit; examples use file name field. |
| Examples | `chooseExample` calls `create(example)`. GET `/examples/:id` reads JSON. Three Knowledge examples first POST to `/knowledge/examples/:id`, which creates fictional resources and returns a rebound graph. Then POST `/workflows`. | Every selection creates a new UUID. Graph name and structured description come from the file. Opening the list itself does not create resources. |
| Duplicate | `duplicate` flushes an open editor or GETs the source, then POSTs `/workflows/:id/duplicate` with revision and name. Server inserts in a transaction and copies local provider binding references. | New UUID, revision 1. UI appends ` copy` and truncates to 200 characters. No uniqueness check. Runs, pins and artifacts are not copied. Embedded graph text and knowledge references are copied with the definition. |
| Rename and autosave | `rename` uses editor rename or GET + PUT. `useWorkflowPersistence` debounces edits and PUTs with revision; content saves increment it. | Name is in graph JSON. Changing provider bindings can also increment revision. No edit timestamp exists. |
| Viewport | Editor `onMoveEnd` marks presentation changes; `flush` sends `/viewport` for viewport-only edits. Server writes JSON without changing revision. Initial fit is conditional and is not itself a user edit. | Same ID and revision. Viewport can change without a content revision, so revision alone cannot identify every serialized change. |
| Run | `Bench.start` flushes, requests a plan, obtains private-transfer approval when required, then POSTs `/workflows/:id/runs`. Engine records a new run and snapshot. | Run ID is separate from project ID. Opening or editing does not run inference. |
| History | `loadRuns` and `openRecord` GET `/workflows/:id/runs`; the endpoint selects up to 50 runs newest first. History and Results select recorded run IDs. | Run identity and `startedAt` belong to execution evidence, not project metadata. No project insert. |

Key sources are [workspace.tsx](../apps/web/src/pages/workbench/workspace.tsx#L178), [editor.tsx](../apps/web/src/pages/workbench/editor.tsx#L202), [workflow persistence](../apps/web/src/features/workflow-persistence/index.ts), [HTTP routes](../apps/server/src/app/server.ts#L36), [graph validation](../apps/server/src/modules/workflows/domain/graph.ts) and [run repository](../apps/server/src/modules/execution/infrastructure/sqlite.ts). The Knowledge interview has its own entry in [KnowledgeLibrary.startInterview](../apps/web/src/features/knowledge/index.tsx#L120), which creates a project and can bind a selected provider before opening it.

The workspace keeps one `Bench` mounted per open ID and hides inactive editors with `inert`. The ID list is deduplicated both on restore and on open. This preserves in-memory state when switching tabs, including drafts. Browser reload restores saved graphs and tab preferences, not unsaved drafts. Closing a tab flushes first. Library presentation currently toggles a popover and has no independent scroll restoration. The active execution is polled globally and is linked to the workflow ID. Library navigation must leave the existing editor instances and run ownership intact.

Deleting a project requires confirmation and removes its runs, artifacts, events, interactions, pins and provider bindings in a transaction. The server rejects deletion during an active run. It does not delete independent Knowledge resources. This destructive behavior should be made explicit in the new menu.

### Confirmed causes and open hypotheses

Repeated example selection and duplicate requests create distinct records with the same name. The browser does not create a second tab for an already open ID in the tested path. Different run IDs do not create project records. No evidence was collected from the owner's database, so the cause of any particular existing duplicate remains unknown. A fast double click may race the React `working` state before rerender. This is a risk, unverified in the browser exercise. Use a synchronous in-flight guard and server-side idempotency for one creation intent.

## Preview sources and privacy

- Node `position`, optional `size`, type/version and edge endpoints live in the workflow JSON. Group frames carry position, size, color, opacity and explicit member IDs. See [Group Frames](GROUP_FRAMES.md).
- Node accent comes from [componentAccent](../apps/web/src/shared/component-presentation/index.ts), which uses manifest presentation or behavior, renderer and capabilities. Wire color follows port type in [SignalWire](../apps/web/src/features/signal-wire/index.tsx). Frame colors are explicit. The editor uses [node dimensions and frame geometry](../apps/web/src/pages/workbench/editor.tsx#L422). Actual measured node heights can vary with content and zoom.
- There is no project thumbnail generator or thumbnail cache. Node Library previews describe registered components and are not project previews. The current list endpoint returns full definitions, including node configuration.
- Generate a static, bounded SVG or canvas projection from allowlisted coordinates, dimensions, safe palette keys, node categories and edge connectivity. Use generated local indices for references, never labels, config, prompts, outputs, profile content, filenames or provider requests. Unknown types use a neutral shape. Fit the union of node and frame bounds with padding independently of viewport. Draw directed edges including backward links and loop outlines where applicable. Execution graphs are DAGs with explicit bounded loop metadata, so loop presentation must use the declared loop scopes.
- Use deterministic default node dimensions when size is absent. Empty graphs get an empty state. Missing or invalid legacy coordinates get a clearly marked unavailable or partial preview without writing inferred positions back. Current schema requires finite positions, but old or malformed stored data must not crash the catalog.
- Compute projection on content save or lazily by graph revision and projection version. A separate cache can contain only the projection. Invalidate for geometry, edges, groups or manifest palette changes. Viewport changes need no thumbnail update. Fetch summary and projection without returning full graphs, and load a graph only on opening its editor. Avoid React Flow instances per card and never load execution history for previews.

## Example catalog and resource lifecycle

The [server example map and routes](../apps/server/src/app/server.ts#L84) map stable slugs to [25 portable JSON files](../examples/workflows/). The catalog reads each file and returns its name and optional structured description. The frontend [example list](../apps/web/src/pages/workbench/workspace.tsx#L36) independently defines labels, categories, rank and fallback summaries. The diagnostic has a separate button. Most older files lack structured descriptions. The server includes Genesis Machine, but the normal frontend list omits it despite its featured entry. Preserve access when consolidating.

| Files | Current scenarios | Dependencies and suggested placement |
|---|---|---|
| 01, 21, 22 | Hello Intelligence, Chat Reconstructed, MultiChat | Core candidates. One provider alias, conversation state for the latter two |
| 02, 03, 08, 11, 12, 15 | ChatGPT Disassembled, Controlled Amnesia, Context Laboratory, Temperature Bench, Brain Gym v2, Late Friend | Laboratory. Context Laboratory is the current diagnostic entry |
| 04, 05, 06, 07, 13, 14 | Internet Argument Machine, Broken Telephone, Human Interlock, Brain Gym, Brain Gym v3, Adaptive Interview | Laboratory or Applications. Human actions and bounded loops remain explicit |
| 09, 10, 23, 24 | Intellectual Department, Genesis Machine, Intellectual Conference, Useless Messenger | Applications or Playground. Genesis needs a catalog entry in the UI |
| 16, 17, 18 | Personal Context Laboratory, Digital Conscience, Writing Style Context | Laboratory or Applications. Explicit creation currently creates a fictional profile, and 18 also a fictional file |
| 19, 20, 25 | Know Thyself, Copium Detector, Flip-Flop Detector | Applications or Laboratory. 19 and 20 need explicit profile selection; 25 declares two provider aliases |

All 25 definitions remain available as source files. Category assignments above are proposals for C006.2, not current product categories. Current UI categories are Practical, Learning and Playful. `GET /examples/know-thyself` returns an unbound profile target. `GET /examples/copium-detector` returns unbound profile sources. A user must select resources explicitly. `POST /knowledge/interview-template` validates an explicitly selected profile and substitutes it into the graph. The three fictional Knowledge demo routes create resources before the separate workflow POST, without a shared transaction. An injected failure after the first request left one profile and one file with no new workflow. Reading the catalog did not create them.

### Core coverage for C006.2

| Requested scenario | Existing basis | Work needed |
|---|---|---|
| Simple request | Hello Intelligence | Reuse |
| Chat with memory | Chat Reconstructed | Reuse explicit bounded conversation state |
| MultiChat | MultiChat | Reuse independent routing |
| Document analysis | Writing Style Context has a local text source | Compose a dedicated file → context → inference → viewer graph |
| Selected profile | Personal Context Laboratory or Copium Detector | Reuse source contract with unbound explicit selection |
| Draft → Critique → Rewrite | Intellectual Department has review and synthesis | Compose a focused three-stage graph with existing components |
| Compare two models | Flip-Flop Detector has two aliases and Position Comparator | Verify actual independent routing; compose a dedicated comparison if its task differs |

Use existing registered components and portable definitions. The requested comparison must show outputs from the selected independent bindings. No new scheduler semantics or automatic profile attachment are indicated by this audit. Verify complete graphs with the registry and local deterministic fixtures during implementation.

## Reproduction and measurements

The production build was rebuilt with `npm run build`. Vite reported its existing large-chunk warning. The audit used macOS 15.8.3, arm64, Node 26.14.0, Google Chrome 159.0.8154.108 in headless mode and Playwright. The repository specifies Node 24, so these timings are a local baseline and should be repeated under Node 24 for acceptance. No user database was opened. Each server used a new mode-0700 temporary directory via `CIRCUITS_DATA_DIR`, loopback port 4476 or 4477, and was stopped and removed afterward.

1. Open a fresh production instance at 1280 × 800. Record the initial `GET /api/workflows` row. Use New → Hello Intelligence twice. Record the three IDs, select the first row twice through Workflows, then restart the server with the same temporary directory and reload the same browser context.
2. Observed IDs were `b5a0be7f`, `11eae3b6` and `954239d2` (shortened here). Counts were 1 → 3 → 3 → 3. All names were Hello Intelligence and all revisions remained 1. Three distinct tab IDs remained after restart. Each example came from the same file geometry. Opening the first ID twice added no tab or row.
3. On a separate temporary database, use the API to duplicate twice with the same requested name. Both returned 201 and distinct IDs with the same name. Change the viewport with revision 1 and read it back. The viewport changed and revision stayed 1. POST the Writing Style Context Knowledge route, then submit an invalid graph. The 422 left the created profile and file in place. A subsequent valid POST created one workflow.
4. For performance, delete the initial project through the API on a fresh isolated database and seed 0, 6, 30 and 100 Hello-shaped graphs through POST. The first three names were Hello Intelligence and the rest were Audit project N. Five warm browser repetitions at 1280 × 800 measured wall-clock time from reload to the navigation rail and from clicking Workflows to the last row attached. These are automation timings, not human interaction times or guaranteed paint timings. The raw uncompressed UTF-8 response body size was measured separately. Catalog response was 15,112 bytes in the first run.

| Projects | Workflow response bytes | Median reload to rail | Median click to rows | Click range |
|---:|---:|---:|---:|---:|
| 0 | 2 | 38 ms | 34 ms | 30–40 ms |
| 6 | 11,260 | 30 ms | 42 ms | 33–45 ms |
| 30 | 56,280 | 31 ms | 43 ms | 41–44 ms |
| 100 | 187,600 | 34 ms | 42 ms | 25–46 ms |

An independent 100-project run with three Hello records and differently formatted names returned 187,704 bytes. This small repeated graph does not establish performance for 100 large graphs. Startup also loads the catalog and any restored editors. The current UI has no thumbnails, so no thumbnail timing exists.

### Actions and screenshots

Reopen a closed project takes two clicks from the editor, Workflows then the project row. Reopen an already open project also takes two clicks from that starting point. Searching adds text entry. Create a template copy takes two clicks through New → example, or Workflows → example when visible. Scrolling and search can add actions. No separate Use template confirmation exists. Duplicate takes Workflows → Duplicate and opens the copy. A first-time install already has one Hello project.

The following actual production captures were visually inspected. They use fictional local data and no provider configuration.

| Surface | 1280 × 800 | 1920 × 1080 |
|---|---|---|
| Workflows | [Initial](images/c006-audit/workflows-1280.png) | — |
| Search and equal names | [Search](images/c006-audit/search-1280.png), [three records](images/c006-audit/three-hello-1280.png) | [Three records](images/c006-audit/three-hello-1920.png) |
| New | [New dialog](images/c006-audit/new-1280.png) | [New dialog](images/c006-audit/new-1920.png) |

The popover obscures much of the canvas at laptop width. Repeated names have no visible distinguishing metadata. New and Workflows both contain an independently searchable example list. The screenshot alone cannot establish duplicate identity, which is why the ID and count checks were performed.

## Proposed implementation order

### C006.1 — Workflow Library and project management

1. Add local project metadata and a compact summary endpoint. Keep existing workflow IDs, JSON, revisions and run foreign keys. Migrate by adding a metadata table keyed by workflow ID, with nullable modification and last-opened timestamps, favorite and short description. Retain unknown legacy dates and use stable insertion order as a fallback. Do not infer descriptions from private content. Update modification time on actual content changes, and last-opened time only on explicit opens. Keep revision checks and viewport-only behavior separate.
2. Add the allowlisted geometry projection and bounded static renderer. Test unknown types, empty graphs, legacy coordinate failures, groups, large graphs and private sentinels. Cache only safe geometry with a version key. Save and invalidate consistently.
3. Replace the popover with a workspace library under the tab strip. Keep editor instances mounted. Add one name/description search, recent-open default, modified sorting, favorites, accessible cards and menus. Restore library query, sort and scroll when returning. Keyboard activation, visible focus, Escape and long names need explicit checks.
4. Move rename, description, duplication and confirmed deletion into card actions. Prevent nested actions from opening the card. Allocate `Name (2)` and later suffixes atomically; preserve all old names. Review whether copies should retain local provider bindings. Existing duplication copies binding references, not credentials. The requested independent copy should avoid silently transferring private selections or secrets.
5. Make New create a blank circuit and add Templates beside Workflows using the existing catalog as a temporary entry point. Preserve first-run guidance and all old examples. History remains run-specific. Verify 0, 6, 30 and 100 projects, ten deterministic runs on one ID, restart, copy isolation, deletion cancel/confirm and legacy database opening. Compare the same baseline datasets and viewport sizes.

### C006.2 — Visual Template Gallery and Core Workflows

1. Consolidate file mapping, display metadata, category, dependencies and availability into one catalog. Separate read-only metadata and sanitized example results from instantiation. Categories become Core, Laboratory, Applications and Playground. Include diagnostics and Genesis.
2. Reuse the library shell with separate template search and filters. Add cards, details, Example result / View graph, dependency guidance and a direct Use template action. Use the same geometry renderer. Opening or switching previews must create no projects, tabs, runs or Knowledge resources.
3. Introduce a single explicit instantiation operation. Allocate a unique name and ID, bind only explicitly selected resources, create any intentionally requested fictional resources in the same transaction, and roll back on failure. Protect double clicks with an in-flight guard and idempotency key. A second intentional creation gets a different ID and name. Do not start a run.
4. Complete the seven Core scenarios in the coverage table. Prepare labeled fictional result examples from local fixtures and verify the actual graph paths, including independent provider routing. Missing providers must allow inspection and lead to existing settings. Any genuine engine gap is recorded for owner review.
5. Verify repeated preview, creation failure and retry, double-click versus two intentional creations, privacy and all legacy examples. Capture matched 1280 × 800 and 1920 × 1080 views and update the usage and acceptance guides in the implementation slices.

## Risks and deferred items

Old workflow descriptions are structured guidance and must survive metadata changes. Existing graph configs may contain private text and local knowledge IDs. A projection must be constructed by allowlist, with no raw JSON caching or transmission. Old definitions may contain unknown components or missing resource references. Preserve them and show safe unavailable states. Deletion currently removes execution evidence. Multi-tab edits and viewport-only writes require care because viewport changes do not increment content revision.

Adjacent ideas for later backlog triage include user-authored covers, Save as template, marketplace and extension installation. The existing [backlog](BACKLOG.md) also records first-run provider and stage-discovery issues. No changes to chat, context, tools, settings, providers, release scope or roadmap numbering are proposed here.

Only the build, isolated browser observations and targeted API checks were performed for this audit. The full regression suite and implementation acceptance gates remain for the respective slices. No source, schema or test changes were made. Stop here for owner review.
