# Chat Workspace integration acceptance

## Scope and Git

Both `55b1484` and `bfcf269` were ancestors of the checked-out `main` at the start of this review. The streaming fix follows the branching change directly. No merge or new branch was needed. Existing uncommitted node-property work was preserved.

## Behavior

Branch and Side Chat can copy a committed message prefix while the source is generating. The active request keeps its frozen snapshot. Streaming text and reasoning remain transient and are never copied into a branch. A reviewed return can be stored while the parent is running and becomes available to its next turn. Transfer still requires explicit selection and review. A branch uses the existing conversation and workflow revision.

## Manual acceptance

1. Open a video-structure conversation and send a message.
2. While it generates, choose **Discuss alongside** on an earlier committed message. Inspect **Inherited context** and send a question in the side chat.
3. Expand **Reasoning** while the side response streams. Choose **Return to parent**, edit the result and confirm. Cancel once to verify that the parent stays unchanged.
4. Choose **Transfer context**, select the returned result, and use **Add from another chat** to select a sponsor proposal. Review the fragments and choose the new chat model.
5. Create the chat and send a follow-up. Stop a separate active parent while its side chat is generating and verify the side stream continues.
6. Restart with the same data directory and inspect the histories and source links.

## Verification

Run with Node 24. The production browser walkthrough uses isolated SQLite and a loopback streaming fixture. It checks actual request bodies, selected model identity, exclusion of unselected messages and reasoning, independent Stop behavior, unchanged workflow count and restart. The five earlier failures were reproduced on `55b1484` and passed after updating their test navigation and cleanup path.

| Gate | Result |
| --- | --- |
| Original five failures on `55b1484` | Reproduced three missing workflow selectors, a binding-test timeout and the subsequent BUSY failure. |
| Corrected five browser tests | 5 passed. The binding test now cancels and waits for its run during cleanup. |
| Combined walkthrough and independent Stop | 2 passed on the isolated proposed checkpoint. |
| `npm run check` | Passed lint, type checking and 164 tests in the working tree. The isolated checkpoint passed 162 tests. |
| `npm run build` | Passed in both trees with the existing Vite chunk-size warning. |
| Full production browser comparison | 158 tests across four isolated copies. Current tree 45 passed, 112 failed and 1 skipped. Original `55b1484` with the same test files 37 passed, 120 failed and 1 skipped. Eight previously failing cases passed, and no previously passing case failed. |

The full comparison used separate SQLite directories and loopback ports, a 15-second default timeout and capped numeric per-test timeouts in the temporary copies where applied. Tests already loaded retained their original limits. The remaining 112 failures also occurred on the original commit under this comparison. Many refer to obsolete workflow tabs, library controls and older editor surfaces. The full suite remains failing and requires separate test maintenance. The final focused checks were rerun with the original timeouts after the walkthrough and cleanup updates.

No live or external inference, push or release was performed.
