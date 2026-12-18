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

### Recorded verification

- Node 24.24.0, npm 11.21.3. `npm ci --offline` passed in a clean temporary copy. npm reported unapproved esbuild and fsevents install scripts and zero vulnerabilities.
- `npm run check` passed with 138 tests, including architecture, transaction and fixture integration tests.
- `npm run build` passed with the existing Vite large-chunk warning.
- Production Playwright, one worker, passed 112 tests with one opt-in recording test skipped. The clean copy used port 4500 because 4399 was occupied. Test origins and the test server port were adjusted in the temporary copy only.
- The gallery tests cover both viewport sizes, search, Core filtering, preview switching, Escape, double-click creation, intentional repeated use and Workflows. Integration tests cover read-only browsing, forced rollback, retry receipts, explicit private selection and independent model routing.
- The four added graphs were validated against the registry. Document Analysis, Personal Assistant, Draft → Critique → Rewrite and Model Comparison executed against local deterministic fixtures. Existing conversation tests cover memory and participant routing.
- No live inference, push or release occurred. Hardware trackpad behavior and owner visual acceptance remain open.

### Launch and review

Use Node 24, run `npm run build`, then `npm start`. Open the loopback address printed by the server. Choose Templates and follow the manual acceptance steps above. For an isolated instance set `CIRCUITS_DATA_DIR` to a new private temporary directory and `PORT` to an unused loopback port.

The referenced SMYS-C006.1-2.md was unavailable in the repository. Scope was taken from the owner request and the C006 library audit. Unrelated working-tree changes were excluded from the C006.2 commits.

## C006.2.1 — Visual Template Gallery Polish

### Audit and decisions

The original gallery rendered every result as the same small text list. The [before Core view](images/c00621/before/core-1280.png) shows the problem.

The existing Conversation view provides message and participant panel styling. Its live projection reads execution evidence, so the gallery uses small static excerpts with the same visual language and no fabricated run. Document previews use a paper surface and findings panels. Profile, sequential result, comparison, exercise and verdict previews use prepared fictional content. All bundled templates have a visual composition. Unknown template IDs fall back to the existing graph thumbnail.

Cards share a fixed preview height and responsive grid. The detail dialog enlarges the same composition, retains View graph and exposes the full example transcript on demand. Actions remain visible while scrolling the detail dialog.

### Matched production captures

The same isolated SQLite database and browser viewports were used before and after. Browsing did not instantiate a template.

| Surface | Before 1280 | After 1280 | Before 1920 | After 1920 |
|---|---|---|---|---|
| Gallery | [Before](images/c00621/before/gallery-1280.png) | [After](images/c00621/after/gallery-1280.png) | [Before](images/c00621/before/gallery-1920.png) | [After](images/c00621/after/gallery-1920.png) |
| Core | [Before](images/c00621/before/core-1280.png) | [After](images/c00621/after/core-1280.png) | [Before](images/c00621/before/core-1920.png) | [After](images/c00621/after/core-1920.png) |

### Enlarged previews

[Basic Inference](images/c00621/after/hello-intelligence-1280.png) · [Chat with Memory](images/c00621/after/chat-reconstructed-1280.png) · [MultiChat](images/c00621/after/multichat-1280.png) · [Document Analysis](images/c00621/after/document-analysis-1280.png) · [Personal Assistant](images/c00621/after/personal-assistant-1280.png) · [Draft → Critique → Rewrite](images/c00621/after/draft-critique-rewrite-1280.png) · [Model Comparison](images/c00621/after/model-comparison-1280.png) · [Brain Gym](images/c00621/after/brain-gym-1280.png) · [Copium Detector](images/c00621/after/copium-detector-1280.png)

Each detail has a matching 1920 capture in [the image directory](images/c00621/after/). The capture script is `scripts/capture-c00621.mjs`.

Visual inspection found a CSS name collision that squeezed participant columns. The preview styles now use scoped names. The final Core views show three readable participant columns, document findings, profile context, sequential stages and side-by-side models. The detail footer remains reachable at laptop height. Human recognition testing remains for owner acceptance.

### C006.2.1 verification

- Node 24.24.0, clean installed dependencies. `npm run check` passed 138 tests, including architecture and integration.
- `npm run build` passed with the existing Vite large-chunk warning.
- Production Playwright passed 121 tests with one opt-in recording test skipped. The isolated test copy used port 4500.
- Nine visual-preview tests cover the requested layouts and graph switching. Existing gallery tests check inert browsing and independent creation.
- Production screenshots were inspected at 1280 × 800 and 1920 × 1080. The first visual iteration exposed a CSS collision in the participant columns. The final captures show the corrected layout.
- No live inference, push or release was performed. Owner visual recognition and hardware trackpad acceptance remain open.

## C006.2.2 — Template Catalog & Use Cases

The [catalog audit](C006_2_2_CATALOG_AUDIT.md) maps every previous entry to its current placement and records its audience, task, inputs, result, limits and component dependencies. The [catalog guide](TEMPLATE_CATALOG.md) describes browsing, creation and extension. See the [C006.2.2 review](C006_2_2_REVIEW.md) for evidence and follow-up dependencies.
