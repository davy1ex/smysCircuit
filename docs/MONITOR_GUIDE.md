# Monitor Mode

Use Monitor Mode to observe an existing circuit during a run or inspect a past run. Editor Mode owns graph editing. The Operator Dock provides workflow-derived interaction and result browsing alongside the same canvas. Monitor Mode keeps the canvas visible and makes graph controls read-only. Open the dock to respond to a Human Interlock or browse results. Return to the editor to change configuration.

## Controls

- Choose **Monitor Mode** or **Exit Monitor Mode** in the top bar. The preference is stored per workflow in browser storage.
- Pan, zoom and use **Fit View** in either mode. Double-click a component or use its inspect button to open the dock. The canvas retains its viewport when switching modes.
- **Run** explicitly starts a new execution. **Stop** targets the active run of the current workflow. Switching modes does neither.
- **Fullscreen** requests browser fullscreen when supported. Escape or **Exit fullscreen** leaves it. The browser may deny the request.
- **Events** opens the existing execution console. Close it to restore the unobstructed view. Human requests open the dock and require an explicit action.

## Reading the display

Node borders and status indicators reflect recorded execution state. Queued, running, waiting, successful, failed and cancelled or interrupted states are distinct. A running inference displays a bounded tail of actual response text marked uncommitted. Inspect the completed artifact in the dock or Markdown Viewer. Failed partial text remains available in result inspection.

Group summaries use membership captured at run start. A wire flashes briefly when the executor resolves a committed artifact at its destination. Sequential execution permits one active component at a time. Reduced-motion preferences suppress animation.

The status strip shows wall time including human waiting, completed and scheduled component counts, provider requests started, and committed inference outputs completed. Token totals appear only when all started calls report total tokens. Unknown usage remains unknown. Historical runs may lack provider evidence. Run history is available in the Operator Dock Results tab.

## Authoring and extension

Use [Group Frames](GROUP_FRAMES.md) for explicit membership and readable stage names. Keep the graph compact, leave space around frames, and use typed connections for every dependency. Share a provider source when appropriate. Custom registered components use the same node status, artifact and event contracts. Monitor Mode does not execute components or add events. See [Component development](COMPONENT_DEVELOPMENT.md) for registration.

## Recording

1. Launch with Node 24 using `npm ci`, `npm run build` and `npm start`. Open SMYS Circuits.
2. Choose **New → Genesis Machine — The Future of Intelligence**. Select the local LM Studio profile on **Shared model** in the editor. Set per-call limits in Providers for the intended model.
   The example has a 3,600-second workflow budget. Check older saved copies under **Workflow actions → Execution budgets**. If the active-time budget is exhausted in Monitor Mode, use **Open Graph and edit budget** to return to the editor and adjust it explicitly.
3. Fit the canvas, review the question and start the run. Enter Monitor Mode and optionally fullscreen. Watch the real sequential stages.
4. Stop or let the run finish. Open **Operator dock → Results** and select the invention report. Expand its Markdown and copy or preserve the result. Run history retains committed artifacts locally.
5. For another take, explicitly start a new run after reviewing the previous result. Measure duration from the status strip or run timestamps. Eight calls are planned per full run. Actual duration depends on the local model and settings. No repeated run series is implemented.

The portable example contains no credentials or provider binding to a local profile. No live model was called during automated verification. Review content and privacy before sharing a recording.

## Genesis inventory

The [portable workflow](../examples/workflows/10-genesis-machine.json) contains 20 components.

| Stage | Components |
|---|---|
| Problem Definition | Research question, Design constraints, Research context, Shared model, Assemble problem |
| Idea Generation | Inventor, Systems Engineer, Radical Thinker |
| Critical Evaluation | Collect proposals, Proposal context, Feasibility Reviewer, Logic Auditor, Human Agency Reviewer |
| Refinement | Collect proposals and reviews, Evaluation context, Refine promising inventions |
| Synthesis | Collect refinement and reviews, Synthesis context, Invention Report, Committed invention report |

The three generators receive the same assembled problem independently. Reviewers receive the proposals and original problem. Refinement receives the reviews and proposals, and synthesis receives the refinement and source material. The eight inference components share one model reference. The example generator is [here](../scripts/generate-genesis-machine.mjs).

## C003.8 display

The status strip separates elapsed time, component progress, inference calls and reported usage. Bounded previews show actual stored or streaming content. Overview hides fine controls until hover or focus while retaining graph geometry. Open Node Focus for complete reading.

## Desktop shell

Choose Monitor Mode in the canvas presentation selector. Return to Graph using the same selector. Fullscreen is available beside it. The navigation rail and Operator Dock remain available. Switching presentation preserves the graph, selected node, viewport and execution.

## Feedback scopes

Monitor Mode uses the same canvas and run state. The scope header shows the observed iteration and termination reason. Component metrics distinguish unique nodes from invocations and model calls. Focus scope adjusts the viewport without starting execution.

## Large circuit monitoring

Monitor Mode shows observed active components and offers location and optional canvas following. Fit View returns to the complete circuit. See [Graph navigation](GRAPH_NAVIGATION.md) for recording and motion limits.
