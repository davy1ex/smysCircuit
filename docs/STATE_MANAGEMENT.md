# State ownership

| State | Owner and lifecycle |
|---|---|
| Definition | SQLite workflow ID, revision and portable definition. |
| Workspace | pages/workbench/workspace.tsx owns open IDs, active tab, library, global run indicator and shared clipboard. |
| Editor | One mounted Bench and useWorkflowPersistence instance per open workflow. Graph, local bindings, selection, viewport, panels and save state stay with that instance while hidden. |
| Autosave | A 600 ms debounce and serialized revisioned PUTs per editor. The save loop captures a version and sends another request if edits arrived during the previous save. |
| Save failure | Local edits remain in memory. Retry handles ordinary failures. Conflicts offer explicit keep-local or reload. Closing a tab flushes and blocks on failure. |
| Viewport | User pan, zoom and canvas controls update the document viewport and save through the same revision protocol. Initial fit is presentation-only. |
| Execution | Server owns one active run and immutable snapshots. Each editor subscribes to its selected run; workflow history and pins are loaded by workflow ID. Workspace polls active ownership independently. |
| Observation | Run-scoped SSE updates the execution reducer, partial outputs and console. Selecting history never changes the active run. Stop targets only the active run belonging to the current workflow. |
| Browser preferences | localStorage key thinking-circuits.workspace.v1 stores open workflow IDs, order and active ID. Definitions and viewports live in SQLite. Selection, panels, clipboard and unsaved drafts are not persisted locally. |

```mermaid
stateDiagram-v2
  Saved --> Pending: edit
  Pending --> Saving: debounce or flush
  Saving --> Saved: captured version current
  Saving --> Pending: newer edits
  Saving --> Failed: request error
  Saving --> Conflict: stale revision
  Failed --> Saving: retry
  Conflict --> Saved: reload or keep local and save
```

Switching changes visibility and input ownership while retaining editor instances and their save loops. A save response updates only its editor's record and the matching workspace list entry. Run flushes the latest graph before planning. Closing an editor flushes first and leaves the server execution intact. A reopened document loads its own history and pins.

Multiple browser windows use revision conflicts without collaborative merging. Unsaved drafts are lost on a crash. Browser storage can be unavailable or cleared. Mounted editors and their selected-run subscriptions consume resources as tab count grows. Server restart interrupts active work without replay.

## C003 waiting ownership

The server owns pending interactions and their continuation. Browser tabs only display them. A waiting run occupies the global slot and remains available through workflow history after closing a tab or restarting the server. Editing the definition does not change the run snapshot.

## C003.5 presentation state

The existing workspace localStorage entry stores mode preferences keyed by workflow ID. Each mounted Bench retains its canvas viewport, selected run, subscriptions and save loop. Exposure settings and edits to input fields use the workflow revision protocol. Human answer and review drafts live in the mounted Bench and are shared between the two views. Drafts are lost on reload or tab close. Submitted actions remain durable on the server. Switching views does not submit drafts or mutate a run snapshot.

## C003.5.1 dock preferences

Workspace localStorage stores dock visibility, width, maximization and interaction mode by workflow ID. Existing Operator Mode preferences migrate to an open split dock. Selection and viewport remain owned by the mounted editor. Human drafts stay in the shared Bench draft provider across selection and mode changes. Reload and tab closure discard unsent drafts. Exposure edits still use revisioned workflow persistence.

## C003.6 frames

Frame edits use the same revisioned autosave path as node edits. The mounted editor owns selection, temporary drag positions and measured bounds. The workflow document owns frame metadata and membership. Run records retain the starting membership independently of subsequent edits. Clipboard fragments are transient and remap identities on paste.

## C003.6 dock result selection

Dock visibility, width, maximization, tab, Follow Run and selected result ID are workspace preferences keyed by workflow ID. Run selection belongs to each mounted editor. Browsing an older run subscribes to its read-only evidence and leaves the active execution untouched. Active human requests are observed independently of the selected history. Run updates preserve history order. Current configuration remains in revisioned workflow persistence, and run evidence remains in the server's snapshots and artifacts.

## Monitor preferences

The workspace stores each workflow’s monitor preference in browser storage. The mounted editor retains its graph, pending autosave, selected run, viewport and dock state through mode changes. Runtime state continues to come from the existing run subscription.

## C003.8 result selection

Node Focus keeps its selected run locally until the operator changes it or enables Follow latest. The editor subscribes to the active workflow run independently of the selected historical snapshot. Comparison selectors reference run and node identities. Opening historical configuration reads the stored run snapshot on demand. Closing the workspace discards its local focus selection.

## C003.10

Node Focus and Results inspect the existing run's individual attempts. The execution view resets member statuses on observed loop iteration events. Loop frame metadata is portable, while progress derives from the run. Group Frames continue to count unique graph components.

## Binding edits during a wait

Workflow-local provider bindings can be edited while a run is waiting or executing. The active run uses its frozen binding and provider snapshot. A subsequent run resolves the new bindings. Provider profile changes remain locked while execution is active, and workflow revision conflicts still require explicit recovery.

## C006.3 application preferences

The revisioned SQLite settings record owns registered application defaults. Workflow budgets and node values remain in portable definitions. The executor captures effective defaults at run start and retains them across human continuation. Browser workspace state keeps its existing localStorage keys. See [Settings](SETTINGS.md).
