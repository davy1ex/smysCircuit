# Chat context and model settings follow-up

## Scope

Restore visible context during ordinary chat, make saved model settings and defaults understandable, and support editing or regenerating from a message. Keep provider calls explicit and local in automated verification. Full branching and artifact work remain outside this follow-up.

## Using the controls

Open Chats and select a conversation. On a wide screen the Context panel appears on the right. Use the Context button to show or hide it on smaller screens. The meter estimates the next request while typing. Its categories, response reserve and available space use the configured window. An unknown window remains unknown. Expand the message and Knowledge sections to inspect or change sources.

Open Models and select a profile. Its saved Context window tokens value appears under Advanced. Save profile after changing it. Set as default and Clear default control the application default. An explicit chat or workflow binding takes precedence. The Chat model selector in Context can switch the binding or return to Application default.

Provider input usage is available only when the server reports it. OpenAI streaming requests ask for usage automatically. For other compatible servers, enable Request streaming token usage in Advanced if the server supports `stream_options`. A provider may still omit usage. Local estimates remain available independently.

Open the message menu and choose Edit message on a human message or Regenerate response on an assistant message. Review the draft and send the edit or regeneration. The new run uses the history before the selected human message. Later messages remain in the previous run. Cancel edit restores the earlier draft. Retry last message remains available after an unanswered failed turn.

## Implementation and limits

The [provider adapter](../apps/server/src/modules/providers/infrastructure/provider.ts) stores the window and optional streaming usage preference in the existing profile. The [context panel](../apps/web/src/features/node-focus/chat-context-panel.tsx) uses C007.2.1 estimates. The [continuation service](../apps/server/src/modules/execution/application/conversation-continuation.ts) validates the edited event and creates a new run from its prefix. Previously recorded runs remain unchanged.

The estimate uses the local model-independent counter. Provider framing and tokenization can differ. The panel does not claim that a server supports usage reporting. Editing creates a new continuation and leaves the prior run in History. There is no branch browser in this slice.

## Verification

Run `npm run check`, `npm run build`, then `CAPTURE_CHAT_FOLLOWUP=1 npm run test:e2e -- tests/e2e/chat-context-controls-followup.spec.ts --workers=1`. The browser test uses a loopback fixture and optionally writes local captures to `.data/cwfix/`. Check the fixture request after editing and regeneration for the selected prefix. No external inference is needed.

The isolated checkpoint passed an offline clean install, 157 deterministic tests, lint, type checking and the production build. Five focused production browser scenarios cover model settings, context visibility, stop and continuation, edits, regeneration and recovery. The working tree passed 159 deterministic tests. The build retains the existing large-chunk warning.

## Responsive context panel

The panel occupies a flexible column beside the conversation on wide screens. Below 1000 CSS pixels it opens as a right-hand drawer. Long model names and request details stay within the panel width. Expanded content can scroll vertically when the window is short, with the close control kept visible.

Run `CAPTURE_CHAT_RESPONSIVE=1 npm run test:e2e -- tests/e2e/chat-context-responsive.spec.ts --workers=1` after building to check desktop and narrow viewport layouts with a long model name.

## Reasoning when stopping

When Stop is pressed, the current chat view keeps the reasoning already received from the provider, including when no response text has arrived. An open Reasoning section stays open. The stopped response remains excluded from the next request unless its response text is explicitly included. Reasoning stays transient and is never included in the request or saved in run history. Starting another turn or reloading can remove the transient display.

Run `npm run test:e2e -- tests/e2e/chat-stop-reasoning.spec.ts --workers=1` after building to check stopping during reasoning and during response streaming, continuation and restart with a local fixture.
