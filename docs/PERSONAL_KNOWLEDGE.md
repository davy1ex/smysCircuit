# Personal Knowledge

C004.1 provides local, reusable profiles and explicitly imported text files. Nothing is injected into an inference request by default. See [the demo guide](WORKFLOW_DEMOS.md#c0041-personal-knowledge) and [manual acceptance](ACCEPTANCE.md#c0041-personal-knowledge).

For the shared canvas and Conversation selection path, see [Explicit source selection](SOURCE_SELECTION.md).

## Browse and manage

Open **Knowledge** on the workspace rail. The library stays beside the canvas. Search by profile, section or document name. Expand a profile's Sections to browse individual sources. Normal documents and sections show short excerpts. Private content remains hidden until explicitly revealed in the editor or reader.

Use **Profile** or **Document** to create a resource. The import menu accepts a profile JSON export or a UTF-8 text or Markdown file. Resource menus provide rename, export and delete. Profile export includes private sections after confirmation. Private document export also asks for confirmation.

Open a profile to see its overview, section descriptions and optional filled indicators. Select a section to edit its name, sensitivity and Markdown content. Reveal private content before editing it. Use the section menu to reorder or delete, and **Add section** for custom content. Save changes explicitly. Empty sections and empty profiles are valid. The overview lists saved workflows that reference the profile. A stale revision is rejected and the editor keeps its draft. Close and reopen to load the latest version after resolving a conflict.

Open a document to read its rendered Markdown. Reveal a private document before reading or editing it. **Refresh from file** replaces the local copy after selecting a file again. The copy has a display name, sensitivity, revision and SHA-256. Technical details expose source identity, revision and available hashes. The maximum file size is 128 KiB. The browser does not retain a filesystem path or monitor the original file.

Importing a profile creates new profile and section IDs. Reconnect nodes to the imported sections deliberately. Deleting a profile or section invalidates its references after saving. Historical run evidence remains available until the workflow is deleted.

## Resource contract

The browser-safe definitions are in [knowledge.ts](../packages/contracts/src/knowledge.ts). A profile has an ID, revision, name and ordered sections. A section has an ID, name, content and sensitivity (normal or private). IDs remain stable across edits and reordering. Section IDs are unique within a profile. Empty content is valid. The serialized profile body is limited to 400 KB. The separate export envelope has format `smys-human-profile`, version 1 and a profile body without the local resource ID or revision.

SQLite stores current resources in `human_profiles` and `knowledge_files`. Updates and deletes require the current revision. File content and profile content remain in local storage until deleted. Previous content is not retained as a profile revision archive. Execution snapshots retain the resolved content used for that run.

## Connect a source

Add **Human Profile** to the canvas. Open Node Focus, select a profile and one section, and explicitly enable a private source when required. Add another source for each independently connected section. Connect the typed Context output to an inference context input or to **Merge Context**. Merge uses wire order and retains duplicates. **Context to Text** and the recorded input viewer expose resolved documents for inspection.

**Local Text File** selects one imported file resource. Its Context output follows the same rules. A missing resource or deleted section produces a diagnostic. Select an appropriate local resource to reconnect an imported workflow. A disconnected source contributes nothing to an inference. Fully isolated resource nodes are skipped in a whole-workflow run. Explicitly running a source through Node Focus resolves it for inspection.

Each resolved document carries source ID, label, text, sensitivity and a content hash. Optional provenance records the resource kind, ID, section ID where applicable, and resource revision. The engine freezes resolved documents in the run snapshot and binds the plan hash to them. Editing a resource invalidates an old plan and affects subsequent runs. Historical requests and artifacts remain unchanged. Knowledge-dependent outputs cannot be pinned for a new run. An explicit replay uses the recorded inputs and remains historical.

## Privacy and transmission

Local storage, resolution, transmission, execution evidence and export are separate operations. Private selection requires the source's **Include this private source** setting. Sending private input to an external provider also requires a separate run-specific authorization. Provider endpoint trust alone does not authorize private transfer. The authorization is bound to the reviewed plan. Local loopback inference receives only the explicitly connected context. Provider requests place context in the user-message data envelope, separate from system instructions and explicit messages.

Treat profile and file content as untrusted data. A model can still follow instructions embedded in data. Separation and labeling do not guarantee resistance to prompt injection. Review source content and provider destinations before running.

The database, snapshots and run evidence contain plaintext personal information. The owner-only directory and database permissions limit ordinary access on the local machine. The credential vault encrypts provider credentials only. Backups and exported profile files need separate protection. Workflow export contains source IDs and selections, plus any text explicitly embedded in other nodes. It excludes profile and file contents from these resource sources. Review the export preview before sharing. Resource IDs from another installation may be unavailable until explicitly reselected.

## Files and folders

File selection grants access to the selected browser file once. The browser or operating system may resolve a selected symlink before providing its contents. The application cannot inspect that link or validate its target. It receives the selected content and filename only, rejects path separators in filenames and provides no server filesystem path API, recursive access or folder source. A folder capability would need a separate design for authorized roots, canonical paths, symlink boundaries, selection, exclusions, deterministic ordering and size limits. Importing an entire vault is unsupported.

## Future approved updates

`profileChangeSetSchema` describes inert proposed changes using a profile ID, expected revision and distinct section IDs with replacement content. A future Know Thyself workflow can read selected sections, collect answers with Adaptive Human Interaction, produce structured proposals and present them through Human Interlock. Applying a proposal requires a separately approved write component that checks the resource, revision, section identities and exact approved changes, preserves unrelated sections, and records the action. No workflow write capability or automatic profile extraction is implemented in C004.1.

## Extend the source

Review [Component development](COMPONENT_DEVELOPMENT.md). A reviewed knowledge source declares a resource kind in its manifest, validates configuration and returns the resolved Context from the node-scoped knowledge service. The engine resolves only registered resources through the resolver boundary. Add a resolver and explicit authorization design before introducing another resource kind. Supply complete manifest documentation, typed ports, source validation and deterministic tests. The service grants no general filesystem or profile write access. Source code runs with local process permissions and requires manual review and registration.

## Limits

Profiles and files are local to the installation. Importing a profile intentionally creates new identities. Profile edits require explicit save. The profile import envelope is bounded by the HTTP body limit. There is no folder watcher, encryption of personal content, automatic retrieval, token instrumentation, profile write component or complete Know Thyself interview.

The portable [profile JSON schema](../spec/human-profile.schema.json) describes the export envelope. Runtime validation also checks unique section IDs and the aggregate size. A resolved component output must fit the existing 256 KiB artifact limit. Knowledge source controls are available on the canvas and in Node Focus. They do not expose private content as a default Operator Dock control.

## Library insertion and future interview

Drag a document or an individual profile section from the library onto the canvas, or use its **Add to canvas** action. The editor creates the registered source component with the resource reference. Private sources still require the explicit **Include this private source** setting in Node Focus. Insertion never connects a wire or runs a component.

The library's profile overview can open a saved workflow that references the profile. This uses the existing workspace navigation. A future approved Know Thyself workflow can be surfaced here through that navigation and the existing execution and human-review contracts. No interview or write action is available in this checkpoint.

## Workspace screenshots

[Empty library](images/knowledge-workspace/empty-library.png) · [Populated library](images/knowledge-workspace/populated-library.png) · [Profile overview](images/knowledge-workspace/profile-overview.png) · [Section editor](images/knowledge-workspace/section-editor.png) · [Document reader](images/knowledge-workspace/document-reader.png) · [Source insertion](images/knowledge-workspace/source-created.png) · [Source configuration](images/knowledge-workspace/source-configuration.png). The captures use fictional content and an isolated browser workspace.


## C004.2 approved updates

Knowledge now offers Start interview and Update through interview. The [Know Thyself guide](KNOW_THYSELF.md) explains the approved write component, revision conflicts, private transfer and reuse. Earlier C004.1 limits describe that historical checkpoint.

## Copium Detector reuse

The [Copium Detector](COPIUM_DETECTOR.md) selects Principles, Goals and Constraints independently through Human Profile sources. Select an existing Know Thyself profile in each source. Editing Knowledge affects subsequent runs. Disable the Principles wire to compare without it. No profile content is copied into the workflow definition.
