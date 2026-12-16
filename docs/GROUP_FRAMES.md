# Group Frames

Group Frames organize the canvas into visual sections. They have no ports, outputs, execution attempts or provider capabilities. Nodes keep their original coordinates, configuration and connections. Moving a frame moves its explicit members by the same offset.

## Editing

1. Shift-click or Cmd/Ctrl-click multiple nodes, then choose **Group Selection**. Cmd/Ctrl+G also groups the selection. Nodes already in a frame must be removed or moved first.
2. Add an empty **Group Frame** from Components or the canvas creation menu. Select its header to see its actions. **Group settings** edits its title, description, color, fill opacity and dimensions.
3. Select nodes and use **Move to group** to assign them to a frame. The operation removes previous membership. **Remove from group** leaves the nodes in place. Dragging a node across a border never changes membership.
4. Drag the frame header to move its members. Drag individual node headers independently. Resize a selected frame using its handles. Resizing changes the frame only and can leave members outside it. **Fit to Contents** encloses the current members with padding.
5. **Ungroup** and deleting a selected frame remove the frame alone. Deleting a node removes its membership and incident wires.

Use the header for selection and dragging. The frame interior leaves nodes, wires and canvas gestures accessible. Frame titles use bounded zoom-aware sizing. At very low zoom titles can truncate. Zoom in to read them.

## Clipboard

Copy a selected frame to include all its members and internal wires, including disabled wires. Duplicate group uses the same fragment mechanism. Copy and paste work across workflow tabs. New identities are allocated for frames, nodes, wires and context documents. External wires are omitted. Cross-workflow provider references become unbound local declarations. Copying individual nodes omits frame membership. Text controls retain native clipboard behavior. Clipboard fragments contain embedded configuration text, so review it before sharing.

## Portable format

Version 1 accepts an optional `groups` array. Existing definitions without it remain valid. Group IDs must be unique and distinct from node IDs. Every member must exist and may appear in at most one frame. Colors are cyan, violet, amber, red or green. Opacity ranges from 0.02 to 0.25. Positions and dimensions must be finite. Width ranges from 160 to 20000 and height from 100 to 20000.

A serialized frame from [Intellectual Department](../examples/workflows/09-intellectual-department.json) is shown below.

```json
{
  "id": "independent-frame",
  "title": "Независимая экспертиза",
  "color": "amber",
  "opacity": 0.06,
  "position": {"x": 1124, "y": 948},
  "size": {"width": 872, "height": 468},
  "members": ["analyst", "reviewer"]
}
```

The [shared schema](../packages/contracts/src/index.ts) and [graph validation](../apps/server/src/modules/workflows/domain/graph.ts) define the contract. The [JSON schema](../spec/workflow.schema.json) describes the portable shape. Validate complete definitions with `validateGraph(graph, createRegistry(), true)` using the source imports shown in [Workflow authoring](WORKFLOW_AUTHORING.md). The [department generator](../scripts/generate-intellectual-department.mjs) provides a reproducible example. Run it from the repository root to regenerate its JSON.

Autosave, duplication, import and export use the existing workflow document. Workspace recovery reloads the saved revision. Local pins, provider mappings and execution history remain separate.

## Runtime evidence

The server copies frame metadata into the immutable run record at start. The UI matches the displayed frame ID against that snapshot and counts only attempts scheduled in the displayed run. Current visual membership may differ from the run's membership. Editing a frame does not rewrite prior evidence. Runs predating frames show no group summary. Running, waiting, failed and cancelled or interrupted states are derived from attempt and run status. The Operator Dock uses the existing node selection and run state.

## Limits

Frames have one membership level. Nested frames, collapsing, reusable subgraphs and explicit subworkflow contracts remain future work. There is no group execution, group scheduling or group context. Frame geometry can overlap, and moving members independently can leave them outside the frame until Fit to Contents is used.

Future designs may add collapsible and nested frames, reusable subgraphs, extraction into a subworkflow with explicit input and output contracts, and community-distributed modules. These require separate approval and are outside C003.6.
