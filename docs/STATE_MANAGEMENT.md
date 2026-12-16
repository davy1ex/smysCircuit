# State ownership

| State | Owner and lifecycle |
|---|---|
| Definition | SQLite workflows.definition and revision. Browser loads one record and edits a clone. |
| Editor | useWorkflowPersistence holds graph and bindings in state and refs. Workbench owns selection, panels and dialogs. React Flow translates gestures. |
| Viewport | Ref in persistence hook. User move-end updates it only when coordinates change; next save includes it in the definition. Initial fit may be presentation-only. |
| Dirty and autosave | Version counters and a 600 ms timer serialize saves. A save captures a clone and expected revision. Changes during the request trigger another save. |
| Save failure | Local graph remains in memory. Retry handles ordinary failures. Revision conflict offers explicit keep-local against latest revision or reload. Before-unload warns while dirty. |
| Execution | Server owns one active run and immutable workflow snapshot. Run and events are persisted locally. Editor edits do not change the snapshot. |
| Streaming | Attempt.partial is an uncommitted server buffer. Browser refreshes run snapshots after events and derives node activity and wire delivery from a run-scoped reducer. |
| Artifacts and pins | Committed outputs are persisted in artifacts and run bodies. Pin table maps workflow/node to run. Pins are explicit, local and survive restart. |
| Staleness | UI compares dirty state and workflow revision with the selected run. Node-only input reuse uses dependency fingerprints. This is not a full freshness calculation. |
| History | Runs endpoint returns the latest 50 for one workflow. The selected run is browser state. Events are fetched through SSE, including on historical selection. |
| Inspector and console | Local React state. Console retains up to 2,000 received events; panel sizes and selection are not persisted. |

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

Source anchors are apps/web/src/features/workflow-persistence/index.ts, pages/workbench/index.tsx and shared/execution-view/index.ts. The save response updates the record, never replaces the live graph. Run flushes before planning. Switching flushes before loading another record.

## Limits and races

The editor has one persistence instance. Multiple browser windows rely on revision conflicts, not collaborative merging. There is no durable local draft after a crash. Save serialization covers edits during an in-flight save, but load has no generation guard for an already pending save. Normal switching flushes first. openRecord fetches history and bindings before its final flush, so another writer can still change the loaded record afterward. The next revision check detects a stale save.

The run subscription closes on selection change and guards asynchronous refresh by subscription liveness and run ID. History selection can replace the displayed active run. Workflow switching is allowed during execution, but Stop and activity then follow the selected workflow/run rather than a global activity panel. Reload fetches the latest run for the first workflow. Switching back can recover persisted run state. Server restart marks queued/running runs interrupted without replay. No tab-scoped state, independent autosave instances or persistent viewport per open tab exist.

C002.3 needs a workflow-keyed workspace store with per-document save coordination, selection, viewport and run subscription ownership. See [readiness](ARCHITECTURE_AUDIT.md#c0023-readiness).
