# Platform workspace

The graph editor and execution controls share the workspace. The vertical sidebar opens Workflows, Templates, Nodes, Prompts, Knowledge, Models, History, Operator and Settings. Collapse it to icons with the sidebar control. The header button hides or restores it. The preference is local to the browser.

## Navigation

Workflows opens the pipeline library. Projects filter the library, and Archive shows archived conversations within their pipelines. Open a graph from its card or expand Conversations to open a conversation. Graph pipelines without a conventional chat remain available for editing and execution. The Chats action appears on compatible graphs and lists conversations for that pipeline only.

Opening a graph or conversation leaves stored definitions and run evidence intact. The library stays open until the requested workspace is available. Sidebar visibility and library navigation do not start execution.

Search matches pipeline names, saved card descriptions and conversation names without regard to case. A matching pipeline name or description leaves its conversations available when expanded. Project, favorite and archive filters still apply. In a card's Actions menu, Escape closes the menu and returns focus to its summary. Escape again closes the library. Dialogs handle Escape while open.

## Execution actions

| Action | Behavior |
|---|---|
| Run | Plans and starts the current workflow using the existing executor and authorization checks. |
| Stop | Cancels the active run. Committed artifacts remain, and an unfinished response is partial evidence. |
| Send after Stop | Starts a new chat turn with the selected conversation history. Stopped partial output is excluded unless explicitly included. |
| Human Interlock action | Resolves the pending durable request once and resumes the captured run when the action permits it. |
| Retry or regenerate | Starts a new run using the selected conversation prefix. Previous runs remain in history. |
| Back to graph or Close chat | Changes the view. A running server execution is unaffected. |
| Branch from here | Creates a conversation with the selected message prefix. |
| Transfer context | Opens review of selected messages or an editable local summary. |
| Return to parent | Adds the reviewed result after confirmation. |

Human waiting and provider deadlines retain their existing semantics. Restart restores pending human interactions. Interrupted active work is not automatically replayed.

## Manual acceptance

1. Open Workflows, filter by project and inspect a graph pipeline and a conversation pipeline.
2. Open a graph. Collapse, hide and restore the sidebar. Open History and select a recorded run.
3. Open a conversation from its pipeline. Stop a streaming response, send a follow-up, branch and return to the graph.
4. Run a graph without chat blocks. Open its output and inspect the recorded result.
5. Archive and restore a conversation. Reload and verify the graph, conversation and history remain available.
6. Edit a pipeline description, search for a distinctive phrase from it, and verify the card remains visible. Search for a conversation name and check the matching branch. Apply a project or favorite filter.
7. Open Actions with the keyboard, focus an action and press Escape. Verify focus returns to Actions and the library stays open. Open Edit details, press Escape and verify only the dialog closes. Open the menu with the mouse and click outside to dismiss it.
8. At 1280 × 800 and 1440 × 900, verify Context sits beside the message input when the composer has room. Open a side chat and shrink the window. At narrow widths the side chat fills the area beside the navigation rail. Close it to return to the main chat. Verify Context remains reachable below the input without horizontal scrolling.

## Verification and limits

Run npm run check and npm run build on Node 24. Run CAPTURE_PLATFORM_WORKSPACE=1 npm run test:e2e -- tests/e2e/platform-workspace.spec.ts --workers=1 for local visual evidence. The browser test uses an isolated database and loopback provider. Captures remain in the ignored .data directory.

Projects organize pipelines. Archive currently applies to conversations. The chat surface requires the supported conventional graph topology. No external inference is needed for navigation or testing.

## Verification results

On Node 24, npm run check passed lint, type checking and 164 tests. npm run build passed with the existing large-chunk warning. Seven focused production browser scenarios passed, covering navigation, archive, chat branching, stop, continuation and restart. The capture scenario also verified sidebar collapse, hide and restore. The full browser suite was not run.
