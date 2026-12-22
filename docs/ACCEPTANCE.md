# Acceptance scope

## PF-008 final review

Follow the [manual acceptance procedure](PIPELINE_FIRST_FINAL_REVIEW.md#manual-acceptance) for the canvas, Conversation, history, stop, sources and waiting actions. Owner acceptance remains separate from fixture tests.

## PF-007 source selection

Follow the [source selection manual review](SOURCE_SELECTION.md#verification-and-limits) for canvas and Conversation sources, pinned revisions and research evidence. Use local fixtures unless live calls receive separate approval.

For pipeline-first stage 3, follow the [conversation preparation review](CONVERSATION_PREPARATION.md). Automated fixture evidence and manual owner acceptance remain separate.

For model-selected research, follow [the dialogue and graph acceptance procedure](MODEL_DRIVEN_RESEARCH.md).

For clearing generated results while preserving prompts, follow the [execution data clearing review](EXECUTION_DATA_CLEARING.md).

This matrix includes future product gates. Consult [Status](STATUS.md) and [Feature matrix](FEATURE_MATRIX.md) for actual evidence and pending owner review. A passing fixture does not establish live acceptance.

# Acceptance matrix

U unit; I integration; E production browser E2E; A architecture; M manual owner review; L separately authorized live provider smoke. All relevant rows mandatory for their slice unless owner approves explicit deferral. No mock represented as live. Actual evidence goes in STATUS.

| ID | Levels | Pass condition |
|---|---|---|
| A01 | I,E,M | Clean install/build/start on macOS, loopback only, fresh DB/restart, unconfigured app usable, zero implicit network. |
| A02 | U,I,E | Provider profile create/edit/test; env optional; exact endpoint/model, no silent fallback, encrypted keys, keyless local and bearer fixture. |
| A03 | U,I,E | Text → LLM → Viewer persists via debounced autosave, typed handles valid, drag/edit/reload works, no inference on edits. Immediate and repeated Run uses the latest text, including during an in-flight save. Failed saves and revision conflicts retain edits and offer recovery. |
| A04 | U,I | Registry rejects duplicate IDs, bad config, missing/invalid ports, cycles, unknown versions and overlimits before effects. |
| A05 | U,I,E | Real incremental fixture SSE, nonstream variant, malformed/truncated/error behavior; exact text committed; UI partial/terminal distinction. |
| A06 | I,E | Stop aborts upstream, no downstream consumption of partial, concurrent run conflict, crash interruption without replay. |
| A07 | I,E | Inspector exact resolved inputs and sanitized payload; status/events, output, honest unknown metrics, event replay deduplicated. |
| A08 | I,E | Host/Origin protections, SSRF policy, safe Markdown, sentinel key absent in DB plaintext/logs/DTOs/export/UI, permissions. |
| A09 | U,I,E | Fan-out/fan-in stable order; same-model independent branches; disabled optional context omitted, disabled mandatory input invalid. |
| A10 | U,I,E | Node-only/replay/upstream scope correct; no unexpected prerequisites or downstream calls/effects; stale and missing artifact behavior. |
| A11 | U,I,E | Pin skips eligible node, retains provenance; unpin restores fresh call; no pin of effect/gate; shared ancestor needed elsewhere runs. |
| A12 | I,E | Portable JSON roundtrip, unresolved binding/version preview, import inert, no secrets/profile contents/history. |
| A13 | I,E | Prompt and provider wire modes explicit, memory only when connected; no stale hidden context; version/hash captured. |
| A14 | U,I,E | Decoder validates task; pause before executor; edit approved task; exact approved input; reject/duplicate/stale approval no calls. |
| A15 | I,E | Gate survives restart with compatible revision or blocks safely; cancel while waiting; no resources held across wait. |
| A16 | I,E | Profile edit/select explicit sections, changed input visible, cloud consent and sensitive derivation enforced, profile empty by default. |
| A17 | U,I,E | File/folder limits, deterministic order, traversal/symlink/overwrite defense; authorized save with receipt; no auto replay. |
| A18 | U,I,E | Specialist role config/ports validated; audits evidence/uncertainty prompts; fan-in to synthesizer; Markdown viewer copy/download/table. |
| A19 | A | Frontend/backend/SDK layering enforced, deliberate violations rejected; no engine component type switch. |
| A20 | U,I,E | Bounds/timeouts/error mapping, actual request count, no auto retry, stale plan rejected, immutable snapshots, duplicate starts prevented, UI reconnect/reconcile. |
| A21 | U,I | Structured generation/judge validation if delivered; score total in code, mutation/crossbreed provenance; no hidden repair request. |
| A22 | U,I,E,A | Add community.word-count via documented registry path, appears in palette, executes, inspect output; scheduler unchanged. |
| A23 | E,M | Three example graphs import and execute in fixture; assemble one from blank canvas; side-by-side outputs legible, inspector and trackpad usable; default dark neon theme follows UX.md, states remain distinguishable without color, and reduced motion respected. |
| A24 | L,M | Owner-approved live D1–D3 smoke with recorded provider/model/request limits and actual outcomes; no credentials in recording. No claim until verified. |
| A25 | M | Owner accepts product workflow and release scope; license holder/dependencies reviewed; clean Git, handoff and limitations. |

## Fixture tests
Use deterministic local HTTP SSE fixture with captured payloads, configurable delayed chunks, nonstream JSON, failure/status/deadline cases. Pure component tests inject fake services; actual browser tests use production build and isolated data. Test graph planner with permutations, disabled edges, multi-input ordering, diamond dependencies, unknown versions, optional/mandatory inputs, node-only scopes and pins. Test state machine races (cancel vs terminal, approval vs cancel, restart). Do not require live LLM for CI. Avoid claiming numeric quality scores as acceptance gates; validate prompt and schemas, evaluate real outputs separately.

## Live budget
No live calls until owner authorizes exact destination/model and max requests. Proposed smoke baseline: C001 one call; D1 3–4 calls; D2 2 calls plus rejection check; D3 5–6 calls. Counts are proposed and may vary by chosen circuit/repetition. Show planned calls before execution and record actuals. No request on reject after decoder except decoder itself. Failed live tests recorded as failed/blocked. Tests with keyless local model do not establish authenticated remote compatibility.

## Completion labels
NOT STARTED; IN PROGRESS; TECHNICALLY VERIFIED / OWNER REVIEW PENDING; LIVE VERIFICATION BLOCKED (if mandatory live prerequisites absent); ACCEPTED (all required evidence plus explicit owner approval). No completion tag before acceptance.

## C002 evidence

A09–A13 and A20 are covered by deterministic component, integration and production browser tests. Controlled Amnesia demonstrates same-provider branches, disabled context, node-only execution, pinning, copied prompts and portable roundtrip. See [actual fixture request bodies](images/c002-request-isolation.json) and [STATUS](STATUS.md). Live model and physical trackpad acceptance remain pending.

## C002.1 regression checks

The execution-view unit tests cover independent synthetic active nodes, terminal transitions, old-run and duplicate events, committed deliveries and disabled edges. Production browser tests cover deselection, other selection, panels, zoom, edits during inference, finite delivery and cancellation. The scheduler remains sequential. See [STATUS](STATUS.md) for results.

## C002.2 acceptance

Verify type registration and rejection, legacy migration, document edits and ordering, duplicate preservation, provenance and sensitivity, exact request serialization, disconnected context, independent branches, stale input rejection, pins and portable roundtrip. The Context Laboratory browser test exercises editing, source reordering, inspection, wire disabling, node rerun and pinning. Integration tests exercise pinned context reuse and custom types through the scheduler.

See [fixture requests](images/c0022-isolation.json), [workflow](images/c0022-workflow.png), [editor](images/c0022-context-editor.png) and [STATUS](STATUS.md). Manual owner and physical trackpad acceptance remain pending.

Custom type execution evidence is recorded in [the extension fixture](images/c0022-extension.json).

## C002.3 workspace acceptance

| ID | Evidence |
|---|---|
| WS-01 | Three independent documents, repeated switching and edits in workspace.spec |
| WS-02 | Delayed PUT while switching and editing other documents in workspace.spec |
| WS-03 | Loopback streaming run, switch away and return, scoped Stop and partial output in workspace.spec |
| WS-04 | Shift-select connected nodes, copy and paste across tabs, fresh IDs and internal wire in workspace.spec and graph-clipboard.test |
| WS-05 | Duplicate then edit independently in workspace.spec and circuit.test |
| WS-06 | Reload active tab, graph and zoom in workspace.spec |
| WS-07 | Export/import new identity and no local bindings or history in workspace.spec |
| WS-08 | Create, rename, close, reopen, duplicate and delete in workspace.spec; active deletion rejection in circuit.test |
| WS-09 | Independent example creation in workspace.spec and inert validation in circuit.test |

Physical trackpad behavior and owner acceptance remain pending. See [Status](STATUS.md).

## C003 acceptance

| ID | Evidence |
|---|---|
| HI-01 | Waiting, exact original and edited approval, rejection, answer and cancellation in human-interlock.spec and human-interlock.test |
| HI-02 | No downstream provider call before action; exact edited input and explicit exercise context in browser fixture requests |
| HI-03 | Actual process shutdown and restart, same request and no repeated inference in interlock-restart.test |
| HI-04 | Duplicate and wrong-workflow actions, immutable revision and upstream reuse in interlock.test |
| HI-05 | Tab switching, close/reopen, reload and scoped Stop in human-interlock.spec |
| HI-06 | Historical pin and replay rejection after rewiring in interlock-restart.test |

Owner review, physical trackpad testing and live model verification remain pending. See [Status](STATUS.md).

## C003.4 — Recording collection

| ID | Evidence |
|---|---|
| RC-01 | All eight templates validate and instantiate independently in circuit.test. |
| RC-02 | Provider binding, planned call counts and dependency execution are checked against the local fixture. |
| RC-03 | Human waiting and exact approved input are covered by the collection and existing interlock tests. |
| RC-04 | Export/import, unchanged templates and independent copies are checked in circuit.test and workspace.spec. |
| RC-05 | The production browser opens every example and selects the shared provider without inference in recording-collection.spec. |
| RC-06 | The [manual guide](WORKFLOW_DEMOS.md) covers each example, recording moments and live review. Owner review remains pending. |

Every future user-facing feature slice must include automated verification, an accessible demonstration workflow where applicable, manual acceptance instructions, portable example files and recording notes when relevant. A test fixture alone does not satisfy the demonstration requirement.

## C003.5 operator acceptance

| ID | Levels | Pass condition |
|---|---|---|
| OP-01 | U,E | Expanded text saves or cancels correctly and persists through autosave |
| OP-02 | U,E | Markdown renders tables, code and math safely, with streaming and committed states |
| OP-03 | U,I,E | Exposure validates and survives duplication, import, export and reload |
| OP-04 | E | Mode switching during execution preserves the viewport, run and human draft |
| OP-05 | I,E | Approval, edited approval, rejection and response use single-use actions |
| OP-06 | I,E | Workflow tabs isolate streams, history, scoped Stop and immutable inputs |
| OP-07 | I,E | Provider trust and private-transfer checks remain enforced |
| OP-08 | I,E,M | Brain Gym completes from topic to feedback; all examples remain accessible |

Open Brain Gym, select Operator, enter a topic and click Run after approving the provider destination and request budget. Read the exercise, enter your own answer and submit it. Read the evaluation, expand the Markdown and return to Editor to inspect the request. Repeat with a second workflow tab while waiting. In I Didn't Ask You To, review the proposal and test edited approval, original approval and rejection on separate runs. Use a dedicated test database for live review. Fixture screenshots are linked in [Workflow demos](WORKFLOW_DEMOS.md). Owner review and physical trackpad testing remain separate.

## C003.5.1 owner review

| ID | Levels | Pass condition |
|---|---|---|
| DOCK-01 | E,M | Canvas stays visible and its viewport survives dock toggling |
| DOCK-02 | E,M | Resize and reopen each workflow independently |
| DOCK-03 | E | Follow Run tracks real streaming and committed output |
| DOCK-04 | E,M | Select nodes, inspect declared presentations and preserve drafts |
| DOCK-05 | I,E | Pending actions remain visible and single-use |
| DOCK-06 | E | Legacy definitions work without exposing system or private context |
| DOCK-07 | I,E,M | Brain Gym and original or edited approval complete |
| DOCK-08 | I,E | Failed component, partial output and sanitized evidence are visible |

Open Brain Gym from Workflows → Examples. Toggle the operator dock on the left rail and enter a learning topic. Select a trusted configured provider on Shared model before running. A live review requires owner authorization for the provider and call budget. Run, read the exercise, enter an answer and submit it. Observe the evaluator, read feedback and inspect Raw on the model node. Switch to Selected Node while waiting and return to Follow Run. Check that the draft survives switching workflows. Resize the divider, close and reopen the dock, then reload.

For approval, open I Didn't Ask You To and test original approval and edited approval in separate authorized runs. For failure review, inspect the failed node and its sanitized evidence. Skipped nodes are downstream consequences. Physical trackpad behavior and live model quality require owner review.

## C003.5.2 documentation review

1. Follow [Operator guide](OPERATOR_GUIDE.md) with Hello Intelligence, Controlled Amnesia, I Didn't Ask You To and Brain Gym. Check the dock, canvas, Inspector and Console descriptions against the workspace.
2. Follow the [authoring guide](WORKFLOW_AUTHORING.md). Import the two-stage interview JSON and inspect the two interlocks, ordered answers and question context. Import alone makes no calls.
3. For an owner-authorized live review, bind a trusted provider, run the interview, submit both answers and inspect the summary request. Use a dedicated test database. Live review requires separate approval.
4. Run the graph validation command in [Handoff](../HANDOFF.md#c00352-documentation-review). Automated fixture verification of the two-stage flow is recorded in the handoff.

## C003.5.3 manual owner review

1. Start SMYS Circuits with Node 24 using `npm run build && npm start`. Open [SMYS Circuits](http://127.0.0.1:4317).
2. In Providers, select the existing LM Studio profile. Expand Advanced · Runtime limits. Review the endpoint and model. For a starting configuration set 300 seconds, 120 seconds and leave maximum output tokens empty. Save.
3. Open Hello Intelligence and bind the profile. Opening and saving make no inference call. When ready, explicitly authorize the single model call with Run. Observe streaming and the committed result, or inspect the diagnostic and uncommitted partial output if it fails.
4. For a separately authorized cancellation check, run again and press Stop while streaming. Verify downstream nodes do not receive partial output. Review the Operator Dock, Inspector and execution events.
5. For Human Interlock, open Human Interlock or Brain Gym and authorize its planned calls. Wait at the human request, then respond. Verify the wait does not consume the next call's deadline.

Live inference and any connection probe require owner authorization. The [settings screenshot](images/c003-5-3-provider-limits.png) and [deterministic stream evidence](images/c003-5-3-stream-evidence.json) use local fixtures.

## C003.6 manual acceptance

- GF-01 — Select two nodes, group them, edit title, color, opacity and dimensions. Create an empty frame from Components.
- GF-02 — Move nodes between frames using Move to group. Drag a node across a border and verify membership is unchanged. Drag a frame header, resize it, then use Fit to Contents. Ungroup and verify nodes and wires remain.
- GF-03 — Copy a frame into another workflow. Verify new identities, internal wires and unbound provider selection. Save, reload, duplicate, export and import. Verify membership survives.
- GF-04 — Open Intellectual Department and fit the canvas. Open the dock, inspect the task and result, and select a member node. With separate live approval, run and inspect the active frame, independent requests and final Markdown.
- GF-05 — Exercise box selection, canvas pan and zoom, text selection and resizing on a physical macOS trackpad. Verify reduced-motion behavior and human waiting in Brain Gym.

Automated fixture evidence is listed in [Status](STATUS.md). Physical trackpad and live provider review remain owner checks.

## C003.6 Operator Dock refinement

1. Open Intellectual Department, bind an authorized provider or use the local fixture test below. Open the dock and select Operate. Review the exposed task and run controls.
2. During execution, open Results. Select the completed Advocate, then Independent Analyst while it streams. Return to Advocate and verify the selection stays there as execution advances. Check the execution ID remains selected and the run completes once. Select Director and expand or copy the final response.
3. Enable Follow Run during a new authorized run and verify it tracks the active component. Select a row to stop following. Browse an older execution with the execution selector and verify its historical label.
4. Select a canvas component with a completed output. Node opens with its recorded output, current configuration, inputs and provider request where applicable. Verify Inspector and Console remain available.
5. In Brain Gym, wait for the human request, switch between all three tabs and submit an answer. Repeat while viewing an older run. Switch workflows and check dock dimensions, selected result and unsent drafts remain independent. Resize, maximize, restore and use Fit View with the dock open.

Run the local automated demonstration with `npm run build` followed by `npm run test:e2e -- tests/e2e/dock-refinement.spec.ts`. Set `CAPTURE_DOCK_REFINEMENT=1` to refresh the three screenshots. The fixture uses loopback HTTP and makes no live model calls. Live review requires owner authorization.

[Operate](images/c0036-dock-operate.png) · [Results](images/c0036-dock-results.png) · [Node](images/c0036-dock-node.png)

## C003.7 monitor acceptance

- MON-01–03 Open Genesis, enter Monitor Mode, fit the canvas and switch modes during a run. Verify one run remains in history.
- MON-04 Inspect a completed result while execution continues.
- MON-05 Open Brain Gym or I Didn’t Ask You To, wait for the Human Interlock, and respond in the dock.
- MON-06 Stop a run and inspect partial output. Use a failing local fixture to verify sanitized errors and diagnostics.
- MON-07 Review Genesis at laptop resolution with the dock closed, then optionally enter fullscreen.
- MON-08 Export and import Genesis, rebind the local provider and verify membership and exposed controls.

For live review, obtain owner authorization for the provider and eight calls before running. Record actual duration and preserve the committed report. See [Monitor Guide](MONITOR_GUIDE.md).

## C003.8 UX-01 through UX-09

Follow the [interactive workspace acceptance procedure](INTERACTIVE_WORKSPACE.md#manual-acceptance) for writing, reading, refinement, independent inspection, human participation, comparison, zoom, monitoring and workspace isolation. Automated fixture coverage is separate from owner acceptance.

## C003.8 layout correction

1. Open Intellectual Department. At 25%, 40%, 75%, 100%, 150% and 200%, inspect the title, ports, preview, expansion action and status. Resize a selected card to its minimum and to wide and tall sizes. Check that long text scrolls and connections remain attached.
2. Open Brain Gym. Run only with an authorized provider or the local test fixture. When the human request appears, open Answer question directly from the card. Check that an unsent draft survives closing and reopening Focus. Review proposal opens the same workspace for approval and review requests.
3. Open ChatGPT Disassembled and inspect Open context, long system instructions and historical output. Use Read response and Expand output directly on the canvas. Check failed and partial states with the local browser tests.
4. Open Genesis Machine. Compare the canvas with the Operator Dock closed and open, and in Monitor Mode. Verify that expansion remains available and that switching presentation leaves the run and viewport intact.
5. Review the [before](images/layout-before.png) and [after](images/layout-after.png) constrained cards, the [wide and tall cards](images/layout-wide-tall.png), and the [historical before](images/layout-before-results.png) and [historical after](images/layout-after-results.png) captures. The Intellectual Department captures show [25%](images/layout-department-25.png), [40%](images/layout-department-40.png), [75%](images/layout-department-75.png), [100%](images/layout-department-100.png), [150%](images/layout-department-150.png) and [200%](images/layout-department-200.png).

Run `npm run build` and `npm run test:e2e -- tests/e2e/layout-regression.spec.ts tests/e2e/expanded-surfaces.spec.ts` for isolated browser verification. Set `CAPTURE_LAYOUT_AFTER=1` for current screenshots. Physical trackpad behavior and owner visual acceptance remain manual checks. Live inference and probes require separate owner authorization.

## C003.9 owner review

Follow the [manual LM Studio procedure](INFERENCE_CONFIGURATION.md#manual-lm-studio-verification). Check direct numeric editing and slider movement, optional port exposure, wire disable and fallback, three side-by-side results and historical generation comparison. Confirm editing never runs inference. Review keyboard and physical trackpad behavior on actual hardware.

## Branding & Application Shell acceptance

1. Open Hello Intelligence at 1280 × 800, 1440 × 900, 1920 × 1080 and 2560 × 1440. Check the brand, tab strip, navigation, execution controls and canvas. Open a wide and narrow Operator Dock and inspect the technical panels.
2. Open several long-titled workflows. Use tab overflow, close and reopen a tab, and verify background execution indicators. Switch Graph and Monitor and check selection and viewport.
3. Open Nodes. Search by description, tag, category and type. Collapse a category, bookmark a component, switch List and Preview, then reload. Inspect port help and Details without adding a node.
4. Click to add and drag a component onto the canvas. Drag a compatible output into empty space and choose a component. Repeat with a configurable input and verify the explicit exposure. Incompatible types must remain unavailable.
5. Right-click a node and review Run Node, Run Upstream, replay, pin, duplicate, copy, delete and group actions where applicable. Open Workflow actions for import and export.
6. Review Intellectual Department, Genesis Machine, Brain Gym and Temperature Bench. Use local fixtures for automated evidence and obtain owner approval before any live calls. Check physical trackpad behavior and recording framing manually.
7. Open an inference node in Node Focus. Check that the system editor, sampling controls and inference options remain separated when the configuration pane scrolls.

See [shell screenshots](images/shell/) and [Node Library contract](COMPONENT_CONTRACT.md#component-metadata-and-discovery). Owner visual and hardware acceptance remain pending.

## C003.10 owner review

1. Open Brain Gym v2 — Adaptive Training. Bind the model on Exercise Generator and Answer Evaluator to an approved provider. Obtain owner approval before any live inference. Run once and submit 9.
2. Check that the original exercise remains unchanged, the hint appears, and Attempt 2 is waiting. Submit 5 with reasoning. Verify the final feedback and training-passed outcome.
3. Select Answer Evaluator and open Node Focus. Choose both attempts using Iteration history. Inspect the original request, answer, structured result and configuration. Use Results to navigate components.
4. Run again and submit an incorrect answer five times. Verify the workflow succeeds technically and reports training not passed. A correct fifth answer must pass.
5. During the second waiting interaction, restart the server using the same data directory. Verify the pending interaction and prior answers remain, and no earlier inference repeats. Stop while waiting and during inference, and verify no subsequent iteration starts.
6. Inspect the dashed feedback scope, active path, inactive branch and Monitor Mode. Change the budget to one model call and verify the next required call stops with a budget-exhausted outcome. Restore the budget afterward.
7. Save, duplicate, export and import the workflow. Rebind the provider locally and verify scope and budget survive. Exercise keyboard selection and physical trackpad navigation on the owner’s hardware.

Run the fixture evidence with `CAPTURE_C00310=1 npm test` and `CAPTURE_C00310=1 npm run test:e2e -- tests/e2e/brain-gym-v2.spec.ts` after building. These commands use loopback fixtures. See [Conditional execution](CONDITIONAL_EXECUTION.md).

## C003.10.1 adaptive interaction

Owner review remains pending. Automated captures use a deterministic loopback fixture and do not establish live model quality.

1. Open New → Brain Gym v3 — Adaptive Tutor. Bind a configured trusted provider. Obtain owner approval for the destination, input and maximum 17 calls before running.
2. Enter `пиши на русском и поясни вопрос` and choose Continue. Confirm that the next task and useful clarification are in Russian and retain the original equation. Expand Session state and verify the language is Russian.
3. Ask another clarification. Confirm that the next request still uses Russian and that answer attempts have not increased. Submit an answer with reasoning and a hint request together. Inspect the independent counters.
4. Submit a correct answer with reasoning. Inspect the final state. In a separate run choose End session and confirm no further model call occurs.
5. Reduce the model-call budget and confirm the run stops when exhausted. Restart the server during a pending interaction and confirm the same request returns without another upstream call.
6. Open Adaptive Interview and bind a trusted provider. Obtain approval for up to 20 calls. Request a language change and clarification, answer and advance, correct the first answer, then answer the second question. Inspect the summary.
7. Check canvas navigation, Node Focus, dock resizing, keyboard access, long content, switching workflows and reload. The input, Continue and End session remain available. History and state start collapsed.
8. Export and import both examples. Local provider bindings and run history must not travel with the definition.

The corrected [tutor trace](images/c003101/correction-tutor-trace.json) and [interview trace](images/c003101/correction-interview-trace.json) use deterministic loopback fixtures. Review the [Russian task](images/c003101/correction-tutor-russian.png) and [interview focus](images/c003101/correction-interview-focus.png). Earlier C003.10.1 evidence below records the previous action-based examples.

### Manual LM Studio procedure

1. Start LM Studio's local server with the intended model loaded. Copy the server URL and model identifier displayed by LM Studio.
2. In SMYS Circuits configure the local OpenAI-compatible provider with that URL, the model identifier and the appropriate LM Studio dialect. Review the trust destination and generation settings.
3. Obtain owner approval for the destination, exact exercise input and maximum of 17 calls before running Brain Gym v3. Opening the example does not call the provider.
4. Run once. Check the generated exercise, submit an incorrect answer, request a hint, then enter a correct answer with reasoning. Inspect the observed feedback, classification, call count and final state. Record any malformed output or timeouts. Do not retry automatically.
5. On a separate approved run, request a language change and clarification in the same submission, then submit off-topic text. Compare actual behavior with the deterministic evidence. Record the model and observed limitations without recording credentials.

## C003.10.2 graph readability

1. Open a new Brain Gym v3 example at 1280×800 and 1440×900. Fit View and verify all six regions appear. Focus Human interaction and exit group focus.
2. Open Navigate, enable the overview map and click a distant area. Return to the previous viewport. Check zoom at 25%, 40%, 75%, 100%, 150% and 200% and inspect port alignment. Hover or focus a card to reveal controls.
3. Configure an owner-approved provider or use the deterministic browser fixture. Run once. Enable canvas follow, pan manually and verify following stops. Locate the waiting interaction with the Operator Dock open. Submit or end explicitly.
4. Exercise a failed local fixture run and locate the failed component. Browse a historical result and locate its producer without changing the selected run.
5. Open Genesis Machine in Monitor Mode and inspect its active region. Open Intellectual Department and locate an intermediate result. Resize the dock and verify the selected card stays visible.
6. Pan, save, switch workflows and reload. Verify the viewport is restored. Simulate a conflicting edit in another client and confirm local edits remain available for explicit recovery. A temporary server failure should offer Retry save.
7. Check keyboard navigation and reduced-motion settings. Review trackpad gestures on physical hardware. Confirm user-created copies remain unchanged.

See [Graph navigation](GRAPH_NAVIGATION.md) for limits and [fixture screenshots](images/c003102/). Live provider calls require owner approval.

## Late Friend amnesia demonstration

1. Open **New → Controlled Amnesia — Late Friend** and select a trusted configured model on **Shared model**.
2. Inspect **Shared facts**, **I was right** and **I was wrong**. Verify the facts do not identify the speaker and the opinions use opposite judgments.
3. Use a deterministic fixture for automated checks. Obtain owner approval before any live Run. Inspect the four Raw requests and confirm each opinion reaches only its intended node. The identity-only request contains no judgment.
4. Disable the two opinion context-to-inference wires using the wire controls or T. Run again with approval and verify the two opinion requests now contain only the shared facts and instructions. Disable the identity wire to remove that context too.
5. Re-enable the wires. Compare the actual responses in the viewers or Operator Dock. A particular verdict is not required for acceptance.

## C004.1 Personal Knowledge

Owner review remains pending. Automated evidence is recorded in [Status](STATUS.md).

1. Open **Knowledge**, create a profile and add a custom section. Rename, reorder, edit and save it. Reload the browser and restart the application with the same data directory. Verify the saved revision and content.
2. Export the profile and import it as a new resource. Verify that it has new identities. Delete a section in the original after confirmation and check that its connected source reports the missing section.
3. Open **Personal Context Laboratory**. Inspect the two Human Profile nodes in Node Focus. Check private selection and independent wiring. Select a provider, then run with explicit authorization.
4. Inspect the baseline and personalized Raw requests. Only the personalized request should contain the selected documents. Disable the context wire and rerun. Check both requests again. Export the workflow and inspect the JSON for references and the absence of profile content.
5. Open **Digital Conscience** and repeat the comparison with the decision and principles. Open **Writing Style Context**, inspect the file source and refresh the file through Knowledge. Verify that the next request uses the new content.
6. Import the workflow in an installation without its resources. Verify missing-resource diagnostics and reconnect the appropriate local resources. Review the Node Library descriptions.
7. For an external provider, verify the private transfer dialog identifies the sources and destination. Cancel and verify no request is sent. Authorize only with the owner's explicit permission.

### Manual LM Studio acceptance

Obtain owner approval before any live inference. Start the LM Studio local server and configure its displayed base URL and exact model ID in **Providers**. Select the local provider on **Shared model**. Use fictional sample resources. Review the task and selected sections, then explicitly Run Personal Context Laboratory. Inspect both actual requests and results, disable the context wire and rerun only with approval. Repeat Writing Style Context if approved. Record observed behavior and failures. Model wording and adherence may vary. A connection probe is a separate live call requiring approval.

## C004.1.1 Knowledge workspace acceptance

1. Open Knowledge with no resources in an isolated data directory. Verify the empty state and creation/import actions. Create a fictional profile and open its overview.
2. Add a custom section, review its description and sensitivity, reveal private content, write Markdown and preview it. Save, reopen and check the content. Verify empty sections remain valid. Inspect workflow references and the technical details.
3. Import a fictional Markdown file. Reveal its private content, read the rendered document, refresh it by selecting a file, and inspect its revision and hash. Try rename, export and confirmed deletion from the resource menu.
4. Search the library, expand a profile and drag a section or document to the canvas. Check the configured reference in Node Focus. Verify private inclusion is initially off and no run or connection was created.
5. Connect sources explicitly in an existing workflow. Reload and verify references persist. With separately approved provider access, review the existing private-transfer procedure in [Personal Knowledge acceptance](#c0041-personal-knowledge). No live inference is needed for this UX review.


## C004.2 Know Thyself acceptance

1. Create a fictional profile in Knowledge and start an interview.
2. Bind an authorized local provider and run. Answer, skip or correct a topic, then finish.
3. Reveal and edit a proposed section, exclude another and approve. Verify the profile revision and Open Profile action.
4. Drag a saved section onto a different circuit and connect Context.
5. Repeat with an existing profile and test a concurrent edit. Refresh the review and approve again.

See [Know Thyself](KNOW_THYSELF.md) for the separate LM Studio procedure, [browser evidence](images/know-thyself/) and [fixture trace](images/know-thyself/fixture-trace.json). Live inference requires owner approval.

## C004.4 Copium Detector

Follow the [manual LM Studio procedure](COPIUM_DETECTOR.md#manual-lm-studio-acceptance) after owner authorization. Bind the three profile sections, run, disable only Principles and rerun with unchanged settings. Inspect the Value Auditor requests and compare the recorded synthesis results. Verify Logic and Bias receive no profile context. Repeat with another decision. Model conclusions may agree. The [fixture trace](images/copium-detector/fixture-trace.json) and browser captures establish data flow and UI behavior only.

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

### C005.1 owner review

Follow the [local model walkthrough](PROGRAMMABLE_CONVERSATIONS.md#local-model-walkthrough) after authorizing live inference. Verify two chat turns, three independent MultiChat panels and a single-recipient follow-up, explicit conference attribution and autonomous termination. Switch between graph and conversation during a run and verify the same session and call count. Stop an active run and confirm cancellation. Disconnect history for a new run and inspect the actual request. Use fictional data for any private knowledge comparison.

The [browser captures](images/c0051/) and [request trace](images/c0051/fixture-requests.json) use a deterministic local fixture. Review them at laptop size and on a wider display. Live model quality, local server compatibility and physical trackpad behavior require owner review.

| Capture | View |
|---|---|
| [01](images/c0051/01-chat-graph.png) | Chat graph |
| [02](images/c0051/02-messenger.png) | Multi-turn messenger |
| [03](images/c0051/03-multichat-graph.png) | MultiChat graph |
| [04](images/c0051/04-multichat-comparison.png) | Independent participant panels |
| [05](images/c0051/05-selected-recipient.png) | Selected recipient |
| [06](images/c0051/06-conference-graph.png) | Conference graph |
| [07](images/c0051/07-shared-attribution.png) | Shared attribution |
| [08](images/c0051/08-autonomous-in-progress.png) | Autonomous streaming |
| [09](images/c0051/09-automatic-completion.png) | Automatic completion |
| [10](images/c0051/10-message-history-inspection.png) | Recorded history |
| [11](images/c0051/11-memory-disconnected.png) | Disconnected memory |
| [12](images/c0051/12-provider-request-isolation.png) | Selected provider request |

## C005.1.1 conversation UX polish

1. Open Chat Reconstructed, bind a configured local provider and authorize the run. Send two messages with Enter, insert a newline with Shift+Enter, and check the streaming response. Switch to graph with an unsent draft and return.
2. Open MultiChat and send to all. Follow the three columns, then send to Critic alone. Verify the second round shows Not addressed for the others and the first round stays readable. Expand a long response, copy it and locate its source.
3. Review at 1280×800, 1440×900 and 1920×1080. Check long Markdown, tables, scrolling and the composer. Browse an older session and return to the active one without starting another run.
4. Run Intellectual Conference and verify sender and recipient attribution. Run The Useless Messenger and verify sequential generation, no ongoing composer and automatic completion. Stop an active run to check cancellation.
5. Inspect actual provider requests for selected delivery and explicit history. Use fictional content for private-context checks. Live calls require separate owner authorization.

The [recording guide](WORKFLOW_DEMOS.md#c00511-conversation-recording) links fixture captures and the reproduction command. Split presentation is deferred.

### C005.1.1 review questions

- MultiChat presents chronological independent rounds with stable columns. The human message and actual recipients precede each response set.
- Individual recipient chips retain selection. Single-participant chat hides recipient controls and uses a centered message timeline.
- Shared discussions show recorded senders and recipients. Autonomous runs show the active speaker, round limit and termination without an ongoing composer.
- Graph and conversation use the same execution and preserve the selected session and draft while the editor remains open.
- Routing and isolation are covered by the existing request-level integration checks and the new browser tests. Owner review of live model behavior remains separate.

The screenshot index and fixture reproduction are in [Workflow demos](WORKFLOW_DEMOS.md#c00511-conversation-recording). Split presentation and physical trackpad review remain outside the automated evidence.

## C005.1.2 — Usability and discoverability

Use an isolated data directory with no providers or profiles. Follow the [walkthrough and evidence](C005_1_2_USABILITY.md). Open New and inspect the example summaries. Open Hello Intelligence, configure a trusted provider, edit the task and run. Inspect the result, then use the guide to inspect the task and return to the canvas.

For Copium Detector, create or select local profile sections, configure the provider and inspect the three audits and final assessment. Disconnect and reconnect the principles source and compare recorded runs. For Brain Gym v3, respond to the tutor and end the session. For MultiChat, address participants and check stacked dock responses and expanded columns at 1280 × 800, 1440 × 900 and 1920 × 1080. Confirm private transfer approval remains explicit.

Use a separately authorized provider for live acceptance. Automated tests use loopback fixtures and do not establish human usability or model quality.

## C005.2 — Component Workshop

1. Search Nodes for Position Comparator. Inspect its ports and insert it.
2. Configure an LLM, select it and save a named preset from Node actions. Select only intended fields.
3. Insert the preset in another circuit. Change the instance, rename and delete the preset, and verify the instance remains unchanged. Restart and check persistence before deletion.
4. Open Flip-Flop Detector, edit both contexts and the proposition, and inspect its explicit wires. With separately authorized inference, bind providers and run. Inspect positions and classification. Conditional results never count as categorical reversals.
5. Import a workflow with an unavailable component. Confirm the unresolved node and actionable planning error. Verify no inference starts.

The [fixture browser captures](images/c0052/) and [guide](COMPONENT_WORKSHOP.md) support review. Live model quality and physical trackpad behavior require owner acceptance.

## C005.3 — first-run owner walkthrough

Use Node 24, `npm ci && npm run build && npm start`, and an isolated `CIRCUITS_DATA_DIR` with owner-only permissions. Open the local URL. Authorize live inference separately before running against a real provider.

1. Launch with a fresh workspace. Explain the task and result shown in Hello Intelligence.
2. Open Configure providers. Enter the endpoint and exact model ID, review any remote trust request and save.
3. Open Templates. Search and filter examples, then open Hello Intelligence.
4. Bind the provider, edit Your question, run and read the result.
5. Expand How to use this workflow. Locate the task and inspect the result.
6. Change the question and confirm autosave. Run again only with authorization.
7. Create a blank circuit. Add Text Input, LLM Inference and Markdown Viewer. Connect text to input and response to text, bind the model and run.
8. Save an LLM preset from Node actions. Find it in Nodes and insert a copy.
9. Open a fresh example without a provider binding or use an unavailable endpoint. Read the readiness or execution error, correct the configuration and review before retrying.

Record where the participant hesitates, needs help or cannot complete a step. An independent first-time participant is still needed for usability acceptance. See [C005.3 findings](C005_3_USABILITY.md).

## C005.3.2 — Right Panel UX

Follow the [manual acceptance procedure](C005_3_2_REVIEW.md#manual-acceptance). Verify selection switching from both Operate and Inspect, clicking an inline editor, deselection, resizing, closing, connection actions, shared edits, Node Focus and pending human drafts. Owner acceptance remains pending.

## C006.1 — Workflow Library

Follow the [C006.1 review](C006_1_REVIEW.md#manual-acceptance) to check project recognition, tab reuse, independent copies, favorites, deletion and restart. Automated checks cover local fixture execution, migration, rollback and preview privacy. Owner acceptance remains pending.

## C006.2 — Template gallery

Follow the [C006.2 review](C006_2_REVIEW.md) for manual acceptance at both viewport sizes. Verify browsing has no side effects, resource selection is explicit, and repeated intentional use produces separate projects without starting a run.

## Node properties P1 owner review

1. Open Chat Reconstructed. Select Conversation state and compare Inspect with
   Node Focus. Check the initial source, outputs, feedback, stop condition and
   limit. Select Human message and check the specification and display settings.
2. Connect a text source to an LLM system input. Inspect its source and open
   Saved local fallback. Edit the fallback in Focus, then disable the wire and
   check the local setting. Check multiple and disabled connections.
3. Edit a text field from Canvas, Inspect and Focus. Wait for Saved and reload.
   Verify the same value in each surface.
4. Run Structured Inference with an authorized local provider or the deterministic
   browser fixture. Inspect committed JSON and a failed attempt. Browse loop
   attempts in Results and Focus. Reveal private values only when intended.
5. On a legacy workflow change one Operator control. Check other default controls
   remain available in Operate. Repeat with an explicitly empty exposure list.
6. While a human request waits, enter a draft, navigate between views and return.
   Check the draft remains and submit only through an explicit action.

Automated fixture coverage and visual evidence are listed in the
[P1 review](NODE_PROPERTIES_P1_REVIEW.md). Owner review remains pending.

## C006.3 — Settings

Follow the [Settings review](C006_3_REVIEW.md) to check search, persistence, reset, precedence, workflow compatibility, Models navigation and safe export at both desktop sizes.

## C006.3.1 — Settings UI Polish

Follow the [visual review](C006_3_1_SETTINGS_REVIEW.md) to check grouped navigation, source disclosure, keyboard controls, persistence and both desktop sizes.

## C006.4 — Models & Providers Experience

Follow [the C006.4 review](C006_4_REVIEW.md) to connect a local fixture, select a default, override a node and verify persistence. External inference requires owner authorization.

## CW.1 — Daily Chat

Follow the [CW.1 manual procedure](CW_1_REVIEW.md#manual-acceptance). Verify streaming, Stop, follow-up, restart and provider recovery using a local fixture. Owner acceptance remains pending.

## CW.1.1 — Chat Generation and Context Visibility

Open Chat Reconstructed in Conversation. Edit a draft and expand Context to inspect the estimate and sources. Send it, observe a provider-supplied Reasoning section when available, and check the final response and reported usage. Stop a second response, send a correction, restart with the same data directory and continue. Repeat with an unknown window, no usage and a provider failure. See the [review](CW_1_1_REVIEW.md) for fixture commands and limits.

## CW.1.2 — Chat Workspace UX and Context Control

Open Chats and create or reopen a conversation. Send a message, exclude its response, inspect Context and select a local source. Stop the next response, send a correction, restart and continue. Compare the next fixture request with the preview. See [CW.1.2 review](CW_1_2_REVIEW.md).

## Chat Workspace — Branching and Context Transfer

Follow the [manual acceptance procedure](CW_BRANCHING_CONTEXT_TRANSFER.md#manual-acceptance) for side discussion, reviewed return and cross-chat transfer.

## CW.3 Markdown artifacts

Follow [Markdown artifacts](MARKDOWN_ARTIFACTS.md) to create a document from a response, restart, attach it in an independent chat, inspect the request, discard a proposal, then apply an edited proposal. Check pinned versions in both chats, restore an old version, and test two simultaneous edits. Import the [graph example](../examples/workflows/markdown-artifact-review.json) and replace both IDs with a local document ID. Run and inspect Markdown Viewer and the proposal. Repeat branching, side chat, reviewed return, selective transfer, Stop and conversation switching. The production walkthrough and fixture requests can be recorded locally using the command in the guide.

### Document Workspace

Follow the [Document Workspace acceptance procedure](CW_3_DOCUMENT_WORKSPACE.md#acceptance-evidence). Use the long outline in two chats, review one section, apply it, open the working `.md` externally and import a change. Check history, restoration and conflict handling.

## C008.1 Web research

Follow the [Web research acceptance procedure](WEB_RESEARCH.md) for the ordinary graph, chat, source inspection, filters, errors, cancellation and history.

## Pipeline-first stage 6 review

Use the [View action review procedure](CONVERSATION_PREPARATION.md#view-actions-and-the-editor) with a local fixture or an owner-authorized provider. Verify canvas execution on an ordinary graph, then draft retention, send, stop, history and consent cancellation in Conversation. Opening a view must not start a run. Automated coverage and remaining manual acceptance are recorded in [Status](STATUS.md).
