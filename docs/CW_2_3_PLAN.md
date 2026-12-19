# CW.2.3 Workspace UX and Conversation Lifecycle

## Scope
Reuse the graph editor, conversation records and execution evidence. Add a persistent project and pipeline navigator, conversation lifecycle actions, response evidence and presentation help. Keep project membership local. No inference is authorized by navigation.

## Verification
Use temporary SQLite databases and loopback providers to test lifecycle, restart, branching and multiple model attribution. Check narrow and desktop browser layouts, run the regression checks and production build. Capture local-only workspace evidence and report SQLite storage without cleanup.

## Decisions
Projects organize workflows. Unassigned workflows remain available in the Workspace group. Deleting a conversation requires a preview of its branch descendants and confirmation of the complete affected set. Shared workflows remain intact. Historical source references to deleted conversations resolve to a tombstone.
