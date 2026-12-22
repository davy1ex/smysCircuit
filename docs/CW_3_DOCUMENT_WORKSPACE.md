# CW.3 Document Workspace

For version selection in ordinary and Conversation graphs, see [Explicit source selection](SOURCE_SELECTION.md).

## Scope

Add a collapsible document dock beside the existing conversation, with editing, section proposals, version history and full-screen viewing. Keep Side Chat and the existing graph components. Use local fixtures for verification.

## Storage decision

SQLite remains authoritative for document identity, immutable revisions and conversation pins. Each approved revision creates a new, real `.md` working file under the application data directory. External changes are detected when inspected. Import previews the file and requires confirmation against the current revision and the previewed content hash. Divergence requires explicit conflict review. SMYS never overwrites an existing working copy. A fresh checkout exports the latest revision to a new file. Existing documents acquire a file on their next save or through an explicit export, without migration of their content or IDs.

## Verification

Exercise long outlines across two chats, section replacement, explicit apply, file editing and import, concurrent revisions, invalid files, restart and graph access. No external inference or publishing. Automatic merging and arbitrary filesystem paths are outside scope.

## Use the workspace

1. Discuss an outline in a chat. On the approved response choose **Save as artifact**, review its title and text, then save. SMYS creates a local `.md` working file and opens the right-hand workspace.
2. Read the document and its revision beside the chat. **Edit document** opens the Markdown source for manual changes. **Save new version** commits the draft. **Full screen** expands the workspace and **Collapse** closes the panel.
3. In another chat, open **Document workspace**, choose the same document and attach its version. Ask the model to return the replacement for one section. Under **Review a section from this chat**, select the section and the completed response. Review the diff, edit the draft if needed and choose **Apply changes**. Other sections remain intact.
4. Open **Version history** to review and restore a previous version. Restoration creates a new revision. Attach the new revision explicitly when the next chat should use it.
5. Under **Markdown files**, inspect a working file and copy its path. Open it in an external editor and save changes there. **Refresh file** previews the changes. Import only after reviewing the diff. **Create working .md** exports the current revision to a fresh file.

## Storage and conflicts

The approved document is the latest immutable revision in SQLite. Its ID, revision history, provenance and chat pins remain unchanged. The editable `.md` is a registered working copy in `<data directory>/markdown/`, normally `~/.thinking-circuits/markdown/`. The directory and files are local and restricted to the current user. Every newly approved revision creates a new working file. Existing documents can create files on demand, and receive a new file on their next save. The application never accepts arbitrary paths for this feature.

External changes remain pending until explicitly imported. SMYS never overwrites an existing working file, including after an internal save or restore. If the document advanced since the file's base revision, the panel shows a conflict and compares against the current revision. Import requires explicit review and checks both the revision and the file content hash. If either changed again, refresh and review again. Import creates a new revision with the same document ID. Each approved revision and each fresh export produce a new file, leaving older working copies untouched. Automatic synchronization and merging are unavailable.

The file contains the document text, including private content if the user exports a private document. Keep it in a trusted local location. Chat attachment and provider transfer rules still apply. The existing **Markdown Artifact Version** and **Prepare Markdown Proposal** nodes remain available in ordinary graphs.

## Acceptance evidence

The [long outline](../examples/markdown/mind-training-outline.md) is used by `tests/e2e/document-workspace.spec.ts`. The production browser test discusses and saves it, attaches it in a second chat, reviews and applies one section, reads and edits the actual working file through the filesystem, imports it, restores v1 and saves a manual edit. It verifies the old versions and the pinned context. The fixture returns deterministic responses.

Run `CAPTURE_CW3_WORKSPACE=1 npm run test:e2e -- tests/e2e/document-workspace.spec.ts --workers=1` after `npm run build` on Node 24. This writes local evidence copies and fixture request bodies into ignored `.data/cw3-workspace/`. The evidence copies are for inspection. The test removes its isolated application data directory on completion. To try the workflow manually, paste the example outline into a response or create a document through the artifact library, then follow the steps above.

`npm run check` passed 167 tests. The production build passed with the existing large-chunk warning. Eight focused production browser tests passed, including the document workspace, existing artifact review, graph, branching and Side Chat. Integration tests cover stale hashes, conflicting revisions, invalid UTF-8, symlinks and restart. The full browser suite and owner visual acceptance remain outstanding. No external inference was used.

The isolated staged snapshot also passed `npm run check` with 165 tests, the production build and three focused browser scenarios covering the workspace, artifact review and graph. The working tree includes separate pre-existing changes and two additional tests.
