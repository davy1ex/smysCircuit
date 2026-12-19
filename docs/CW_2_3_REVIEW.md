# CW.2.3 Workspace UX and Conversation Lifecycle

## Usage

The left navigator groups pipelines under projects. Use the plus button to create a project, and the pipeline menu to move or rename a pipeline, open its graph, or create a chat when the graph supports conventional chat. Unassigned pipelines remain accessible. Search filters the hierarchy. Group arrows collapse projects, pipelines and branches. The Archive tab shows archived conversations.

Conversation menus offer Rename, Archive, Restore and Delete. Archive retains history. Restore enables new turns again. Delete previews the conversation and all descendant branches, with counts of runs, events, artifacts and interactions. Confirmation removes those conversations and their owned execution data. Active turns and runs referenced by workflow pins prevent deletion. Shared pipelines remain. Deleted source identifiers retain a name tombstone for provenance, and copied messages remain in independent conversations.

Open a graph from the pipeline menu to edit it or use History in the editor rail. Close the chat surface to return to its graph. Context opens on demand. Response metadata expands when selected. A provider-reported model name is preferred. When unavailable the configured model is labeled as such. Throughput appears only with provider output tokens and a measured streaming interval. Elapsed time is shown when available. Copied branch responses retain their original evidence. Edited transfers and summaries omit original response metrics.

## Presentation

Conversation Viewer accepts committed conversation state. Timeline arranges messages chronologically. Participants groups each round by model participant. Both use the same state and neither invokes a provider. The property editor describes each choice and provides a compact preview of the layouts. Other graph components retain their existing renderers.

## Verification and manual acceptance

Run with Node 24 using `npm run build` and `npm start`. Open the local URL printed by the server. Create a project and move a pipeline to it. Create a chat, send a message through a configured trusted provider, and branch from a response. Rename and archive the parent, open Archive, restore it, then restart. Review the deletion preview before confirming. Verify the shared pipeline remains and an active turn blocks deletion. Inspect response details and the graph's Presentation field. Test a narrow window and keyboard navigation.

Automated tests use temporary SQLite directories and loopback fixtures. `workspace-lifecycle.test.ts` covers restart, archive, restore, branch deletion, stale confirmation and active turns. `workspace-model-attribution.test.ts` exercises two configured models in a MultiChat pipeline. `workspace-cw23.spec.ts` exercises the browser with a fictional YouTube script discussion. Set `CAPTURE_CW23=1` for local full-window captures in `.data/cw23/`. No live inference was used.

## Limits

Projects organize pipelines locally and are excluded from portable workflow definitions. Conventional chat creation retains its existing topology restrictions. MultiChat remains available through the graph editor. Configured model IDs are shown when a provider omits its reported model. Streaming throughput is client-observed and includes transport delays. SQLite byte totals below measure UTF-8 JSON bodies, excluding indexes, row overhead and WAL.

## Local SQLite observation

Read-only inspection of the local database. No cleanup was performed.

Database file: 14356480 bytes. Logical pages: 14389248 bytes.

### events

| Type | Count | Bytes |
|---|---:|---:|
| response.delta | 16716 | 1994831 |
| inputs.resolved | 490 | 1308829 |
| artifact.committed | 467 | 1250662 |
| request.sent | 83 | 367307 |
| node.terminal | 489 | 89444 |
| node.started | 490 | 75999 |
| inference.measured | 26 | 10974 |
| loop.iteration | 31 | 8742 |
| response.first-content | 74 | 7766 |
| run.terminal | 49 | 5737 |
| human.requested | 33 | 5485 |
| human.submitted | 27 | 4001 |
| human.response | 27 | 3974 |
| run.resumed | 27 | 3893 |
| run.started | 49 | 3528 |
| run.queued | 49 | 3479 |
| loop.terminal | 7 | 968 |
| human.cancelled | 6 | 892 |
| Total | 19140 | 5146511 |

### artifacts

| Type | Count | Bytes |
|---|---:|---:|
| text | 215 | 481003 |
| core.structured-json@1.0.0 | 235 | 473835 |
| context | 17 | 145222 |
| messages | 27 | 23950 |
| core.boolean@1.0.0 | 48 | 19272 |
| core.number@1.0.0 | 40 | 13490 |
| model-ref | 21 | 5565 |
| core.sampling-config@1.0.0 | 6 | 1784 |
| Total | 609 | 1164121 |

## Verification results

- Node 24 `npm run check` passed lint, typecheck and 164 tests.
- `npm run build` passed. Vite reported a large bundle warning.
- Production Playwright checks passed the CW.2.3 scenario and the nine chat and separation scenarios in focused runs. An earlier combined run exposed toolbar overlap at reduced canvas width. The controls now wrap and the affected scenarios passed on rerun.
- Local captures show the complete desktop and 900 × 650 windows using a fictional discussion and a loopback provider. They remain in the ignored `.data/cw23/` directory.
- SQLite inspection was read-only. No live model calls or automatic data cleanup were performed.
