# CW.2 — Chat Branching & Context Transfer

**Implemented for owner acceptance.** Chat Workspace uses the existing conventional chat executor, provider settings, durable runs and SQLite. No voice, web search or artifact management was added. No external inference was performed.

## Use

Open **Chats** and select a conversation. Open a message menu and choose **Branch from here**. The new chat contains the prefix through that message. Its header shows the parent and message number. **Open parent chat** returns to the original. Each chat can continue independently.

Choose **Transfer context** to select several messages. Edit the selected text before creating the new chat. **Prepare Markdown summary** creates a local extractive draft from the selected messages. Edit the draft and optionally include the selected originals. The default transfers the approved summary alone. This preparation works without a configured model and makes no inference call.

In a branch, open a message menu and choose **Return to parent**. Review the text and choose **Confirm and add to parent**. The result appears in the parent and is available to its next request. Cancel leaves the parent unchanged. Source buttons open the originating chat.

## Storage and privacy

Chat workflows and provider bindings remain separate from local message copies and provenance. SQLite migration 16 stores the branch seed, source references and confirmed returns. A returned message is attached to the parent turn at confirmation and enters the next continuation. Historical runs remain immutable. The local copies survive source deletion and restart. Portable workflow definitions contain no transferred messages or provenance.

Private source state remains private in the execution snapshot. The existing plan-bound authorization is required for a remote destination. Selecting a source does not authorize an external transfer. Provider reasoning is transient and cannot be transferred. References identify the source chat, recorded run when available and message. A source may become unavailable if it is deleted.

The local summary is extractive and can omit nuance. Review and edit it before transfer. It does not generate an abstractive model summary. Conversation and request size limits still apply. The branch copies the current chat definition and local provider binding, with the selected history held separately.

## Manual acceptance

1. Open a chat with at least two completed turns. Branch from the first response. Check that later messages are absent and open the parent to confirm it is unchanged.
2. Continue the branch. Return a selected result, cancel once, then review and confirm. Check the parent contains only the approved result and that its next context preview includes it.
3. Transfer two messages into a new chat. Edit one, prepare a Markdown summary, edit it and create the chat with original messages unchecked. Inspect **Context** before sending.
4. Exercise Stop during streaming, Edit message, Regenerate response and Context exclusion. Restart using the same data directory and reopen both chats. Check the lineage and transferred material.
5. For private material, inspect the existing transfer authorization before any remote request. Use a local fixture for verification.

## Verification and local evidence

Run with Node 24, then `npm run build` and `CAPTURE_CW2=1 npm run test:e2e -- tests/e2e/chat-branching.spec.ts --workers=1`. Run `CAPTURE_CW2_TRACE=1 node --import tsx --test tests/integration/chat-branching.test.ts` for the request assertions and restart test. Both use loopback fixtures.

Local screenshots and fictional request bodies are in `.data/cw2/` on the development machine. They are intentionally excluded from Git. The browser captures show the message menu, branch, return review and summary review. The JSON traces contain actual fixture request bodies. See [Status](STATUS.md) for final commands and results.
