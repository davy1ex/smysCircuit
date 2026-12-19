# Conversation Viewer streaming regression

## Scope

Repair transient provider reasoning delivery and live response presentation for graph-based conversations. Keep the existing scheduler, graph format, persisted conversation history and provider authorization. Presentation remains a choice of timeline or participant columns.

## Verification plan

Use a loopback provider with controlled reasoning and text stages. Verify standard chat, an added explicit memory source, a sequential author/critic/editor graph, repeated node invocations, cancellation at both stages and a provider without reasoning. Assert browser-visible deltas while the provider is still holding the response. Check that reasoning stays ephemeral and cancelled text never becomes a committed artifact. Run the existing checks and production build. No live inference or publishing.

## Cause and event path

The provider adapter in `apps/server/src/modules/providers/infrastructure/provider.ts` reads OpenAI-compatible SSE `delta.content`, `delta.reasoning_content` and `delta.reasoning`. It forwards content through `onDelta` and reasoning through `onReasoning`. Non-streaming responses and providers that omit reasoning cannot supply live reasoning.

Previously `apps/server/src/modules/execution/application/engine.ts` discarded reasoning unless `baseChatSnapshot` and `isConventionalChat` matched. Adding a memory node or using multiple model participants broke that condition. A single reasoning slot also lost earlier invocation identity.

The engine now keeps bounded, ephemeral reasoning per run and attempt. `apps/server/src/app/server.ts` sends changed values as `transient-reasoning` SSE events. Content continues through `response.delta` events and the run's uncommitted `attempt.partial`. `apps/web/src/pages/workbench/editor.tsx` receives reasoning by attempt ID and refreshes the run on execution events.

The Viewer previously compared a conversation turn with a loop iteration in `apps/web/src/entities/conversation/projection.ts`. These can differ, especially when starting from existing conversation state. The projection now resolves the turn from the participant's projected state and associates the live attempt with its node. Both timeline and participant columns use the same stream. The recorded event's invocation ID selects its reasoning. Graphs without a participant mapping still show the live invocation by node label.

## Stop and history

Stop aborts the provider request and prevents late deltas or partial output from being committed. A stopped partial remains explicitly uncommitted. Reasoning is available in the expandable Reasoning section while retained in the current server process. It is never written to SQLite, passed to the next model, or restored after a server restart. Private stream content remains behind the existing reveal control. Completed text and conversation history retain their existing persistence rules.

## Verification

`tests/fixtures/gated-stream.ts` holds each provider call open until the test releases the next stage. `tests/e2e/conversation-streaming.spec.ts` observes reasoning and text in the production browser before releasing completion. It covers standard chat, explicit memory, the author/critic/editor chain, repeated calls with turns 6 and 7 versus iterations 1 and 2, Stop during reasoning and text, and a provider without reasoning.

The pre-fix production build failed the chain scenario because no reasoning section appeared. An isolated build of the original revision also failed the participant-column test with reasoning disabled and turn 6 at iteration 1. The fixed build passed the initial seven scenarios. See the verification record below for the final command results.

## Manual review

Run `npm run build` and `npm start` with a configured provider that actually streams. Open a conversation workflow, run it and expand Reasoning while a model is generating. Watch the response grow in either presentation. Stop during a call, inspect the uncommitted result and reopen the run history. The provider may omit reasoning entirely.

## Verification record

| Scenario | Result |
|---|---|
| Standard chat | PASS. Reasoning and successive text fragments appeared before completion. |
| Explicit memory block | PASS. The extra source did not disable streaming. |
| Author → Critic → Editor | PASS. Each invocation displayed its own reasoning and text in columns and in the timeline. |
| Repeated node | PASS. Turns 6 and 7 displayed calls from iterations 1 and 2 in the correct columns. |
| Stop during reasoning | PASS. Provider connection closed and no output was committed. |
| Stop during answer | PASS. Partial text remained uncommitted and no downstream call started. |
| No reasoning | PASS. Text streamed without a Reasoning section. |
| Existing privacy and Stop tests | PASS. Private disclosure and stopped-chat history checks passed. |

`npm run check` passed lint, typecheck and 164 tests. `npm run build` passed with the existing Vite chunk-size warning. The focused production Playwright run passed 12 tests using loopback fixtures. No external inference was performed.

The separate legacy `conversation-polish.spec.ts` run timed out in template navigation. The Templates rail intercepted the All filter in both the current and original builds. This global navigation issue remains outside this repair.
