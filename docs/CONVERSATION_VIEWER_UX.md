# Conversation Viewer UX

Use the expand button beside Send to enlarge the prompt field. Collapse it to return to the compact field with the draft intact.

Conventional chat uses a reading surface with cyan and violet accents. The editor sidebar remains available. Back to graph returns to the current pipeline. Open Chats from the graph to choose a conversation again.

The message menu provides copy, expansion, editing, regeneration, branching, return and context exclusion where the action is available. Transfer context opens the existing review. Stop cancels the active run. A follow-up starts a new turn through the existing execution path.

Context starts closed. Its indicator sits to the right of the prompt field when space permits and moves below it in narrow layouts. It opens the right panel. Select Knowledge to choose sources. Next provider request shows the local preview. Actual provider request shows the recorded request when available and requires a separate reveal for private content. Model, elapsed time and observed throughput appear under responses when evidence exists. Expand the metadata for details.

## Acceptance

1. Open a long conversation and read Markdown, lists and code.
2. Send a message and observe the response stream. Open the message menu and inspect available actions.
3. Open Context, select Knowledge and inspect the next request and recorded request.
4. Return to the graph and reopen the conversation.
5. Narrow the window and check reading, composer and context drawer.

Run npm run check and npm run build on Node 24. Run CAPTURE_CONVERSATION_UX=1 npm run test:e2e -- tests/e2e/conversation-viewer-ux.spec.ts --workers=1 for local full-screen captures. The test uses a fictional YouTube production discussion and a loopback provider. Captures stay in ignored local data.

## Verification

The Node 24 check passed 164 tests, lint and type checking. Production build passed with the existing large-chunk warning. Focused browser tests covered the long conversation, streaming, context, graph navigation, narrow layout, stop, continuation, editing and branching. The full browser suite was not run.

Conversation storage and execution remain unchanged. Other programmable conversation layouts retain their existing presentation.
