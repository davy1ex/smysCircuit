# Chat Workspace — Branching and Context Transfer

## Scope and plan

Continue the conversation workspace using existing conversation records, pinned workflow revisions, the sequential executor and provider authorization. Add a side panel, a cross-chat selection list and explicit review. Keep the graph editor and workspace navigation intact. Verify with isolated SQLite and loopback fixtures, including restart and outgoing request bodies. No external inference, artifact management or new execution engine is involved.

## Previous path

The YouTube example has three conversations.

1. In **Video structure**, open a message menu and choose **Branch from here**. The branch opens with the prefix through that message. Continue in the branch to explore an opening.
2. On the branch response, choose **Return to parent**, edit the text and confirm. The parent receives the approved result.
3. Open **Sponsor research** separately and read the integration proposal. The existing transfer flow selects messages from one chat at a time, so combining the opening and sponsor proposal required copying text manually or preparing an intermediate chat.

## Daily use

- Choose **Branch from here** on a message to open an independent chat with its history through that message. Use **Rename chat** to change its name. The model selector beside the composer and **Context** remain available.
- Select a passage in a message, then choose **Discuss alongside** in its menu. Without a selection the whole message is the subject. The right panel opens a branch and shows the subject and inherited history. A selected passage is also placed in the editable message draft. Nothing is sent until you choose **Send**.
- In the side chat, choose **Return to parent** on an assistant response. Edit the result and confirm. Cancel leaves the parent unchanged. **Open as chat** opens the same branch independently. Closing the panel keeps the branch and its history.
- Choose **Transfer context**, select messages in the history and use **Add from another chat** to continue selecting in another conversation. The count includes all selected fragments. Choose **Continue** to review, edit or remove fragments and choose the new chat model.
- **Prepare Markdown summary** creates a local extractive draft. Edit it before creating the chat. The approved summary alone is transferred by default. Select **Include selected original messages too** to include the reviewed fragments. Each copied fragment or summary keeps source links.

The selection list lives in the current workspace session. Reloading discards an unfinished selection. Chat histories, branch relationships, reviewed returns and transferred source references persist in SQLite. Projects organize local pipelines and do not provide separate access-control domains. Existing private sensitivity follows the transferred material conservatively, including summaries. An external destination still requires the existing plan-bound authorization. Choosing a source or model makes no inference call.

## Contract and extension limits

The collection endpoint validates each source chat, run and event before creating a conversation on the destination's pinned workflow revision. The source order is preserved. Provider selection changes only the new conversation's local binding. The ordinary chat turn still uses the existing planning, execution and cancellation paths. Source copies remain available if a source is deleted, although its link may no longer open. The existing conversation size limits apply. The local summary is extractive and may need editing.

## Manual acceptance

1. Open a chat about a video structure. Select a passage and choose **Discuss alongside**. Check the original remains visible and the draft identifies the passage.
2. Select a model, send a question and choose a response. Cancel a return once, then edit and confirm it. Check the parent contains only the approved result.
3. Start **Transfer context**, select the returned result, and add an integration proposal from a second chat. Review both sources, edit a fragment or prepare a summary, and select the new model.
4. Create the chat and inspect **Context** before continuing. Check the next fixture request contains only approved material and the new message. Try Stop, Edit, Regenerate and context exclusion.
5. Rename a branch, open it as a chat and restart with the same data directory. Verify the histories and links. Review keyboard navigation and a narrower window.

## Verification

Run `npm run check` and `npm run build` with Node 24. Run `CAPTURE_CW_TRANSFER=1 npm run test:e2e -- tests/e2e/chat-context-transfer.spec.ts --workers=1` for the production browser walkthrough. Captures and actual fixture requests are written to ignored `.data/cw-transfer/`. The integration test checks source validation, private transfer planning and restart. Owner visual acceptance and physical trackpad behavior remain pending.

## Verification results

| Check | Result |
|---|---|
| Isolated `npm ci --offline --no-audit --no-fund` | Pass, 327 packages. npm warned about esbuild and fsevents install scripts. |
| Working tree `npm run check` | Pass, 164 tests, lint and type checking. |
| Isolated checkpoint `npm run check` | Pass, 162 tests. The working tree includes unrelated pending node-property tests. |
| `npm run build` | Pass in both trees. The existing Vite large-chunk warning remains. |
| Focused Chat Workspace production browser regression | 11 passed. Covers branching, selection, context, Stop, Edit, Regenerate, navigation and restart. |
| Final isolated browser checks | 2 passed for branching and the new cross-chat scenario. |
| Full production browser regression | Stopped after 5 failures, with 143 tests unrun. Three adaptive tests looked for the removed `.workflow-open` selector. A binding test timed out and a subsequent test received BUSY. |
| Older CW.1 browser scenario | Its template helper encountered the sidebar intercepting a gallery click. This scenario remains unverified. |

The browser walkthrough used a fictional video discussion and a loopback provider. The fixture request contains the approved opening and sponsor proposal and excludes the side discussion and unselected messages. The test checks source references, unchanged workflow count, cancellation of return, model selection, and restart. Browser captures were visually inspected and remain under ignored local `.data/cw-transfer/`. No external inference was used.

For local review, use Node 24, run `npm ci`, `npm run build` and `npm start`, then open the local address printed by the server. Open a conventional chat from its pipeline. Configure a trusted provider before sending a message. The automated walkthrough supplies its own loopback fixture and temporary database.
