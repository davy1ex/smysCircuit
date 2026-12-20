# Conversation navigation

Open a conventional conversation pipeline and choose **Conversations** in the viewer. The left panel lists conversations belonging to the current pipeline. Select a name to open it, use the arrows to fold branches, or search by name. Search reveals matching ancestors. **New conversation** creates an independent root on the same pipeline without starting inference.

The panel and folded branches are saved in browser storage per pipeline. Selecting a conversation reveals its ancestors. On narrow screens the panel overlays the reading surface. The platform library and graph editor remain available through the existing controls.

Branching creates a new conversation with a short name. Existing names remain unchanged. Right-click a conversation in the tree or use its **…** button and choose **Rename conversation**. The keyboard shortcut Shift+F10 also opens the menu. Rename the open chat through **Rename chat**. Open **Conversation menu** on a branch and choose **Go to source message** to open and highlight the parent message in its recorded run. **Discuss alongside** still opens a right-hand Side Chat. Returning reviewed text and transferring context use the existing controls.

Conversation switching leaves other runs running. To delete a conversation, use its action menu in the pipeline library. The confirmation lists the affected descendants and their count. Closing the confirmation leaves the tree intact. Active runs and pinned evidence can prevent deletion.

## Contract and extension limits

The shared tree consumes `GET /api/workspace/navigation`. Ownership uses `workflowId`, nesting uses `parentId`, and selection uses conversation ID. The source jump uses the stored parent run and event IDs. The navigator is presentation only and uses the existing chat creation and execution lifecycle. Generic viewers and non-chat pipelines retain their existing behavior. Multiple independent streams within a custom graph are outside the conventional chat contract.

## Acceptance

1. Open a conversation pipeline and create A, then branch B from A and C from B. Check the selected row and ancestor expansion.
2. Fold A, search for C, clear the search and use the conversation menu to jump to B's source message. Switch to A.
3. Open a passage with **Discuss alongside**. Verify the right panel and close it. Check the model selector and context transfer.
4. Start a response, switch conversations and verify the response completes in its original conversation.
5. Fold the tree, restart the application and reload the browser. Check the selected conversation and fold state. Review the deletion count for A and cancel.
6. Narrow the window and open the navigator over the conversation. Return to the graph and verify Run/Stop on a non-chat pipeline.

The production browser scenario is `tests/e2e/conversation-navigation.spec.ts`. It uses a temporary database and a loopback streaming fixture. Existing chat branching and transfer tests cover the related flows. No external inference is needed. Browser storage is local to the browser and can be cleared independently of SQLite.
