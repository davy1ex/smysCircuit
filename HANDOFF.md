# Standalone Researcher handoff

Review [Researcher](docs/RESEARCHER.md) and [Status](docs/STATUS.md). Launch with Node 24 using `npm run build && npm start`. Bind a trusted tool-capable model and configure search before an owner-authorized live run.

---

# PF-008 final review handoff

Review the [architecture and manual acceptance](docs/PIPELINE_FIRST_FINAL_REVIEW.md) and [verification status](docs/STATUS.md). Launch with Node 24 using `npm ci && npm run build && npm start`. Live calls require separate owner authorization. Stop for owner acceptance.

---

# PF-007 source selection handoff

Review [explicit source selection](docs/SOURCE_SELECTION.md) for the shared mapping, manual acceptance steps and privacy limits. [Status](docs/STATUS.md) records the complete fixture-based verification. Launch with Node 24 using `npm ci && npm run build && npm start`. Live calls require separate owner authorization. Stop for owner acceptance before stage 8.

---

# Model-driven research handoff

Open **Templates → Model-Driven Research** or create a model-driven copy from Workflow actions. Review the [guide](docs/MODEL_DRIVEN_RESEARCH.md) for provider support, limits and fixture evidence. Live inference remains unverified.

---

# Template gallery layout correction

Open Templates from the workspace rail. Verify the gallery fills the area beside the rail, scroll to additional cards, inspect a template and return to the editor. The shared library stylesheet is imported directly by the gallery. See [Status](docs/STATUS.md) for verification.

---

# C006.2.2 Template Catalog handoff

Open Templates, filter Core, inspect a result or graph and use the template to create an editable workflow. Browse archive for historical demonstrations. See the [catalog guide](docs/TEMPLATE_CATALOG.md), [audit](docs/C006_2_2_CATALOG_AUDIT.md) and [review](docs/C006_2_2_REVIEW.md). Launch with Node 24 using `npm ci && npm run build && npm start`. Live inference requires separate owner authorization. Stop before C006.3.

---

# C004.2 Know Thyself handoff

The implementation checkpoint is `b70fadc`. The [Know Thyself guide](docs/KNOW_THYSELF.md) describes the workflow, state, review, persistence, privacy and extension patterns. The [acceptance guide](docs/ACCEPTANCE.md) includes manual review steps. [Screenshots](docs/images/know-thyself/) and the [fixture trace](docs/images/know-thyself/fixture-trace.json) use fictional data and a deterministic loopback provider.

Launch with Node 24 using `npm ci && npm run build && npm start`, then open [SMYS Circuits](http://127.0.0.1:4317). Open Knowledge, create or select a profile and choose Start interview. Select a configured provider, run the circuit and answer in the Operator Dock. Review and approve selected changes, then open the profile and drag a section into another circuit. Live inference requires separate owner authorization.

The implementation uses the existing registry, bounded loop and durable human lifecycle. A scoped service validates the current-run review before a transactional profile update. The optional budget stop retains the last draft for review. Profile snapshots and run history remain local plaintext. Model quality and live LM Studio compatibility remain unverified. C003.11 and C004.3 remain deferred. Stop for owner acceptance before C004.4.

---

# C004.1.1 Knowledge workspace handoff

Open Knowledge from the rail to search profiles and documents beside the canvas. Expand sections to add or drag a source, and use the resource menus for management. Profile editing and Markdown reading open in expanded surfaces. Private content requires explicit reveal, and inserted private sources require separate selection in Node Focus.

The existing persistence, revision, Context and execution contracts remain unchanged. The profile overview can open a referencing workflow through the existing workspace navigation. A future approved Know Thyself workflow can use that entry point and the existing human-review lifecycle. No interview or write component was added.

Launch with Node 24 using `npm ci && npm run build && npm start`, then open [SMYS Circuits](http://127.0.0.1:4317). Review the [Personal Knowledge guide and screenshots](docs/PERSONAL_KNOWLEDGE.md#workspace-screenshots), [manual acceptance procedure](docs/ACCEPTANCE.md#c00411-knowledge-workspace-acceptance) and [verification status](docs/STATUS.md). Owner acceptance remains pending. C004.2 has not started.

---

# Branding & Application Shell handoff

SMYS Circuits now uses a compact navigation rail, workflow tabs, contextual actions and a shared canvas control cluster. Nodes opens a searchable registry-based library with visual previews by default, a compact list, bookmarks, details and explicit compatible connection discovery. Component metadata and legacy fallback are documented in [Component contract](docs/COMPONENT_CONTRACT.md) and [Component development](docs/COMPONENT_DEVELOPMENT.md).

Launch with Node 24 using `npm ci && npm run build && npm start`, then open [SMYS Circuits](http://127.0.0.1:4317). Review the [manual acceptance procedure](docs/ACCEPTANCE.md), [recording plan](docs/RECORDING_PLAN.md) and [shell captures](docs/images/shell/). The [status](docs/STATUS.md) records automated evidence. Owner visual and physical trackpad acceptance remain pending. Live inference and probes require separate owner authorization. C003.10 remains outside this checkpoint.

---

# C003.5.3 provider runtime limits handoff

The provider settings dialog exposes per-profile runtime limits. Each call owns a hard deadline and streaming inactivity timer. The workflow retains its existing sequential execution and durable human interactions.

## Review

Use Node 24 on macOS. Run `npm ci && npm run build && npm start` and open [the workbench](http://127.0.0.1:4317). Follow the [manual acceptance procedure](docs/ACCEPTANCE.md) with the existing LM Studio profile. Live calls require owner authorization.

## Decisions and evidence

Legacy profiles retain a 60-second total deadline. Streaming inactivity defaults to 60 seconds. Both accept whole seconds from 1 to 3600. The optional output limit accepts 1 to 131072 tokens and sends max_tokens only when configured. Migration 6 adds a nullable profile column and preserves existing identities and revisions. The managed environment profile remains read-only in the dialog and accepts limits through environment variables.

The previous workflow-wide ten-minute timer was removed so per-call deadlines and human waiting remain independent. Existing call-count, payload and response size limits still apply. The adapter recognizes content and reasoning deltas as generation progress and discards reasoning text.

[Status](docs/STATUS.md) records verification and limitations. Review the [profile](docs/images/c003-5-3-provider-profile.png), [advanced settings](docs/images/c003-5-3-provider-limits.png) and [virtual-time stream evidence](docs/images/c003-5-3-stream-evidence.json). Live provider compatibility, physical trackpad behavior and owner acceptance remain pending. No C003.6 or C004 work is included.

---

# C003.5 operator experience handoff

The workbench now supports Editor and Operator presentations of the same workflow. The operator uses exposed inputs, durable human interactions and result viewers. The editor retains the graph and inspection controls. Switching modes leaves the execution and viewport intact.

## Checkpoints

- `3c78d0b` adds expanded text and Markdown surfaces.
- `c0c4296` adds the workflow-derived operator interface.
- The C003.5c commit prepares the examples and acceptance evidence. Find its hash with `git log -1 --oneline` after the checkpoint.

## Launch and review

Use Node 24 on macOS. Run `npm ci`, `npm run build` and `npm start`. Open [the workbench](http://127.0.0.1:4317). Configure a trusted provider under Providers and select it on the example's model node in Editor. Opening and editing a workflow makes no model calls.

Open Brain Gym from New, choose Operator, enter a topic and click Run after approving the destination and request budget. Read the exercise, enter your own answer and submit it. Read the feedback, expand the Markdown and return to Editor to inspect the request. Repeat I Didn't Ask You To for edited approval, original approval and rejection. See [Acceptance](docs/ACCEPTANCE.md) and [Workflow demos](docs/WORKFLOW_DEMOS.md) for the full checklist.

## Evidence

The [demo guide](docs/WORKFLOW_DEMOS.md) links the six production screenshots covering Brain Gym before submission and after evaluation, expanded Markdown, expanded text, human review and edited approval. All use deterministic local fixture output. [Status](docs/STATUS.md) records verification commands and results.

## Architecture and decisions

The existing Bench owns the graph, selected run, subscriptions, autosave and human action handler. Mode preferences use the existing workspace localStorage entry keyed by workflow ID. Optional node exposure is portable and validated against the component manifest. Labels, order and collapsed results were chosen as the minimal author controls. The input, human interaction and result sections retain a consistent order, with author ordering within each section. Human drafts are shared in memory across views and submitted through the existing single-use endpoint. The canvas remains mounted and sized while concealed.

## Documentation inventory

Updated README, AGENTS, CHANGELOG, PRD, architecture, state management, component contract and development, workflow format and schema, UX, feature matrix, acceptance, testing, workflow demos, roadmap, video MVP, recording plan and status. The plan is in [C003.5 implementation plan](docs/C003_5_PLAN.md).

## Limitations

Owner acceptance, physical trackpad review and separately authorized live-model verification remain pending. Human drafts are lost on reload or tab close. Clipboard writes depend on browser permissions. The production build reports a large main chunk warning. The workspace remains sequential. Monitor Mode and Genesis Machine are planned for C003.6 and require approval. C004 remains outside this checkpoint. No push, publication or tag was performed.

---

# C003.4 acceptance and recording handoff

The [workflow demos guide](docs/WORKFLOW_DEMOS.md) contains the complete inventory, portable files, layout screenshots, per-example review steps and the manual live-model checklist. Seven examples appear under Examples and Context Laboratory appears under Diagnostics.

## Launch and review

Use Node 24 on macOS. Run `npm ci && npm run build && npm start` from the repository root, then open [the workbench](http://127.0.0.1:4317). Configure or select an approved OpenAI-compatible profile under Providers. Open an example from New or Workflows. Select the profile on LLM Inference for Hello Intelligence and on Shared model for the other examples. Opening a template creates an independent workflow and makes no inference call.

Review the inputs and authorize the planned requests by clicking Run. Use the guide to inspect inputs, compare outputs and test human approval, editing and rejection. Export and import to check portability. Live calls require the owner's approval of the destination, model and request budget. The guide includes an 18-call full-pass estimate before repeats.

## Inventory and layouts

| Example | Planned calls | Layout |
|---|---:|---|
| Hello Intelligence | 1 | [Screenshot](docs/images/c0034-hello-intelligence.png) |
| ChatGPT Disassembled | 1 | [Screenshot](docs/images/c0034-chatgpt-disassembled.png) |
| Controlled Amnesia | 2 | [Screenshot](docs/images/c0034-controlled-amnesia.png) |
| Internet Argument Machine | 3 | [Screenshot](docs/images/c0034-internet-argument-machine.png) |
| Broken Telephone | 5 | [Screenshot](docs/images/c0034-broken-telephone.png) |
| I Didn't Ask You To | 2 on approval | [Screenshot](docs/images/c0034-human-interlock.png) |
| Brain Gym | 2 after response | [Screenshot](docs/images/c0034-brain-gym.png) |
| Context Laboratory | 2 | [Screenshot](docs/images/c0034-context-laboratory.png) |

Screenshots show production layouts with a local fixture profile selected and no inference. Context Laboratory is diagnostic. At that checkpoint, Copium Detector was planned in examples/planned.

## Evidence and limits

[Status](docs/STATUS.md) records the clean offline install, lint, typecheck, 37 automated tests, build and 17 production browser tests. The browser test checks node bounds and example creation without provider calls. The build retains the Vite chunk-size warning.

No live inference was performed. Model quality, adherence and compatibility with the owner's live endpoint remain unverified. Physical trackpad testing and owner acceptance remain pending. The collection uses a shared model source where possible, with an inline model selector in the minimal first example. The example-open success notice was removed because it obstructed canvas controls. No C004 work, push, publication or tag is included.

---

# C003 review handoff

Human Interlock and Brain Gym are implemented. The runtime persists pending requests and frozen continuation state, accepts a single validated action, and resumes the original snapshot. Waiting occupies the global slot. Active work interrupted by a crash is not retried. Human decisions are local execution evidence and stay out of portable definitions.

## Review

Use Node 24 on macOS and run `npm ci && npm run build && npm start`. Open [the workbench](http://127.0.0.1:4317). Configure and select a trusted provider only when authorizing a live review.

1. Open Human Interlock from New or Workflows. Run and inspect the proposal. Edit the task, approve and inspect the executor input. Repeat with original approval and rejection.
2. While waiting, switch tabs, close and reopen the workflow, reload the browser and restart the server using the same data directory. The request remains pending. Stop is scoped to the owning workflow.
3. Open Brain Gym. Submit a reasoned answer and inspect the evaluator’s original exercise context and human input. Repeat and cancel.
4. Export and import a definition. Confirm that run history, decisions, pins and local provider bindings are absent. Review embedded text before sharing.
5. Review keyboard interaction and physical trackpad behavior on actual hardware. Owner acceptance remains open.

## Evidence and decisions

[Status](docs/STATUS.md) records 36 passing automated tests and 16 passing production browser tests. [Interlock screenshot](docs/images/c003-human-interlock.png), [Brain Gym screenshot](docs/images/c003-brain-gym.png) and [fixture requests](docs/images/c003-interlock-evidence.json) show the observed results. [Restart test](tests/integration/interlock-restart.test.ts) exercises a real local process restart.

The process restart test exposed the need to preserve waiting runs during graceful shutdown. The C003.3 checkpoint includes that shutdown correction and the editable-preset migration. The initial value type is TEXT. Partial runs, replay and pins cannot reuse an interlock or its descendants to authorize new work. Run Upstream requests a fresh action. The existing provider trust and private-transfer boundaries remain in force. Local run data is plaintext and has no retention UI. Live provider compatibility and physical trackpad behavior remain unverified.

## Documentation and checkpoints

The roadmap, recording plan and video scenarios reflect the updated product direction. Architecture, execution, persistence, security, API, component contract, data protocol, workspace state, UX, acceptance and testing references describe C003. [Human interaction](docs/HUMAN_INTERACTION.md) contains the lifecycle diagrams. [Recording plan](docs/RECORDING_PLAN.md) describes isolated historical worktrees and databases.

The local checkpoints are named `docs: align roadmap and recording plan with video MVP`, `feat: add durable human interaction lifecycle`, `feat: add human interlock and operator response controls` and `feat: add human interlock and brain gym workflows`. Use `git log -4 --oneline` for their hashes. No release tag, push or publication is authorized. Stop at C003 for owner review.

---

# C002.3 review handoff

The Workflow Workspace is implemented for WS-01 through WS-09. Owner acceptance remains pending. See [Status](docs/STATUS.md) for actual verification and [State ownership](docs/STATE_MANAGEMENT.md) for lifecycle details.

## Launch and review

Use Node 24 on macOS, then run `npm ci && npm run build && npm start`. Open [the workbench](http://127.0.0.1:4317).

1. Create three circuits with New. Add text nodes, edit each, pan or zoom, and switch tabs before autosave. Reload after Saved and verify the active tab and viewports.
2. Open Workflows. Rename, duplicate and edit a copy. Close and reopen a tab. Delete the copy and review the confirmation.
3. Open Controlled Amnesia or another example. Select a configured local provider only when ready to authorize inference. Run, switch to another tab, then return. Observe the same run and use Stop only on its owning workflow.
4. Shift-click two connected nodes, press Cmd/Ctrl+C, switch tabs and press Cmd/Ctrl+V. Check the internal wire, new identities and independent editing. Select a local provider for any unbound copied reference.
5. Export JSON and import it into a new tab. Confirm no local provider mapping, pins or history were copied. Review private embedded text before sharing.
6. Instantiate Internet Argument Machine and Broken Telephone. Their prompts and graphs remain editable. Context Laboratory is available under Diagnostics.

## Evidence

[Workspace](docs/images/c0023-workspace.png) · [Background run](docs/images/c0023-background.png) · [Running after return](docs/images/c0023-running.png) · [Cross-workflow paste](docs/images/c0023-clipboard.png)

The screenshots use deterministic loopback fixture responses. No live inference was performed. The browser test captures the running state after switching away and back and verifies the pasted connection and fresh identities.

## Decisions and limits

Each tab retains the existing editor and save hook. Browser storage holds tab IDs, order and active ID. Viewports use revisioned workflow persistence. Duplicate preserves safe local provider mappings and omits history and pins. Confirmed deletion removes the selected workflow and its local history, artifacts, pins and bindings. Shared providers and prompts remain.

Cross-workflow paste creates unbound provider aliases. Pasted groups are placed to the right of existing nodes, preserving their relative positions. The server still permits one active run. Mounted editors consume resources as tabs grow. Unsaved drafts do not survive a crash. Physical trackpad review and owner acceptance remain open. No C003 work, release tag, push or publication is included.

---

# Architecture audit handoff

Review [Architecture audit](docs/ARCHITECTURE_AUDIT.md), [Findings](docs/TECHNICAL_DEBT.md) and [Feature matrix](docs/FEATURE_MATRIX.md). The audit documents the C002.2 implementation and proposes a C002.3 sequence. No runtime changes were made.

Use Node 24 and run npm ci, npm run build and npm start from the repository root. Open [the workbench](http://127.0.0.1:4317). Review the example circuits without running a provider. Follow the historical C002.2 steps below when an owner has authorized inference. Verification results and the initial sandbox restriction are recorded in [Status](docs/STATUS.md).

Open issues include single-document state, missing workflow lifecycle controls, retention and extension limits. Physical trackpad and live provider acceptance remain pending. Stop here for owner review.

---

## Historical C002 handoff

# C002 review handoff

## Launch

Use Node 24 on macOS and run `npm ci && npm run build && npm start`. Open [the workbench](http://127.0.0.1:4317). Configure a provider only when ready to authorize inference. No live requests were made during implementation.

## Manual acceptance

1. Choose **New → Controlled Amnesia example**. Configure a provider and select it on Shared model. Run the workflow.
2. Read both viewers. Inspect each critic's Raw request and Inputs. The opinion appears only in the aware request.
3. Disable the opinion wire. Select Opinion-aware critic and choose Run Node. Confirm one call and inspect Raw for absence of the opinion.
4. Pin the committed output. Edit the shared System Prompt, save a preset, and load it into the node. Review Run Upstream and Rerun inputs behavior.
5. Export JSON, import it as a new circuit, and verify it remains idle until local provider binding and Run. Test keyboard connection, wire toggle with T, resizing and physical trackpad behavior.

## Review evidence

[Comparison](docs/images/c002-controlled-amnesia.png), [inference ports](docs/images/c002-inference.png), [Prompt Library](docs/images/c002-prompt-library.png), and [actual loopback request bodies](docs/images/c002-request-isolation.json) were captured using a deterministic fixture. The fixture returns identical text for both branches.

Run `npm run check && npm run build && npm run test:e2e`. See [STATUS](docs/STATUS.md) for results. Live provider compatibility, physical trackpad review and owner acceptance remain pending. No C003 work or release tag is included.

## Decisions and limits

Presets load by copying text. Explicit Messages supports user and assistant roles. Replay uses recorded inputs with current settings. Pins are local and reference committed single outputs. Imports retain unknown versions as blocked drafts. The user must review embedded text before sharing exports. Remote IPv6 remains unsupported.

---

# C001 historical handoff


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

## C002.1 review

Run `npm run build && npm run test:e2e` with Node 24. Start a configured streaming workflow, click empty canvas, select another node and toggle the inspector or console. The running node continues to pulse until its terminal event. Check reduced motion and disabled wires.

Review the [before](docs/images/c0021-before-deselected.png), [after](docs/images/c0021-after-deselected.png) and [short recording](docs/images/c0021-after.gif). Captures use a deterministic local fixture. Live provider and physical trackpad acceptance remain pending.

## C002.2 review

Use Node 24 and run `npm ci && npm run build && npm start`. Open [the workbench](http://127.0.0.1:4317). Configure a trusted provider only when ready to authorize inference. No provider is contacted by opening or editing the example.

1. Choose **New → Context Laboratory example**. Select the configured provider on Shared model.
2. Expand Field notes, edit a document, add text and reorder it. Inspect resolved context. Reorder the sources on Combined context.
3. Run only with an authorized provider. Inspect Raw on both inference nodes and Outputs on Combined context.
4. Pin Combined context and use Run Upstream on With context to reuse the original artifact. Unpin when finished.
5. Disable the context wire into With context. Run Node on that inference using the selected compatible run. Inspect Raw to confirm the documents are absent. Use Run Upstream after changing upstream sources.
6. Export and import the definition. Confirm that import does not run and local bindings are absent.

Review [workflow](docs/images/c0022-workflow.png), [editor](docs/images/c0022-context-editor.png) and [fixture request evidence](docs/images/c0022-isolation.json). Tests use a deterministic loopback fixture. Live inference, physical trackpad behavior and owner acceptance remain pending. The example uses JSON for the context-bearing final user message and plain text when context is empty. The custom type example requires manual registration.

## C003.5.1 review

Use Node 24, then run `npm ci && npm run build && npm start`. Open [the workbench](http://127.0.0.1:4317). Follow the [manual acceptance guide](docs/ACCEPTANCE.md) and review the [Brain Gym screenshots](docs/WORKFLOW_DEMOS.md). Configure and authorize live inference separately. The [runtime diagnosis](docs/C003_5_1_DIAGNOSIS.md) records the read-only findings and limits. Owner acceptance remains pending.

## C003.5.2 documentation review

The existing [UX](docs/UX.md), [acceptance](docs/ACCEPTANCE.md), [workflow demos](docs/WORKFLOW_DEMOS.md), [component contract](docs/COMPONENT_CONTRACT.md) and [human interaction](docs/HUMAN_INTERACTION.md) covered the split dock, execution and examples. The README still described full-screen mode switching, the workflow format omitted legacy defaults, and the node catalog lacked the current capability and extension boundaries.

The new [operator guide](docs/OPERATOR_GUIDE.md) covers daily operation with current screenshots. The [authoring guide](docs/WORKFLOW_AUTHORING.md) covers five compositions and links complete JSON definitions. The [node catalog](docs/NODE_CATALOG.md) is the capability matrix for all 12 built-ins. The [component contract](docs/COMPONENT_CONTRACT.md) and [development guide](docs/COMPONENT_DEVELOPMENT.md) describe the actual manifest and rendering interfaces. [AGENTS.md](AGENTS.md) provides the decision table and standing acceptance requirements. [Technical debt](docs/TECHNICAL_DEBT.md) records remaining limitations.

Custom components can declare existing field editors and single text results. There is no custom dock renderer registry, arbitrary action UI or general progress service. Specialized widgets require reviewed frontend and contract changes.

### Validate the documented workflows

From the repository root with Node 24, run the following. This validates graph structure and required inputs without contacting a provider.

```sh
node --import tsx --input-type=module <<'JS'
import {readFileSync,readdirSync} from 'node:fs';
import {createRegistry} from './packages/components/src/index.ts';
import {validateGraph} from './apps/server/src/modules/workflows/domain/graph.ts';
const registry=createRegistry();
const files=[
  ...readdirSync('examples/workflows').filter(f=>f.endsWith('.json')).map(f=>'examples/workflows/'+f),
  'docs/examples/two-stage-interview.json'
];
for(const file of files) {
  const {order}=validateGraph(JSON.parse(readFileSync(file,'utf8')),registry,true);
  console.log('PASS',file,order.length,'nodes');
}
JS
```

All nine definitions passed. An isolated SQLite run of the two-stage example with the deterministic loopback fixture reached both human waits, made two fixture calls, preserved ordered answers and question context, and committed the summary. The first harness attempt used the revision from before provider binding and correctly received a stale revision error. Reading the current revision resolved it. No live inference was performed.

For manual review, launch with `npm ci && npm run build && npm start`, then open [the workbench](http://127.0.0.1:4317). Follow [acceptance](docs/ACCEPTANCE.md). Import the two-stage JSON and inspect its wiring before any separately authorized live run.

## C003.6 review

Launch with Node 24 using `npm ci && npm run build && npm start`. Open [the workbench](http://127.0.0.1:4317), choose Intellectual Department from New, and follow [manual acceptance](docs/ACCEPTANCE.md). The [frame guide](docs/GROUP_FRAMES.md) documents serialization and editing. [Fixture screenshots and request evidence](docs/WORKFLOW_DEMOS.md) are available for recording review. No live inference was authorized or performed. C003.7 and C004 remain outside this checkpoint.

### C003.6 evidence and decisions

The foundation checkpoint is `15a4fa7` and workspace/runtime checkpoint is `9e209e6`. The final checkpoint adds the department, example updates and documentation. The optional version 1 groups field preserves legacy definitions. Frame membership is exclusive and movement uses explicit references. The UI permits resizing beyond content bounds and provides Fit to Contents. Clipboard copies omit membership for individually selected nodes. Group summaries use the run's captured membership and scheduled attempts.

[Status](docs/STATUS.md) records the verification gates. [Group browser tests](tests/e2e/group-frames.spec.ts) verify cross-workflow copying and export/import preservation. [Department integration tests](tests/integration/circuit.test.ts) verify identical request bodies with frames removed and confirm independent request isolation. [Sanitized fixture bodies](docs/images/c0036-fixture-requests.json) contain fictional inputs and no headers. Review [the copy capture](docs/images/c0036-group-copy.png) alongside the department screenshots.

Owner review remains pending. Physical trackpad testing and live model quality remain unverified. No push, publication or tag was made.

## C003.6 Operator Dock refinement

Open Intellectual Department and the Operator Dock. Use Operate for the task and run controls, Results for stable intermediate and historical browsing, and Node for the selected component's configuration and recorded evidence. Follow Run is optional. Pending human actions remain visible on every dock tab.

Review [manual acceptance](docs/ACCEPTANCE.md#c0036-operator-dock-refinement) and the [fixture screenshots](docs/WORKFLOW_DEMOS.md#c0036-operator-dock-refinement). Run with Node 24 using `npm ci`, `npm run build` and `npm start`. Verification results are in [Status](docs/STATUS.md). Owner acceptance and physical trackpad review remain pending. No live inference or provider probe was performed. C004 remains outside this checkpoint.

## C003.7 review

The local checkpoints are `7461878` for Monitor Mode and `a3684ca` for runtime presentation. The final checkpoint contains Genesis Machine, documentation and compact canvas refinements.

Launch with Node 24 using `npm ci`, `npm run build` and `npm start`. Open [the workbench](http://127.0.0.1:4317) and follow [Monitor Guide](docs/MONITOR_GUIDE.md). Select a local provider on Shared model in the editor. Obtain owner authorization before a live eight-call run.

Review [the full canvas](docs/images/c0037-genesis-monitor.png), [fixture streaming](docs/images/c0037-genesis-streaming.png), [mode switching during execution](docs/images/c0037-mode-switch.png) and [fixture completion](docs/images/c0037-genesis-complete.png). The [portable definition](examples/workflows/10-genesis-machine.json) is available in New and Workflows.

Monitor preferences are local to each workflow. The existing editor, execution subscription and Operator Dock own graph, runtime and interaction state. The status strip reports wall time, scheduled and completed components, started requests, committed inference outputs and fully reported token totals. Unknown metrics remain unknown.

A single run is the recommended first recording take. Measure its actual duration with the intended local model before considering a separately approved bounded series. Live model quality, recording duration and physical trackpad behavior remain unverified. No live inference, push, publication or tag was performed. C004 remains outside scope.

## C003.8 review

Review the [interactive workspace guide](docs/INTERACTIVE_WORKSPACE.md) for screenshots, manual acceptance and extension limits. Owner acceptance remains pending. C004.1 has not started.

### Layout correction review

Launch with Node 24 using `npm run build && npm start`. Follow the [layout acceptance procedure](docs/ACCEPTANCE.md#c0038-layout-correction). Compare the [historical baseline](docs/images/layout-before-results.png) and [corrected view](docs/images/layout-after-results.png). The [component development guide](docs/COMPONENT_DEVELOPMENT.md#canvas-component-layout) records the shared dimensions and overflow rules.

The correction retains the existing Focus workspace, execution lifecycle and Operator Dock. Review direct expansion on the canvas and the six zoom captures. Owner acceptance and physical trackpad review remain pending. No live inference, push or release tag is included.

# C003.9 — Inference controls

The review checkpoints are `bf84738` for typed primitives, `ffadfba` for provider-aware configuration and `0d73045` for programmable inputs. The final Temperature Bench commit contains the demonstration, documentation and visual refinements. Find its hash with `git log -1 --oneline`.

## Review

Use Node 24 on macOS. Run `npm ci`, `npm run build` and `npm start`. Open [the workbench](http://127.0.0.1:4317), choose **New → Temperature Bench**, and select an existing provider on Shared provider. Editing and opening the example do not call a model. Obtain owner approval for three live calls before Run.

The new sources are Number, Boolean, Sampling Settings and Inference Settings. Their wire types are `core.number@1.0.0`, `core.boolean@1.0.0`, `core.sampling-config@1.0.0` and `core.inference-options@1.0.0`. LLM Inference accepts optional sampling and options inputs. Settings expose declared numeric or Boolean ports in Node Focus. Disabled or disconnected inputs use local fallbacks.

[Inference configuration](docs/INFERENCE_CONFIGURATION.md) contains the provider matrix, precedence, legacy token ceiling, extension contract and manual LM Studio procedure. [Workflow demos](docs/WORKFLOW_DEMOS.md#11--temperature-bench) links the portable JSON, screenshots and request evidence. The [fixture evidence](docs/images/c0039-request-evidence.json) records three actual HTTP bodies and a second run after editing and disabling a wire. The [comparison](docs/images/c0039-comparison.png) shows stored generation values.

## Decisions and limits

Provider dialects are selected manually. Generic compatibility is assumed for the common subset. Model behavior and live LM Studio compatibility remain unverified. The existing output limit is a ceiling for explicit generation settings. The vLLM-only Boolean stop-string option provides a typed Boolean input. Exposure is limited to declared numeric and Boolean fields on the settings components.

C003.10 can reuse the typed primitives and registry contracts. Conditional scheduling, bounded loops, parallel execution and automated sweeps remain unimplemented and require separate approval. Physical trackpad review and owner acceptance remain pending. No live inference, push, publication or tag was performed.

## C003.9 review evidence

[Status](docs/STATUS.md#c0039--owner-review-pending) records the final verification. On macOS with Node 24.24.0, clean offline install, lint, typecheck, 67 unit/integration/architecture tests, production build and all 70 production browser tests passed. The browser command used one allowed retry and needed none. Earlier runs exposed a selector collision and intermittent Chromium startup timeouts. Vite still reports a chunk-size warning.

The fourth commit includes a slider refinement made during final review. Typed values between steps remain visible, and arrow keys use the configured step. The four checkpoints follow the requested split, with final visual refinements in the demonstration checkpoint.

The registered components are Number (`core.number`), Boolean (`core.boolean`), Sampling Settings (`core.sampling`) and Inference Settings (`core.inference-settings`). LLM Inference accepts optional typed sampling and options inputs. The [provider matrix](docs/INFERENCE_CONFIGURATION.md) lists mappings and restrictions. Resolution proceeds from provider defaults through the legacy token limit and profile defaults, local settings, then connected fields. An existing token limit remains a hard ceiling. Exposure uses manifest-declared numeric and Boolean parameter ports in Node Focus.

Review the [Number](docs/images/c0039-number.png), [Sampling Settings](docs/images/c0039-sampling.png), [expanded inference settings](docs/images/c0039-inference.png), [Temperature Bench](docs/images/c0039-bench.png) and [historical comparison](docs/images/c0039-comparison.png). The [portable workflow](examples/workflows/11-temperature-bench.json) and [sanitized HTTP evidence](docs/images/c0039-request-evidence.json) show the three configured temperatures. Fixture outputs are identical by design and do not establish model behavior.

The [inference reference](docs/INFERENCE_CONFIGURATION.md) includes manual LM Studio verification. The linked guides cover component development, protocol, API, execution, security, workflow authoring, operator interaction and recording. C003.10 can build on the typed primitives and registry without changing the existing sequential scheduler. Conditional execution and bounded loops require separate approval.

## C003.10 review

Owner acceptance is pending. The checkpoints are `2896603` for structured data and logic, `29f85d0` for conditional execution, and `fb34f48` for bounded feedback. The final Brain Gym checkpoint is the commit containing this handoff. Find its hash with `git log -1 --oneline`.

### Architecture and contracts

The existing sequential registry executor collapses explicit, disjoint loop scopes into the outer dependency graph. Ordinary edges remain acyclic. The scope carries one declared structured state artifact and checks a Boolean condition after each iteration. A true condition wins on the last iteration. A false condition at the limit completes the scope with an iteration-limit outcome. Downstream nodes receive the final committed outputs. Loop nesting and arbitrary cycles are unsupported.

Conditional Route commits only the chosen output. Ordinary nodes with a missing connected input become inactive without running. Branch Merge accepts exactly one available input, becomes inactive with zero and fails with two. Inactive nodes produce no artifacts or side effects.

The new registered components are Structured Inference (`core.structured-llm`), Field Extractor (`core.field-extractor`), Comparator (`core.compare`), Boolean Logic (`core.boolean-logic`), Numeric Answer Check (`core.numeric-answer-check`), text and structured Conditional Route and Branch Merge (`core.route-text`, `core.route-structured`, `core.merge-text`, `core.merge-structured`), Structured Value (`core.structured-value`) and Loop State (`core.loop-state`). The new wire type is `core.structured-json@1.0.0`. Existing number, Boolean and text types remain in use.

Each invocation has an identity, scope and one-based iteration. Committed artifacts retain invocation identity and lineage. Human requests have separate single-use action IDs. SQLite persists the frozen run, pending request and continuation position. Resuming a human wait does not repeat completed calls. Interrupted active computation is not automatically retried. The sequential slot stays occupied while waiting. Loop members and descendants do not support partial runs, replay or pins.

Workflow budgets default to 20 model calls and 300 active seconds. Calls count at dispatch. A further call after the limit stops the run with budget exhaustion. Active time excludes human waits and accumulates across continuations. Provider deadlines remain separate. A technically successful run can report training not passed after five incorrect attempts.

### Brain Gym and evidence

Open **New → Brain Gym v2 — Adaptive Training**. Bind the model to an approved provider on Exercise Generator and Answer Evaluator. Opening and editing make no calls. With owner approval, run once, submit 9, then submit 5 with reasoning. Inspect the hint, the second interaction and final feedback. Open Answer Evaluator in Node Focus and select either attempt using Iteration history. Results remains the navigation surface for other components.

The [portable workflow](examples/workflows/12-brain-gym-v2.json) keeps the original exercise as explicit context. A numeric check and the model's reasoning assessment must both pass. The expected number and topic must be edited together for another exercise. The [second attempt](docs/images/c00310/second-attempt.png) and [evaluator history](docs/images/c00310/iteration-history.png) show the production interface using a deterministic loopback provider.

The [execution evidence](docs/images/c00310/evidence.json) contains the incorrect-answer and retry trace, actual sanitized requests, successful fifth attempt and five-incorrect exhaustion. The [restart evidence](docs/images/c00310/restart-evidence.json) shows the same second interaction restored with two calls already made, then completion with three total calls. Fixture responses establish execution and interface behavior. Model quality remains unverified.

### Verification and review

Use Node 24 on macOS and run `npm ci`, `npm run build` and `npm start`. Open [the workbench](http://127.0.0.1:4317). Follow [C003.10 acceptance](docs/ACCEPTANCE.md#c00310-owner-review) for exhaustion, restart, cancellation, budget and export checks. Obtain owner approval for the destination, model and maximum number of live calls before running. A full Brain Gym attempt needs at most six calls. Verify physical trackpad behavior on the owner's hardware.

[Status](docs/STATUS.md#c00310--conditional-execution-and-bounded-feedback) records automated results. [Conditional execution](docs/CONDITIONAL_EXECUTION.md) is the authoritative reference for schema limits, valid scope construction, branch semantics, budgets and persistence. The component catalog, authoring, protocol, security, operator, monitor, testing and recording guides were updated alongside the implementation.

### Limits and future work

Native structured output is available for the explicit OpenAI dialect. Other configured dialects use local schema instructions and validation. There are no automatic repairs or retries. Numeric answer checking supports a leading number or an x assignment. Reasoning assessment can be wrong. Live provider behavior, visual owner acceptance and physical trackpad interaction remain unverified.

Know Thyself and Deep Query can reuse typed state, conditional paths and durable human interactions. Their data sources, privacy rules and any external capabilities require separate design and approval. No live inference, push, publication or tag was performed. C004 has not started.

## C003.10.1 — Adaptive Human Interaction

**Implemented, awaiting owner acceptance.** Start with [Adaptive interaction](docs/ADAPTIVE_INTERACTION.md) and [manual acceptance](docs/ACCEPTANCE.md#c003101-adaptive-interaction).

### Review

Run Node 24 with `npm ci`, `npm run build` and `npm start`. Open the loopback workbench, then choose Brain Gym v3 or Adaptive Interview from New. The tutor requires a configured trusted provider. Obtain owner approval before any live inference. The interview needs no provider.

The existing registry executor and SQLite suspension own execution and identity. The new specification declares task content, fields, actions and optional progress. The runtime validates choices and commits a structured result. The same request is displayed on canvas, in the dock and in Node Focus. Explicit loop state carries session data and independent counters.

### Evidence

- [Tutor execution trace](docs/images/c003101/tutor-trace.json) includes the restored pending interaction, actual fixture requests, actions and final state.
- [Interview trace](docs/images/c003101/interview-trace.json) and [budget and termination](docs/images/c003101/budget-and-termination.json) record deterministic executions.
- [Screenshots and manual review](docs/ACCEPTANCE.md#c003101-adaptive-interaction) cover desktop and laptop views.
- [Tutor JSON](examples/workflows/13-brain-gym-v3.json) and [interview JSON](examples/workflows/14-adaptive-interview.json) remain portable.

### Acceptance question

Yes. A community developer can compose a different adaptive interaction using the existing specification, actions, typed state, routing and bounded loops without application-specific frontend or scheduler code. The built-in surface supports text fields, buttons, scalar state and progress. Specialized widgets, persistent profiles and external actions require separate design and approval.

### Remaining limitations

Live model quality and LM Studio interoperability remain unverified. Reasoning evaluation and intent classification depend on model quality. Unsent drafts survive view switching and are discarded on browser reload. Physical trackpad and owner product acceptance remain pending. No live inference, push, publication or release tag was performed. C003.11 and C004 remain outside scope.

### Checkpoints and contract details

- `cbb457c` adds the registered Adaptive Interaction component, bounded specification and structured result. The existing Human Interlock contract remains available. The runtime validates action IDs, field values and request identity before resuming the durable continuation.
- `7bd3907` renders workflow-defined controls in the shared canvas, Operator Dock and Node Focus. Presentation metadata never invokes a component or grants authority.
- `8bdfa17` adds portable Brain Gym v3 and Adaptive Interview workflows and the final Node Focus spacing fix. Deterministic Object Update, Text Equals and Structured to Text operations support explicit state and routing.
- The documentation checkpoint contains the architecture reference, evidence and acceptance instructions. Its hash is available from `git log -1 --oneline`.

The specification contains title, task, optional instructions, context, feedback, progress and scalar state, plus bounded fields and actions. Each action has a stable ID, label, enabled flag, presentation and optional required field IDs. The result carries the selected action, submitted values, optional text and runtime-assigned interaction ID. See [the reference](docs/ADAPTIVE_INTERACTION.md) for valid and invalid examples.

The tutor carries task, feedback, language, difficulty and independent answer, incorrect, assistance and interaction counters through explicit loop state. Its limit is eight interactions and at most 17 model calls. The interview has a ten-iteration ceiling and makes no model calls. Runtime call and active-time budgets remain independent, and human waiting is excluded from active time. Restart restores the same pending request without repeating inference. Legacy workflows and artifacts retain their existing formats.

The source of the action choices in both examples is the workflow specification. Free text can be classified on a separately routed branch. Future interactive workflows can reuse these contracts with different tasks, actions, state and routing. Specialized widgets, persistent profiles and external tool actions remain outside this slice.

### Verification

`npm ci --offline`, `npm run check` (87 tests) and `npm run build` passed. The full production browser suite passed 78 tests with one opt-in branding capture skipped. That capture passed separately in an isolated checkout. The three adaptive browser tests passed with screenshot capture enabled. See [Status](docs/STATUS.md#c003101--adaptive-human-interaction) for commands, warnings and limitations.

## C003.10.1 — Live acceptance correction

The owner’s saved interaction confirmed that Clarify bypassed classification and the state update discarded the translated task and language change. The corrected examples share a bounded interpretation and presentation workflow. Brain Gym keeps its canonical task and expected number separate from the displayed text. Both examples now require a configured provider.

Review [Adaptive interaction](docs/ADAPTIVE_INTERACTION.md), [manual acceptance](docs/ACCEPTANCE.md#c003101-adaptive-interaction), and the [tutor](docs/images/c003101/correction-tutor-trace.json) and [interview](docs/images/c003101/correction-interview-trace.json) fixture traces. Launch with Node 24 using `npm ci`, `npm run build` and `npm start`. Live calls require separate owner approval. No later slice is included.

The final [verification status](docs/STATUS.md) records 91 passing automated tests and 78 passing production browser tests with one opt-in capture skipped. An initial browser timeout passed in isolation and on the full rerun. Live model quality and owner acceptance remain open.

## Waiting runs and adaptive response correction

A waiting run previously blocked local binding edits across all workflows. Binding edits now affect future runs only. The active snapshot and single execution slot remain unchanged. Brain Gym also separates presentation responses from replacement exercise generation after a live model returned null for required numeric and Boolean fields. See [state ownership](docs/STATE_MANAGEMENT.md) and [adaptive interaction](docs/ADAPTIVE_INTERACTION.md).

Rebuild with `npm run build` and restart the local server with `npm start` to use the binding fix. Open a new Brain Gym v3 example for the corrected response schema. Existing saved circuits remain unchanged. Preserve any unsaved local edits before reloading the browser. The [status](docs/STATUS.md) records 94 passing automated tests and 79 passing browser tests with one opt-in capture skipped.

## C003.10.2 review

Review [Graph navigation](docs/GRAPH_NAVIGATION.md) and [acceptance](docs/ACCEPTANCE.md#c003102-graph-readability). Launch with Node 24 using `npm ci`, `npm run build`, and `npm start`. Owner acceptance remains pending. Do not start C003.11 or C004.

## Provider runtime limit correction

Rebuild and restart the local server with Node 24 to use the corrected streaming allowance and diagnostics. Inspect the provider's runtime limits and the workflow's separate execution budget before running. Existing history is unchanged. Review [the diagnosis and verification](docs/RUNTIME_LIMIT_DIAGNOSIS.md). Live inference requires owner approval.

## Intellectual Department active-time correction

The affected saved workflow now has a 1,800-second active-time budget. No inference was started. Reload the editor if it reports a revision conflict. Rebuild and restart to use the updated example and budget alert. See [runtime diagnosis](docs/RUNTIME_LIMIT_DIAGNOSIS.md).

## Late Friend amnesia demonstration

Open **New → Controlled Amnesia — Late Friend** after rebuilding and restarting. Select the local model on Shared model. Inspect the two opinion wires and the facts-only branch. See [the demo guide](docs/WORKFLOW_DEMOS.md#15--controlled-amnesia-late-friend) and [acceptance steps](docs/ACCEPTANCE.md#late-friend-amnesia-demonstration). Live inference requires owner approval.

A separate saved copy named **Controlled Amnesia — Late Friend (4 branches)** is bound to the existing local LM Studio profile. It has no recorded runs. The other saved copy was left unchanged while its run was active.

## Genesis Machine active-time correction

The affected saved Genesis Machine now has a 3,600-second workflow budget. No run was started. Rebuild and restart for the updated example and Monitor Mode action. See [runtime diagnosis](docs/RUNTIME_LIMIT_DIAGNOSIS.md).

## C004.1 handoff

See [Personal Knowledge](docs/PERSONAL_KNOWLEDGE.md), [acceptance](docs/ACCEPTANCE.md#c0041-personal-knowledge) and [status](docs/STATUS.md) for the implementation and review procedure. C004.2 remains outside this checkpoint.

### Baseline and architecture

The implementation started from main at `e02bea9`, which contains the C003.10.2 review commit `ac2f3e4` and subsequent provider and example fixes. The review worktree was clean. C003.11 is deferred. No live inference was performed.

Profiles and imported files are separate revisioned SQLite resources. Profile sections have stable IDs, ordered content and individual sensitivity settings. New profiles start with empty sections. Each Human Profile source selects one section, so branches can be wired independently and combined with Merge Context. Local Text File selects one explicitly imported UTF-8 copy. Refresh requires selecting the file again. Folder access is deferred because it would require a new filesystem authorization boundary.

The existing executor resolves selected resources into Context documents and freezes their content, hashes and provenance in the run snapshot. Later changes affect new runs. Missing references fail visibly. Private selection requires acknowledgment, and external transmission requires separate authorization for the reviewed plan. Local resources and execution evidence contain plaintext. Workflow export carries references and selections. Profile export is a separate explicit action, and import creates new IDs requiring reconnection.

### Review

Launch with Node 24 using `npm ci && npm run build && npm start`. Open [SMYS Circuits](http://127.0.0.1:4317), then Knowledge. Create and edit a profile or open an example from New. The three examples are Personal Context Laboratory, Digital Conscience and Writing Style Context. Their fictional resources are created only when explicitly requested. Use Node Focus to inspect selections and recorded requests. The [demo guide](docs/WORKFLOW_DEMOS.md#c0041-personal-knowledge) links screenshots and [fixture requests](docs/images/knowledge/fixture-requests.json). The [manual acceptance procedure](docs/ACCEPTANCE.md#c0041-personal-knowledge) includes separately authorized LM Studio testing.

### Acceptance questions

Yes. Users can maintain reusable knowledge and independently connect selected sections to each inference component. A disconnected branch receives no profile context. Private sections require explicit selection.

Yes, a future Know Thyself workflow can propose structured changes using the existing inference, Adaptive Human Interaction and Human Interlock components. The revision-bound change-set contract is inert. Applying approved changes requires a separately approved write component that validates the exact changes and preserves unrelated sections. This slice contains no profile write component or complete interview.

The [implementation plan](docs/C004_1_PLAN.md) explains the checkpoint boundaries and acceptance mapping. Owner acceptance remains pending. No push, publication or release tag was created.

## Execution data clearing

Open Graph → Workflow actions → Clear execution data… to remove a workflow's recorded results and pins after reviewing the counts. The circuit, prompts, provider settings and saved knowledge remain intact. Clearing requires an idle execution engine and cannot be undone. Review the [manual acceptance steps](docs/EXECUTION_DATA_CLEARING.md). Launch with `npm run build && npm start` under Node 24.

## C004.4 — Copium Detector

Open **New → Copium Detector — Artificial Conscience**, import the [fictional Russian profile](examples/knowledge/copium-recording-ru.json) and select its sections and a configured provider. Follow the [recording guide](docs/COPIUM_RECORDING_RU.md) to compare connected and disconnected principles. The browser evidence uses a local fixture. Live inference requires owner authorization.

### C004.4 review

See the [authoritative guide](docs/COPIUM_DETECTOR.md) for setup, exact prompts, context dependencies, privacy and manual LM Studio acceptance. The [fixture trace](docs/images/copium-detector/fixture-trace.json) records connected and disconnected requests. [Browser captures](docs/images/copium-detector/) show the actual local fixture UI. No live inference was authorized or performed. Stop for owner acceptance.

## C005.1 programmable conversations

See [Programmable Conversations](docs/PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](docs/CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

### C005.1 handoff

Launch with Node 24, npm ci, npm run build and npm start. Open New and select one of the four conversation examples. Follow [Programmable Conversations](docs/PROGRAMMABLE_CONVERSATIONS.md) for provider setup, recording and manual LM Studio acceptance. The audit is in [Conversation Architecture](docs/CONVERSATION_ARCHITECTURE.md). Fixture requests cover sequential calls and recipient isolation. Browser visual acceptance and screenshots remain outstanding. C005.2 has not started.

### C005.1 owner acceptance

The four templates are available under **New → Examples**. Select an existing provider in the opening dialog, open **Conversation** and start a run explicitly. Follow the [local model walkthrough](docs/PROGRAMMABLE_CONVERSATIONS.md#local-model-walkthrough) and [acceptance checklist](docs/ACCEPTANCE.md#c0051-owner-review). The [12 captures](docs/images/c0051/) and [request trace](docs/images/c0051/fixture-requests.json) are from the deterministic loopback fixture.

The architecture audit and [example sizes](docs/PROGRAMMABLE_CONVERSATIONS.md#example-sizes) describe the reused scheduler, explicit routing and presentation. Ordinary chat, independent participants, selective delivery and bounded AI-to-AI exchanges use the same registered components. The conversation surface projects the executable graph and recorded run state. The local provider selection is shared initially and remains individually editable.

No live inference was authorized or performed. Review local model compatibility and response quality with owner authorization. C005.2 remains deferred. No push, publication or release tag is part of this checkpoint.

Final verification passed 123 deterministic tests and 93 production browser tests. One optional branding capture was skipped. The two-worker recheck passed 7 tests. See [status](docs/STATUS.md#c0051-final-verification) for the failure diagnosis and commands. The [acceptance checklist](docs/ACCEPTANCE.md#c0051-owner-review) links all 12 screenshots. Launch with `npm ci && npm run build && npm start` under Node 24. Open the local application, select a configured provider in a template and follow the walkthrough after authorizing live inference.

## C005.1.1 — owner review

Conversation rounds, the shared composer and workspace navigation use existing recorded events, attempts and human actions. Review the [conversation guide](docs/PROGRAMMABLE_CONVERSATIONS.md), [recording procedure](docs/WORKFLOW_DEMOS.md#c00511-conversation-recording) and [manual acceptance](docs/ACCEPTANCE.md#c00511-conversation-ux-polish). Launch with `npm ci`, `npm run build` and `npm start`, then open the local workspace. Use an authorized LM Studio provider for live review. Split view remains deferred. C005.2 has not started.

The review checkpoints are `f5b19d2` for round presentation and `1b4b752` for the composer and navigation. The final checkpoint adds regression evidence, recording captures and documentation. Use the Session selector to review earlier runs, then locate a response on the canvas. Live LM Studio review requires owner authorization.

## C005.1.2 — Owner review

Review the guided examples and conversation layouts using [the acceptance procedure](docs/ACCEPTANCE.md#c00512--usability-and-discoverability). Scope and evidence are in [the usability report](docs/C005_1_2_USABILITY.md). C005.2 requires separate approval.

## C005.2 — owner review

Launch with Node 24 using `npm ci && npm run build && npm start`. Open **Nodes** to discover Position Comparator. Select an LLM node and use **Node actions → Save as preset**. Search and insert the preset from Nodes. Open **New → Flip-Flop Detector** to review its two explicit contexts and provider bindings. Follow the [manual acceptance checklist](docs/ACCEPTANCE.md#c0052--component-workshop) and [workshop guide](docs/COMPONENT_WORKSHOP.md). The [captures](docs/images/c0052/) use deterministic local fixtures. Live inference requires separate owner authorization. Stop before C006.

The contract, preset and reference checkpoints are `0a4b364`, `7a4a917` and `ed12256`. Final verification passed 131 deterministic tests and 102 production browser tests, with one optional capture skipped. The narrow MultiChat composer correction is covered by a browser boundary check. See [status](docs/STATUS.md) for the initial test isolation failure and recovery.

## C005.3 — owner review

Launch with Node 24 using `npm ci && npm run build && npm start`. Follow the [nine-scenario walkthrough](docs/ACCEPTANCE.md#c0053--first-run-owner-walkthrough). The [usability report](docs/C005_3_USABILITY.md) records developer observations, screenshots, limitations and the Circuit Assistant recommendation. The browser checks use a loopback fixture. Live inference and independent first-time human acceptance remain pending. Stop before C006.

## C005.3.1 — owner review

Launch with Node 24 using `npm ci && npm run build && npm start`. Select a component and open Inspector. Expand Sampling, switch to another component, then open Node Focus. Run an authorized fixture or configured workflow and inspect a failure through Provider evidence. Check a human draft across panel tabs and workflow switches. Review the [workspace responsibility matrix](docs/ARCHITECTURE.md#c00531-workspace-responsibilities) and [comparison evidence](docs/C005_3_1_PLAN.md).

Live inference requires separate owner authorization. C006 has not begun.

Final verification passed 132 deterministic tests and 107 production browser tests. One optional capture was skipped. The [review report](docs/C005_3_1_PLAN.md) includes the five-minute owner checklist and matched screenshots. Live inference remains subject to owner authorization.

## C005.3.2 — owner review

Build with Node 24 using `npm ci && npm run build && npm start`. Follow the [right panel review](docs/C005_3_2_REVIEW.md) and its manual acceptance procedure. Select canvas objects to inspect them, or open Operator for a prepared workflow. Owner acceptance remains pending. C006.1 remains outside this slice.

---

# C006.1 Workflow Library handoff

Open Workflows to find and manage saved circuits. New creates an empty canvas and Templates opens the existing examples. See the [review](docs/C006_1_REVIEW.md) for storage, verification, screenshots and manual acceptance. Launch with Node 24 using `npm run build && npm start`. Owner acceptance remains pending. C006.2 has not started.

## C006.2 review

See [C006.2 review](docs/C006_2_REVIEW.md) for the gallery path, resource selection, screenshots and verification. Stop for owner acceptance before C006.3. No live inference or release is authorized.

## C006.3 — Settings review

Use Node 24 with `npm run build && npm start`. Open Settings from the bottom of the rail, search for Active time limit, edit and reset it. Models opens the same window on Models & Providers. See [Settings](docs/SETTINGS.md) and the [acceptance report](docs/C006_3_REVIEW.md). Owner acceptance remains pending. C006.4 requires separate approval. No live inference, push or release was performed.

## C006.3.1 — Settings UI review

Open Settings and compare General, Inference and Models & Providers. See the [production comparison](docs/C006_3_1_SETTINGS_REVIEW.md) for before and after captures and the keyboard checklist. C006.4 remains outside this slice.

## C006.4 review

See [Models & Providers](docs/MODELS_PROVIDERS.md) and [C006.4 acceptance](docs/C006_4_REVIEW.md). Launch with Node 24 using `npm run build && npm start`. Owner acceptance remains pending. C006.5 has not started.

## C006.5 release candidate

Use Node 24 and run `npm ci && npm run build && npm start`. Open Models, configure a provider and set a default, then create Basic Inference from Templates. See the [release review](docs/C006_5_RELEASE_REVIEW.md), [manual checklist](docs/C006_5_ACCEPTANCE.md) and [release notes](docs/C006_5_RELEASE_NOTES.md).

Run `node scripts/verify-release-first-run.mjs` after building for the isolated fixture walkthrough. Live inference remains subject to owner approval. Stop at the release candidate for owner acceptance. No push, tag or GitHub Release is authorized.

## C007.1 handoff

Review [Inference Metrics](docs/INFERENCE_METRICS.md) and [C007.1 evidence](docs/C007_1_REVIEW.md). Run Node 24 checks and the fixture browser test. No external inference was authorized. Stop for owner acceptance before C007.2.

## C007.2 handoff

Review [Context Usage](docs/CONTEXT_USAGE.md) and [C007.2 evidence](docs/C007_2_REVIEW.md). Launch with Node 24 using `npm run build && npm start`. Open Context Usage Laboratory and select a local fixture provider. Owner acceptance remains pending. C007.3–5 remain unstarted.

## C007.2.1 handoff

Review [measurement accuracy](docs/C007_2_1_REVIEW.md) and the [fictional request trace](docs/examples/c007-2-1-fixture-request.json). Use Node 24 to run checks. Stop for owner acceptance before C007.3.

## CW.1 handoff

Open Chat Reconstructed and choose Conversation. The composer can start a session, send follow-ups, stop a response and retry an unanswered message. Models opens the existing settings. Back to graph returns to the editor. See [CW.1 review](docs/CW_1_REVIEW.md) and [Chat Workspace specification](docs/CHAT_WORKSPACE_SPEC.md). CW.2–6 and C008.1 remain proposed. No external inference or publication is authorized.

## CW.1.1 handoff

Expand Context beside the composer for the draft estimate, recorded usage and sources. A separate provider reasoning stream appears in a collapsible section during the session and is not retained across restart. See [CW.1.1 review](docs/CW_1_1_REVIEW.md). Stop before CW.2 for owner acceptance.

## CW.1.2 handoff

Open Chats and select a conversation or create a new one. Use the message menu for context inclusion and Context for the next request and Knowledge selection. See [CW.1.2 review](docs/CW_1_2_REVIEW.md). Stop before CW.2 for owner acceptance.
# Chat context follow-up

Open Chats and inspect the right-hand Context panel. Use Models to edit the saved window and application default. Chat model in Context controls the explicit chat binding. Message menus offer Edit message and Regenerate response. See the [usage and verification guide](docs/CW_CHAT_CONTEXT_FOLLOWUP.md). Live provider compatibility remains unverified.

---

## CW.2 handoff

Review [CW.2](docs/CW_2_REVIEW.md) and its manual acceptance steps. Local fixture evidence is under `.data/cw2/`. Run `npm run check`, `npm run build` and the focused production browser test. Owner acceptance remains pending.

## CW.2.1 handoff

Review [Branching UX Polish](docs/CW_2_1_REVIEW.md). The local acceptance evidence is in `.data/cw21/`. Run the documented production browser scenario with Node 24. Owner acceptance remains pending.

## CW.3 review

Use Node 24 and run `npm run build` then `npm start`. Review [Markdown artifacts](docs/MARKDOWN_ARTIFACTS.md) and [the acceptance report](docs/CW_3_REVIEW.md). The local recording and fixture requests remain under ignored `.data/cw3/`. Stop for owner acceptance before CW.4.

## C008.1 review

See [Web Research](docs/WEB_RESEARCH.md) for setup, graph usage, security limits and manual acceptance. Search and model access remain unverified against live services.

# C008.1 search diagnostics

Review [the diagnostic report](docs/C008_1_SEARCH_DIAGNOSTICS.md) and [model-driven research](docs/MODEL_DRIVEN_RESEARCH.md). Existing graphs and conversations remain unchanged. Create an independent model-driven copy to use the updated graph. Local live traces stay under ignored `.data/`.

## C008.1 final live acceptance

Review [the live acceptance report](docs/C008_1_FINAL_LIVE_ACCEPTANCE.md). Public page reading now works through the SMYS gateway. The local search service still returned no independent discussions in the tested queries. Live traces remain under ignored `.data/`.
