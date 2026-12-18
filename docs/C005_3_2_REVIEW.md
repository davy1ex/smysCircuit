# C005.3.2 — Right Panel UX

## Interaction audit

The canvas, Inspector, Results and Node Focus already share the editor graph and run data. The previous Inspect view retained six tabs even when no object was selected. A selected wire had actions in the canvas menu and no dedicated inspector. Opening an example could open the operator panel before selection. The Operate view also repeated Run and Stop.

## Current behavior

- An idle canvas starts with the panel closed. Selecting a node, group or wire opens Inspect. Clicking another object, including a node's inline editor, updates the panel immediately, even after using Operate or Results.
- Clearing selection closes Inspect. Explicitly opened Operate and Results remain available until closed or a canvas object is selected.
- A node shows compact settings. Long fields and advanced inference controls are collapsed. Changes use the same graph update path as the canvas.
- Multiple selections show shared actions. A wire shows its endpoints, enabled state and connection actions.
- A failure shows its recorded cause and a route to configuration and evidence. Node Focus contains the detailed recorded inputs, request and diagnostics.
- The panel can be closed or resized by dragging its divider or using the arrow keys. The canvas uses the remaining width. Run and Stop stay in the top bar.
- Operator Mode remains available through the Operator control. Pending human actions remain visible and retain their drafts.

## Removed or relocated

| Previous control | Current route |
|---|---|
| Bottom Inspector toggle | Select an object on the canvas |
| Inspect Settings, Inputs, Execution, Outputs, Raw and Circuit tabs | Compact settings in Inspect, recorded evidence in Node Focus, circuit preview in Workflow actions |
| Repeated Run and Stop in Operate | Global Run bar |
| Automatic panel opening when creating an example | Open Operator explicitly when needed |
| List of all selected objects in Inspect | Selection count and available shared actions |
| Wire actions menu on the canvas | Connection details and actions in Inspect |

Canvas expansion and the existing node action menu remain available. Results retains run and component selection. No execution or provider behavior changes.

## Production review

The focused browser tests exercise selection and deselection, switching from Operate to a selected node, inline and panel editing, width by pointer and keyboard, closing and reopening, wire actions, Node Focus and recorded evidence. The failure and human interaction checks use local fixtures.

Production captures at 1280 × 800 are in [the review directory](images/c00532/). They show [canvas](images/c00532/canvas.png), [model](images/c00532/model.png), [multiple selection](images/c00532/multiple.png), [connection](images/c00532/connection.png), [resized panel](images/c00532/resized.png) and [Operator](images/c00532/operator.png).

## Manual acceptance

1. Build and start the application using the [Quick Start](../README.md#quick-start). Open Hello Intelligence.
2. Select Task, then LLM Inference, then click inside Task's text. Verify the panel follows each selection and both text editors share changes.
3. Expand Sampling parameters. Open Node Focus and return to the canvas.
4. Shift-select another node, then select a wire. Check the shared actions and connection endpoints. Click empty canvas and confirm the panel closes.
5. Drag the divider and use its arrow keys. Close the panel, select a node again, then open Operator explicitly.
6. With an authorized local provider or existing run, inspect a failure and a pending human request. Verify the evidence route and draft preservation. No live inference is required for the preceding steps.

Independent owner acceptance remains pending. C006.1 is outside this slice and the C006 roadmap is unchanged.
