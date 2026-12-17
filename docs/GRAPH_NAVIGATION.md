# Complex circuit layout and navigation

## Diagnosis

| Area | Observed cause and correction |
|---|---|
| Example layout | Dependency depth placed primitives in successive columns. The adaptive generator now places the same graph in six functional regions on two rows. |
| Fit and geometry | The former 0.2 canvas minimum prevented fitting wide graphs. Fit now permits 0.1. Compact example cards have explicit sizes, and the overview preserves handle positions while hiding secondary controls. |
| Frames and loops | Frame status competed with titles, and loop outlines could cross frame headings. Titles and status have separate space. Loop outlines include intersecting frame bounds. Membership and execution boundaries remain separate. |
| Navigation | The dock reduces available canvas width. Selection and location use the canvas bounds, and a resize observer keeps the selected component visible. Group focus and the optional overview provide direct navigation. |
| Runtime rendering | The editor repeatedly scanned edges and attempts when streaming snapshots changed. Presentation indexes and stable completed-attempt references reduce repeated work. Runtime events drive status and path emphasis. No continuous animation is applied to every edge. |

## Using the canvas

Use **Fit View** to see the complete circuit. Select the target icon on a frame heading to focus that region. The canvas dims unrelated nodes and keeps boundary wires visible. **Exit group focus** restores the complete view. **Navigate** offers active, waiting, failed and selected component locations, selected group focus, Fit complete workflow, and the previous viewport. The minimap is optional. Click its background to navigate, a component to focus it, or a frame to focus the region.

The Operator Dock's **Locate on canvas** keeps the selected run and result. **Go to waiting node** leaves the human form accessible. Execution history and the event console use the same canvas location action. Monitor Mode shows the current component and its recorded functional region when available. Active navigation and the monitor label use observed execution events, with the run snapshot as a fallback. Run and Stop retain their existing behavior.

**Follow Run** in Results follows the result inspector. **Follow execution on canvas** is a separate opt-in control. It moves only when the active component is outside the comfortable canvas area, and tracks distinct attempts across loop iterations. Manual pan, zoom, node selection or explicit navigation disables canvas follow. It stops at termination. Reduced-motion preferences disable animated transitions. Opening or resizing the dock keeps the selected component within the remaining canvas area.

## Presentation

The overview uses the rendered zoom with hysteresis around 50–62%. It emphasizes labels, category and status while retaining handle geometry. Hover or keyboard focus reveals controls. Standard zoom shows typed ports and compact controls. Detailed zoom exposes the same editable fields and expansion actions. Node Focus and the Operator Dock provide full reading surfaces. Very small graphs or narrow frames can still truncate labels. Focus a region or node for full text.

Frame membership is explicit and exclusive. Frame boundaries and colors describe functional regions. Loop scopes retain their separate typed state, finite limit and explicit membership. A loop outline encloses its members and intersecting visual frames, so its rectangular boundary can also contain nodes outside the loop. Its settings and membership remain authoritative. No navigation action changes scheduling, wires or configuration.

## Authoring patterns

Arrange a new circuit around functional stages. Use short local paths, aligned rows and enough space for frame titles. Place independent inputs near their consumers and keep feedback paths around the region perimeter. Avoid placing every dependency depth in a new column. Keep group membership meaningful and inspect external connections after moving a frame. Use explicit node sizes only when the compact card remains usable at working zoom. Provide an expanded editor for long text. Test Fit View at laptop size and focus each region in turn.

The adaptive example generator assigns six visual regions and compact card sizes to Brain Gym v3 and Adaptive Interview. The examples retain format version 1 and their existing identifiers. Creating an example makes a new workflow. Existing user copies remain untouched. Compare the [original overview](images/c003102/before.png) and [current overview](images/c003102/overview.png). Brain Gym retains 43 nodes and 59 wires. Its former maximum node origin was 9,750 units on the x axis. The new frame bounds span 4,140 by 2,280 units before the loop outline. Adaptive Interview retains 31 nodes and 42 wires.

## Save investigation

The owner screenshot establishes a blocked tab close, which occurs when the editor cannot flush local edits. It does not identify the original server response. A stale revision can be reproduced by editing the same workflow through another client. The editor retains local edits and offers Keep local edits or Reload server version with confirmation. A temporary request failure offers Retry save. Check the visible error before closing a tab.

Viewport-only saves previously incremented the workflow revision, which could mark unchanged run evidence stale and cause avoidable conflicts between views. The viewport endpoint now updates only the viewport at the expected revision without advancing the execution revision. A stale viewport write is still rejected. Content and provider edits retain revision checks. Concurrent viewport updates at the same revision use the last accepted position. Workflow definitions and exports retain their existing viewport field. The owner screenshot's specific failure remains unconfirmed.

Pending viewport saves also leave current run results marked current. Pending content changes still mark them historical.

## Navigation measurements

The reproducible [benchmark](../scripts/benchmark-graph-navigation.mjs) opens a fresh Brain Gym v3 copy in headless Chrome at 1440 × 900. It performs four pan and wheel-zoom gestures per trial and records animation-frame intervals across three trials. Run it against separate isolated baseline and current local builds with `node scripts/benchmark-graph-navigation.mjs http://127.0.0.1:PORT`.

On macOS with Node 24.24.0, baseline mean intervals were 16.88, 16.67 and 16.79 ms, with 95th percentiles of 16.8, 16.7 and 16.8 ms. The navigation build before the final monitor-label correction measured 17.13, 16.90 and 16.79 ms, with 95th percentiles of 16.8, 16.7 and 16.8 ms. The largest observed interval was 49.9 ms before and 50.0 ms after. These short headless trials show similar navigation frame pacing. They do not measure physical trackpad behavior or streaming throughput. Streaming and execution-state behavior are covered separately by browser tests.

## Future hierarchical subgraphs

A future design could collapse a visual region into a presentation summary while exposing its external connections. Computational reuse needs a separate versioned contract for typed inputs and outputs, explicit boundaries, validation, provenance, execution budgets and nested inspection. The component registry would dispatch a reviewed subgraph implementation and the portable workflow format would need an explicit versioning and migration policy. Feedback scopes would need defined nesting and state ownership. Current frames have no ports or execution authority. No reusable or nested execution is implemented here.

## Limits

The graph remains an explicit flat React Flow graph. Long cross-region wires can cross. Fit View can reach 10% zoom and very large circuits still require region navigation. The optional overview occupies a small canvas corner. Follow uses the observed run state and can lag a streaming event while the run snapshot refreshes. There is no automatic rearrangement of user workflows. Physical trackpad behavior and live provider quality require owner review.

## Review evidence

The [acceptance guide](ACCEPTANCE.md#c003102-graph-readability) lists manual checks. Screenshots in [the evidence directory](images/c003102/) use deterministic loopback fixtures. No live model calls were made. To regenerate after building, run `CAPTURE_C003102=1 npm run test:e2e -- tests/e2e/graph-navigation.spec.ts` with Node 24 and Chrome or Playwright Chromium.

The evidence includes [before](images/c003102/before.png), [overview](images/c003102/overview.png), [group focus](images/c003102/group-focus.png), [active inference](images/c003102/active-inference.png), [human waiting](images/c003102/waiting-human.png), [dock focus](images/c003102/dock-focused.png), [failure navigation](images/c003102/failed-navigation.png), [Genesis monitoring](images/c003102/genesis-monitor.png), and [Department result navigation](images/c003102/department-result.png). The directory also includes six zoom levels. The original before image was captured from the baseline build and is retained separately from the regeneration test.

The [follow browser test](../tests/e2e/follow-loop.spec.ts) exercises a second human interaction in a loop and verifies that following stops on termination. It also checks reduced-motion navigation and delayed viewport saves.
