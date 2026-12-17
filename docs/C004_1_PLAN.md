# C004.1 implementation plan and architecture audit

Baseline main e02bea9 contains ac2f3e4 and the subsequent provider/runtime and example fixes. The detached review worktree is clean. C003.11 is deferred. No live inference is authorized.

## Existing boundaries

The shared Context protocol contains ordered documents with source ID, label, text, sensitivity and SHA-256. Context, Context From Text and Merge Context produce it. LLM Inference serializes it into the final user message, separately from system instructions and explicit messages. The executor snapshots definitions, records committed artifacts and requests, and checks private input at planning and transmission. Provider trust is independent of private transfer approval. SQLite owns local resources and run history. The registry supplies library previews, ports and generic fields. Node Focus and Operator Dock use those fields and the existing run state. Human Interlock, adaptive interaction and Structured Output already provide the review building blocks.

## Decisions and scope

Store named profiles and their ordered, stable-ID sections in a revisioned SQLite resource. Store only current editable content there. Run snapshots retain resolved documents and revision provenance, so later edits or deletion cannot alter evidence. A resource source selects one section per node, allowing independent connections and ordinary Merge Context composition. Missing references fail clearly. Private sections require explicit selection acknowledgment and external transfer approval. Resources never enter unrelated runs.

Use a browser file picker to explicitly read one UTF-8 text or Markdown file into a local SQLite resource. Refresh requires selecting the file again because browser file inputs do not grant persistent filesystem access. Store a display name and content hash without an absolute path. No directory access is introduced in this slice. This avoids a new filesystem capability and path traversal or symlink authority. File size is bounded. Document this tradeoff for owner review.

Resource resolution is frozen with the run snapshot and its plan hash. Exported workflows contain references only. Reconnect by selecting local resources in source configuration. Separate profile export/import is explicit. Define a validated revision-bound proposed-change contract without enabling a write component. Fictional demonstration resources are created only on an explicit example action.

## Verification

Add deterministic tests for revision conflicts, stable section identity, deletion, file limits, privacy, request isolation, portability and restart. Exercise the production browser workspace, source configuration and long text. Run clean install, lint, typecheck, tests, build and browser suite. Record actual results and capture fictional-only screenshots. Stop at C004.1 for owner acceptance. Folder access, automatic extraction, live inference, token instrumentation and C004.2 remain outside scope.

## Checkpoint implementation

C004.1a includes shared persistence and the management interface for profiles and file copies. C004.1b connects profile resolution to the existing execution snapshot and privacy policy. C004.1c registers the file source on the same resolver and Context protocol. Keeping the common storage and management together avoids a second resource lifecycle. C004.1d adds the examples, evidence and guides.

## Acceptance mapping

| ID | Evidence |
|---|---|
| C004.1-01 | Profile CRUD, stable section IDs and revision conflicts in knowledge-resources tests |
| C004.1-02 | Browser editing, reload and file refresh in knowledge.spec |
| C004.1-03 | Separate provider requests, disabled wires and immutable evidence in knowledge integration tests |
| C004.1-04 | Private transfer denial and fictional demo execution in knowledge-demos tests |
| C004.1-05 | Process restart with saved profile in interlock-restart |
| C004.1-06 | Registry discovery and compatible Context ports in component-library tests |
| C004.1-07 | Export, missing resources, Node Focus and visual evidence in knowledge.spec |
| C004.1-08 | Owner review and separately authorized LM Studio acceptance in Acceptance |
