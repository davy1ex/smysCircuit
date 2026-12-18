# UX scope

The current implemented controls are described in [Feature matrix](FEATURE_MATRIX.md) and [State management](STATE_MANAGEMENT.md). The design sections below also contain future Human Profile behavior. Human Interlock is implemented through the C003 lifecycle. Historical captures remain as review evidence.

# Workspace UX — instrument bench

## Canvas component layout

Cards reserve separate space for the header, typed ports, primary content, expansion action, secondary controls and runtime status. Text Input and System Prompt use the primary region for editing. Inference and Markdown cards prioritize the response. Context and human cards expose their content and a direct Open context, Review proposal or Answer question action.

Use the action immediately below the content to open Node Focus View at the relevant surface. Double-click the header as a shortcut. Edits and human drafts share the canvas state. The Operator Dock is optional. Secondary controls remain available in Focus when a short card hides them.

Cards have a 230-pixel minimum width and a height of at least 150 pixels, with additional height for port rows. Content scrolls within its region. Long titles wrap and expose their full text on hover. At overview zoom, concise summaries and compact expansion actions replace detail. Zoom and streaming preserve card dimensions and wire endpoints. See the [component contract](COMPONENT_DEVELOPMENT.md#canvas-component-layout) for exact dimensions.

## Compact node rules

These rules apply to core and reviewed community components. The shared renderer owns the title bar, ports, disclosure and resizing. Component-specific controls should use the same compact spacing and typography.

- Use a single 24–28px title bar at 100% zoom. Show the title and a small state indicator. Keep essential inspection controls discreet and keyboard accessible.
- Use muted category-colored headers and subtly tinted bodies with 4–6px corners. Reserve bright accents for ports, selection and active connections. Omit decorative icons, category captions, badges and redundant section headings.
- Keep port names visible. Show the type beside the name when it adds information, and expose it in the port tooltip. Sources and sinks do not need empty port labels.
- Use compact inline controls where they fit. Use sans-serif for labels and prose. Reserve monospace for code, types and telemetry.
- Choose widths for the component's purpose. Support resizing from the selected node's handles, including text editors and Markdown viewers. Persist the dimensions.
- Collapse intermediate output by default. Expand the output monitor or use the inspector to see recorded data. Display a viewer's primary output directly. Never duplicate source text automatically.
- Show a compact execution status with expandable telemetry. Include only observed values and label missing usage as unknown. Partial output remains labeled until committed.
- Preserve keyboard port connections, inspection and reduced-motion behavior. Show finite wire indications only for resolved committed artifacts.

Matched production captures at 1280×800 and 100% canvas zoom show the [before](images/nodes-before.png) and [after](images/nodes-after.png) layouts. Both use the same graph positions, selected node and deterministic local fixture output. Capture the current build with `node --import tsx scripts/capture-node-review.mjs after` after building.

## Layout
```text
┌─ SMYS Circuits ─ workflow ▼ ─ Save ─ Run ─ Stop ─ Settings ┐
│ Library │                                                  │
│ search  │   [Human profile]──────┐                          │
│ Sources │                        ▼                          │
│ Models  │   [Task]───>[LLM INFERENCE]───>[Markdown viewer]  │
│ Roles   │             [state / live output]                 │
│ Control │                      └───────>[Critic]──>[Viewer] │
│ Outputs │                                                  │
├─────────┴─ Console / Run selector / usage ──────────────────┤
└────────────────────────────────────────────────────────────┘
```
Reference screenshot of the old application shows a central grid, basic node card and fixed side panels. Retain usable pan/zoom and persistence lessons; discard the board CRUD hierarchy, permanently wide inspector and extra directional buttons as primary interaction. Keep keyboard alternatives available.

## Editor behaviors
- Canvas occupies remaining viewport. Collapsible library and inspector, resizable viewer nodes, independent text scrolling, drag only from node header when editing inputs. Fit and zoom available; physical trackpad behavior requires manual testing.
- Palette search, double click blank canvas to open add-node palette at graph coordinates, add via keyboard, connect named handles. Connection compatibility validated client-side for feedback and server-side for authority. Invalid connection explains why. Edge selection/context action toggles enabled state, retains endpoints and shows dashed disabled style. Keyboard shortcut for toggle only when edge selected, not while typing; exact key binding provisional. No arbitrary remapping of wire types by number keys in v1.
- Compact nodes show a title, state indicator, typed ports and relevant controls. Expand output and status disclosures for intermediate results and telemetry, or use the docked inspector for long data. Collapse should preserve viewport and selection. Readable semantic color plus text/icon; no color-only state.
- Node settings visible where useful: text input textarea, system instructions, provider selector, model settings. Inline vs connected system text is explicit mode selection, not hidden precedence. Editing does not execute.
- Node actions: Execute node, Execute with prerequisites, Rerun recorded inputs, Pin/Unpin, Inspect, Stop active run, Duplicate/Delete. Confirm destructive operations. Sidebar not mandatory to edit or view a normal node.
- Autosave after a 600ms editing pause. The toolbar shows Saving, Saved or Save failed. Cmd/Ctrl+S saves immediately. Keep local edits on failure and offer retry. A revision conflict offers explicit keep-local or reload choices with confirmation.
- Run remains available while edits are pending. It flushes the latest editor state and starts a bounded run. Cmd/Ctrl+Enter runs once, including from text fields. Plain Enter retains normal editing behavior. Prevent duplicate starts while launching or running.
- The Circuit inspector tab offers an optional preview of destinations, source text and call count. Routine execution has no review modal. Selecting a past run never executes anything. Future sensitive transfers and side effects retain separate authorization.

## Inspector contract
Tabs: Settings / Inputs / Execution / Outputs / Raw / Circuit. Inputs show value, originating node/port or local config, recorded run, missing vs empty, sensitivity. Execution shows actual event sequence, request start, first content event, streaming preview, terminal event, cancellation or error. Raw shows redacted logical request and response/event data, not Authorization headers, hidden model chain of thought or undocumented internals. Profile data is visible only in local authenticated-by-OS/loopback UI; no telemetry.

States: idle, queued, running, waiting for human, succeeded, failed, cancelled, interrupted, skipped; stale and pinned are separate presentation flags. Node stream text is labeled partial until commit. On reload recover server state and indicate any interruption. Never show an old result as a new success.

## Instrumentation
Bottom collapsible console: filter by run and node, chronological sequence, safe event summary, errors, counts, elapsed wall time and provider-reported usage. Optional scope view visualizes actual stream-event timing/bytes, not tokens unless provider reports them. Time to first content is not necessarily time to first generated token. Unknown usage is unknown, not zero. No fake motion if nothing is happening.

## Output
Markdown Viewer is a resizable canvas sink; render headings, tables, code, lists, copy and download. Sanitize Markdown, no active HTML, automatic external images or network fetches. Display completed data plus clearly distinguished live preview if selected upstream is streaming. Save File is a separate explicit effect. Displaying an output is not writing it to a user-specified file. Multiple viewers can sit side by side; no mandatory vertical chat timeline.

## Human profile and interlock
Profile editor accessible globally; user can create/edit/remove named sections, use a markdown file, and inspect what a profile-source node actually exposes. New profile empty, no generated guesses. Profile source selects sections; explicit wire sends selected contents only. Human Interlock presents upstream task, criteria, plan and input provenance; edit validated task, approve or reject. While waiting, show downstream blocked state and allow safe cancel. Approval tied to run and gate attempt, not a global permission.

## Visual direction
**Neon instrument bench.** The default theme is dark graphite with restrained Miami-night / neon-noir accents, loosely inspired by GTA VI and John Wick lighting, not their assets or branding. The canvas should look like a serious engineering instrument with a slightly absurd cinematic personality, not a game HUD or generic gradient SaaS. Use thin colored outlines, ports and wires; mostly neutral surfaces and readable light text. Prioritize a recording-friendly 1280x800 workspace and legible text zoom.

### Default theme tokens (proposed)

| Token | Hex | Role |
|---|---|---|
| `--canvas` | `#101119` | Canvas background |
| `--panel` | `#171923` | Toolbars and inspector |
| `--node` | `#20232E` | Node surfaces |
| `--border` | `#3B4050` | Neutral thin outlines |
| `--text` | `#F1F3FA` | Primary text |
| `--muted` | `#A6ADBF` | Secondary text |
| `--signal-cyan` | `#48E5FF` | Text/data port accent |
| `--signal-violet` | `#B49AFF` | Model/instruction accents |
| `--signal-pink` | `#FF65B3` | Context/profile accents |
| `--signal-amber` | `#FFC66D` | Human/control accents |
| `--success` | `#74E6A4` | Successful execution |
| `--error` | `#FF777F` | Failed execution |

Use shared CSS theme tokens rather than per-component hardcoded colors; allow future themes without changing node contracts. Define other port types with a coherent labeled palette as needed. Keep most node borders neutral; use category accents sparingly, primarily at handles, title markers and wires. Selection gets a crisp 1–2px accent outline with optional subtle glow; running nodes show restrained event-driven glow and resolved deliveries briefly highlight wires. Disabled wires are dimmed and dashed. Status is always conveyed with text/icon as well as color, distinct from port-type colors. No synthetic traffic, fake activity, excessive bloom, flashing, decorative animation or full-surface gradients. Respect reduced motion. Check readable text/controls, visible focus, contrast and side-by-side results in the 1280x800 recording layout. Screenshot/review with real fixture and real approved model run separately.

## C002 controls

The compact header and resizable cards remain in place. Inference displays five typed inputs and its response port. Connected system and model fields show source indicators. Context and message wires use pink, model references violet and text cyan. Select a wire to toggle it, or press T while it is selected. Disabled wires are dashed.

Select a node for Run Node, Run Upstream, Rerun inputs and eligible pin controls. Rerun inputs uses a named successful inference's recorded inputs with current configuration. Earlier results outside a partial scope are labeled. Prompt Library copies instructions into the node. Built-ins are read-only and can be duplicated into editable user presets.

Fixture review captures [comparison](images/c002-controlled-amnesia.png), [inference ports](images/c002-inference.png) and [Prompt Library](images/c002-prompt-library.png) show actual production UI. Both fixture answers are identical by design of the deterministic fixture.

## C002.1 execution visualization

Only running node attempts pulse. Static sources and idle wires remain still. A resolved committed input briefly highlights its wire once. Streaming text appears inside the running inference node as uncommitted. The viewer may show a separately labeled partial preview. Disabled wires never highlight. Queued, cancelled, failed and stale states remain labeled.

Selection uses its own outline. Reduced motion uses a static active border and a brief static delivery indication. Opening panels, deselecting, panning and zooming do not control execution activity.

Baseline [selected](images/c0021-before.png) and [deselected](images/c0021-before-deselected.png) captures show the redundant save and lost wire activity. Corrected [selected](images/c0021-after.png), [deselected](images/c0021-after-deselected.png) and [recording](images/c0021-after.gif) use the local streaming fixture.

## Workspace and console

The toolbar keeps the application glyph and workflow selector. The canvas has
no title overlay. Workflow counts appear in the inspector when no node is
selected. The tool rail sits beside the canvas.

The execution console shows elapsed time from the recorded run start, readable
event descriptions and node names. Select a name to focus its node. Raw displays
the original event objects. Drag the upper console edge or focus its separator
and use the arrow keys to resize. Opening, closing and resizing preserve the
selected run and event history.

## C002.2 context controls

Context nodes show an ordered document list with expandable title, text and sensitivity controls. Add Text creates a document. Arrow controls reorder, and Remove deletes it. Inspect resolved context previews the hashed value. Merge Context exposes source order and disabled inputs. The existing output disclosure and inspector show committed artifacts. Export reports embedded private documents. The shell, wire animation and node visual language remain unchanged.

## C002.3 workspace

The compact tab strip supports horizontal scrolling, close and keyboard navigation. Workflows opens the library for rename, duplicate and confirmed deletion. New opens blank or example circuits. Pending and failed saves appear on their tabs. A background-run control opens the owning workflow. Shift-click or Cmd/Ctrl-click selects multiple nodes. Copy and paste preserve internal wiring. Cross-workflow provider references need local selection.

[Workspace](images/c0023-workspace.png) · [Background run](images/c0023-background.png) · [Running after switching back](images/c0023-running.png) · [Pasted group](images/c0023-clipboard.png)

## C003 human controls

An amber node shows the original proposal and the controls for its interaction mode. Textareas support scrolling and resizing for review. The waiting tab indicator remains visible across workflow switches. A waiting run occupies the single global execution slot. If its node was removed from the editable definition, the pending controls appear on the canvas separately. Provider trust and private transfer confirmation remain independent.

## C003.5 editor and operator

Editor Mode retains the canvas, ports and inspection tools. Operator Mode presents exposed inputs, pending human interaction and readable results in a single scrolling workspace. The toolbar controls the same Run and scoped Stop actions in both modes. Use Inspector Settings to select controls and edit labels, order and collapsed results. Within each section, order ties use node and control IDs.

Expanded text surfaces support native selection, clipboard, undo, keyboard navigation and a resizable dialog. Save text updates configuration or the local human draft. Human actions require a separate explicit submission. Expanded Markdown supports GFM, KaTeX, source and rendered copying. Raw HTML, remote images and active links are suppressed. Streaming text remains uncommitted. Results indicate their committed, stale, historical or failed state.

## C003.5.1 Operator Dock

Operator interaction supplements the circuit editor. The canvas remains visible alongside a resizable right dock. Toggle it from the workspace rail. Drag the divider or use its arrow keys to resize. Maximize and Restore are available for long reading sessions.

Follow Run displays the observed runtime component, readable inputs and streaming or committed results. Locate on canvas moves the viewport only on request. Selected Node shows the selected component's declared presentations. System instructions, documents and messages require opening their disclosure in this view. Pending human actions remain at the top in either mode and open the dock when a new request arrives. The operator must explicitly submit or approve.

The dock retains per-workflow dimensions, visibility and mode. Opening and closing it preserves the canvas viewport and selection. Existing workflows with no exposure settings receive safe presentation defaults. Explicit exposure settings remain authoritative.

## C003.6 frames

Frames sit behind nodes and wires. Their thin palette-colored borders and translucent fills preserve port colors. Header text uses bounded zoom-aware sizing. Only the header captures dragging. Selected frames expose resize handles. Running frames receive a restrained border highlight, while waiting and failure use distinct colors. There is no continuous frame animation.

## C003.6 Operator Dock refinement

The canvas stays visible beside the resizable dock, including in its maximized reading state. Fit View uses the canvas container's available dimensions. Operate contains prepared inputs, run controls and final outputs. Results provides a selectable list of all execution components, with an optional model filter and Follow Run. Node shows the selected canvas component's output, configuration and recorded inputs. Pending human actions remain visible above the tabs.

Result selection remains stable during execution. Markdown can be expanded or copied. Streaming text is marked uncommitted, and historical or stale artifacts are labeled. Tab navigation supports arrow keys, Home and End. The Inspector and Console remain available for technical evidence.

## Monitoring

The canvas dominates the read-only workspace. Group colors, status borders and brief delivery effects use the existing theme. At low zoom, the canvas retains port geometry and emphasizes component names and group titles. Reduced-motion settings suppress animation.

## C003.8 interaction surfaces

Canvas is the primary graph workspace. Node Focus opens a full-screen editor or reading view without changing the graph viewport. Operator Dock supports simultaneous inspection and human actions. Monitor Mode keeps graph controls read-only while presenting observed execution state.

[Fuser](https://fuser.studio/) informed content-oriented editing, [ComfyUI](https://docs.comfy.org/) informed explicit graph topology, [InvokeAI](https://v6.invoke.ai/) informed workspace and result navigation, and [n8n](https://docs.n8n.io/) informed the input, configuration and output inspection layout. SMYS Circuits retains its own industrial palette and typed ports.

Overview hides fine content while preserving node dimensions and handle positions. Detail returns above the higher zoom threshold to reduce flicker. Group titles remain visible and runtime summaries are secondary. Human components use amber and explicit waiting indicators. Component labels remain ordinary portable node labels.

## Branding & Application Shell

SMYS Circuits uses a compact workflow tab strip, a graphite navigation rail, a dominant circuit canvas and the existing contextual Operator Dock. The canvas has a Graph/Monitor selector and fullscreen control. Run, Stop and execution state stay at the upper right. The lower right groups zoom, fit, save status, Inspector and Console. Workflow import and export are in Workflow actions. Component actions open from the selected node's Actions control or its context menu.

Nodes opens a floating library with Preview and List views. Previews reuse the canvas accent and port colors and show declared types, required and optional inputs and configurable ports. Bookmarks and view preferences persist locally. Details and port tooltips provide usage and fallback information. Drag onto the canvas or click to add. Drag a connection to empty canvas to choose a compatible component and port explicitly.

## C004.1.1 Knowledge workspace

Knowledge uses the existing rail and a dismissible library panel. Search, compact resource cards and contextual menus keep browsing beside the canvas. Drag a document or individual profile section onto the canvas, or use its keyboard-accessible add action. Insertion creates a configured source with no automatic connection or execution.

Profiles open in an expanded overview with optional section completion indicators. Section navigation leads to a spacious Markdown editor with preview, explicit save feedback and private-content reveal. Documents open in a readable Markdown surface with technical details collapsed. Private content stays concealed until the user reveals it. These surfaces share the existing theme and resource lifecycle.

## C005.3.1 contextual workspace

Use the existing right panel for Operate, Results and Inspect. Selecting a component updates Inspect only when it is active. The canvas retains direct expansion actions. Close the panel to recover canvas space. Use the resize separator with arrow keys or drag it to change width.

Inspect shows the selected object's essential settings first. Advanced groups open on demand and summarize local or inherited values where known. Connected inputs identify their source. A failed component shows its recorded error before settings, with a direct route to diagnostics. Skipped components are identified separately. Provider HTTP errors show only the sanitized information available from the runtime.

Node Focus retains detailed editing and recorded inputs and outputs. Human responses remain accessible while navigating and share their draft. See the [responsibility matrix](ARCHITECTURE.md#c00531-workspace-responsibilities) for surface boundaries.
