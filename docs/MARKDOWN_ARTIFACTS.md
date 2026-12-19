# Markdown artifacts and versioning — CW.3

## Use

In a conventional Conversation Viewer, select a passage and open its message menu, or open the menu for the whole message. Choose **Save as artifact**, review the title and Markdown preview, and save. Use **Artifacts** to browse documents. Open a document to edit it, compare versions, restore an earlier version, or visit its source conversation.

In another conversation, open **Artifacts** and attach a version. **Context** lists the pinned version and offers access to the document and detachment. Open the document and attach a newer version to switch explicitly. The next request includes only the selected versions through this mechanism. A branch inherits the source conversation’s current document pins at branch creation. Selective message transfers start without document pins. Subsequent changes to either conversation’s pins are independent.

Ask the model to revise a section. On the completed response choose **Update existing artifact**, select the document and review the diff. Edit the proposed Markdown and choose **Apply changes**, or discard it. No version is written by generation, stopping, failure or discard. Manual edits also require an explicit save. A stale base produces a conflict. Review the latest content and explicitly use it as the review base before saving. Restoring a version creates a new revision.

## Storage and provenance

The existing local SQLite database is the source of truth. `markdown_artifacts` holds the current revision pointer and sensitivity, and `markdown_versions` holds immutable titles, content, timestamps, optional source references and restoration links. Revision checks and insertion occur in one transaction. `conversation_markdown` holds explicit conversation pins. Execution artifacts, run snapshots and conversation messages remain separate and retain their existing lifecycle. No user filesystem paths are written.

Documents created from ordinary chat messages are normal sensitivity. A private conversation creates a private document. Private content cannot be applied from a private chat to a normal document. Private document context follows the existing private transfer authorization rules. Manually created documents through the API default to private unless explicitly classified. All displayed Markdown uses the shared safe renderer with HTML and remote images disabled.

## Graphs

**Markdown Artifact Version** reads a selected ID and revision and emits text and context. Connect text to **Markdown Viewer** or another text input. A missing version fails planning. **Prepare Markdown Proposal** accepts proposed full text and a target ID and base revision. It produces inert structured data. Open its recorded result in Node Focus and choose **Review Markdown proposal** to edit and apply it through the same revision check. The graph never writes documents automatically.

The portable example [Markdown artifact review](../examples/workflows/markdown-artifact-review.json) contains placeholder IDs. Create a document first, import the example, and replace the artifact IDs and revisions in both nodes. Run it without a model provider. The example passes the existing content as a proposal. Connect another text source to prepare an actual revision.

## Verification and limits

Run `npm run check` and `npm run build` on Node 24. Run `CAPTURE_CW3=1 npm run test:e2e -- tests/e2e/markdown-artifacts.spec.ts --workers=1 --output .data/cw3/browser` for the production browser walkthrough and local video. Playwright requires its FFmpeg for recording. The integration test checks restart, conflicts, version pins, actual loopback fixture request bodies, branch inheritance, detachment, restoration and graph reads.

The diff displays the changed line block between common prefix and suffix. Documents are bounded to 200,000 characters. Graph configuration currently uses explicit IDs and revisions. Markdown changes are full-document proposals. No automatic merge or external file synchronization is provided.

## Physical files and concurrent tabs

The default database is `~/.thinking-circuits/circuits.sqlite`. Set `CIRCUITS_DATA_DIR` to change the directory. SQLite may also use `circuits.sqlite-wal` and `circuits.sqlite-shm` while the application is open. The Markdown text is stored in `markdown_versions.content`. There is no separate managed `.md` file, file watcher or round-trip import for these documents. To edit externally, copy the Markdown source from the document editor into a file, edit it and paste it back into the editor. Apply the changes explicitly. Markdown Viewer can download its displayed text as `output.md`, but that download has no link to the document.

A stale tab cannot send a document pin that another tab has removed or replaced. The server checks the selected revision against the conversation's current pins during planning and starting. Reopen the conversation to refresh its selections. A request already running retains its captured snapshot.

## Document workspace follow-up

The [Document Workspace guide](CW_3_DOCUMENT_WORKSPACE.md) describes the right-hand editor, section review and registered `.md` working files. The approved revision remains in SQLite. External file changes require explicit import, and existing working files are never overwritten by SMYS. The earlier storage description above records the original CW.3 implementation.
