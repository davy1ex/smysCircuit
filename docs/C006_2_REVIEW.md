# C006.2 Visual Template Gallery and Core Workflows

## User path

Choose **Templates** in the workspace rail. Search or choose Core, Laboratory, Applications or Playground. Cards show prepared fictional result excerpts. Inspect a card to switch between **Example result** and **View graph**, and read the resource requirements. Choose **Use template** to open an independent editable project. Run remains a separate explicit action.

For Document Analysis select a local file from Knowledge. For Personal Assistant select a profile and section. Private selections require explicit inclusion. Configure and bind providers through the existing workspace controls before running. Model Comparison exposes two independent bindings.

## Contracts and limits

The server catalog maps portable example files to metadata and uses the existing allowlisted graph projection. Catalog and resource-choice reads create no projects, tabs, resources or runs. Resource choices contain names and sensitivity, with section names for profiles. The result excerpts are fictional illustrations, not recorded inference.

Instantiation uses one SQLite transaction for the project, optional fictional demonstration resources and the request receipt. A repeated request ID returns the same project, and a fresh request creates a new named copy. A changed payload with the same ID is rejected. A failed transaction leaves no partial records. Existing example endpoints and workflow formats remain available. The three fictional Knowledge demonstrations still create their fictional resources on explicit use.

Core contains Basic Inference, Chat with Memory, MultiChat, Document Analysis, Personal Assistant, Draft → Critique → Rewrite and Model Comparison. Basic Inference and Chat with Memory reuse the Hello Intelligence and Chat Reconstructed graphs and retain their original project titles. The four added graphs use registered components. No new execution semantics are introduced.

## Manual acceptance

1. Open Templates and filter Core. Search MultiChat and inspect its result and graph. Return to the gallery with Escape.
2. Check Workflows and Knowledge before and after browsing. Counts should remain unchanged. Use MultiChat and check its new tab and Workflows card. Use it again after returning to Templates and check the independent copy.
3. Inspect Personal Assistant and Document Analysis. Select an existing resource and explicitly include private data when required. Confirm no resource is selected by default.
4. Bind the two Model Comparison aliases independently. Inspect readiness without running. Live inference requires owner approval for agent verification.
5. Repeat at 1280 × 800 and 1920 × 1080. Check keyboard focus, scrolling and detail navigation.

## Production screenshots

Captured with Node 24 and local isolated data. Run `node scripts/capture-c0062.mjs` against an isolated production instance on port 4482 to reproduce.

| Surface | 1280 × 800 | 1920 × 1080 |
|---|---|---|
| Gallery | [Gallery](images/c0062/gallery-1280.png) | [Gallery](images/c0062/gallery-1920.png) |
| Core | [Core](images/c0062/core-1280.png) | [Core](images/c0062/core-1920.png) |
| MultiChat result | [Result](images/c0062/multichat-result-1280.png) | [Result](images/c0062/multichat-result-1920.png) |
| View graph | [Graph](images/c0062/multichat-graph-1280.png) | [Graph](images/c0062/multichat-graph-1920.png) |
| Created | [Editor](images/c0062/created-1280.png) | [Editor](images/c0062/created-1920.png) |
| Workflows | [Library](images/c0062/workflows-1280.png) | [Library](images/c0062/workflows-1920.png) |

## Verification

See the verification record below. Local fixtures cover graph validation, explicit resource selection, idempotency, rollback, copy isolation and independent model routing. Existing conversation acceptance tests cover routed memory and participant isolation. No live inference was performed.

## Limits

The gallery contains the bundled templates. User-authored templates and a marketplace remain deferred. A selected local document or profile section must already exist in Knowledge. Provider bindings are local and must be configured before running. Owner visual acceptance remains pending.
