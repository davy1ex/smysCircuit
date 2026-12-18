# C005.3 interaction review and C006 readiness

## Scope

This review examines the C005.3 changes and the visible controls described in the [usability report](C005_3_USABILITY.md). The [backlog](BACKLOG.md#c006-release-readiness-candidates-from-c0053) records release-readiness candidates for owner triage. No application behavior changes are included in this review.

## Interaction costs

The following sequences describe the current controls. Proposed reductions are candidates for a separately authorized decision. Counts are visible actions for the stated path, with field entry grouped as one action per field. They are not measured user times.

| Surface | Previous interaction | Current interaction | Actions eliminated |
|---|---|---|---|
| New / Workflows | Scan a long list and open an example. | Scan or search, optionally filter and expand Inputs and results, open an example. | None required by the default path. Search can reduce scanning and reopening unsuitable examples. |
| Provider setup | Open settings, enter alias, URL and model, save, close, select provider. | Same sequence with LM Studio field hints and a highlighted setup button when no profiles exist. | No required actions eliminated. |
| Empty canvas | Create blank circuit, open Nodes, search and add components. | Create blank circuit, use Browse nodes, search and add components. | No click eliminated. The entry button removes the need to locate the rail control independently. |
| Node Library | Open Nodes, search, add or drag a node, connect ports. | Same sequence with an instruction and a no-match message in compatible-node discovery. | No required actions eliminated. |
| Guided execution | Select provider, edit exposed input, run, read output. | Same sequence with purpose and missing-provider text. | No required actions eliminated. |
| Presets | Select node, open Node actions, save selected fields, search Nodes, insert copy. | Unchanged. | None. |
| Error recovery | Read error, open settings, fix provider, select it, run again. | Missing-provider readiness text identifies the selection. The run error and provider evidence remain available. | No required actions eliminated. |
| Stage navigation and editing | Expand guide, locate or inspect a stage; edit in Dock or Node Focus. | Same controls. The purpose appears above the guide. | No required actions eliminated. |

## Candidates for owner review

- **Provider form** — Consider collapsing runtime limits and generation compatibility by default, keeping saved values and explicit trust visible. This could remove scrolling to Save profile on smaller screens. Verify keyboard access and retain all settings in the existing form.
- **Discovery** — Evaluate whether the blank-circuit form and example selection can be separated within New. The existing list already offers a direct example action. Avoid adding a wizard or requiring a category choice.
- **Guided execution** — Consider bringing the relevant input and final result into view after setup and execution. Preserve the same dock state, human actions and private disclosure. Evaluate whether this removes manual scrolling without moving the user's reading position unexpectedly.
- **Construction** — Evaluate using the existing compatible-port discovery and selection state to reduce searching and navigation after adding a node. Preserve typed validation and explicit connections. No automatic wiring is assumed.
- **Presets** — Evaluate a contextual entry from a selected eligible node and direct access to the saved copy in the existing library. Preserve explicit field selection and exclude provider and knowledge bindings.
- **Recovery** — Evaluate a direct route from a missing-provider error to the existing settings. Keep the actual error and explicit rerun available. Never retry inference automatically.
- **Comprehension** — Evaluate exposing existing stage links closer to the selected group. Keep the executable graph authoritative and retain the full guide.

These are unverified hypotheses. Provider discovery, profile automation, additional onboarding systems and Circuit Assistant implementation remain outside the review.

## Visual evidence and comparison limits

The [C005.3 captures](images/c0053/) include 1280×800 and 1920×1080 screens. The [blank canvas before](images/c0053/before-blank-1280.png) and [after](images/c0053/after-construction-1280.png) show the same empty-circuit state. Other pairs have limitations. The discovery pair expands details only after the change. The provider pair has different workspace tabs and an error notification in the earlier image. The result pair uses different input and provider aliases. The Nodes pair uses different searches. They establish the presence of controls and text, and cannot establish reduced interaction cost.

A future approved comparison should use the same portable workflow, configuration, selected node, run state, viewport and dock width on both versions. Capture each identical state and record the actual actions needed for the same task. Record independent participant hesitation and requests for help separately from automated verification.

## Matched C005.2 and C005.3 screenshots

The [comparison captures](images/c0053-comparison/) use production builds of 1edb54b and 477e9da, isolated empty databases, the same Hello Intelligence definition, no selected provider, idle execution and the default dock width. The browser viewport is 1280×800 or 1920×1080. The blank and Nodes comparisons use a newly created First circuit and the same LLM Inference search. No model calls were made.

| Surface | Laptop | Desktop |
|---|---|---|
| Launch | [Before](images/c0053-comparison/launch-before-1280.png) · [After](images/c0053-comparison/launch-after-1280.png) | [Before](images/c0053-comparison/launch-before-1920.png) · [After](images/c0053-comparison/launch-after-1920.png) |
| Discovery | [Before](images/c0053-comparison/discovery-before-1280.png) · [After](images/c0053-comparison/discovery-after-1280.png) | [Before](images/c0053-comparison/discovery-before-1920.png) · [After](images/c0053-comparison/discovery-after-1920.png) |
| Provider form | [Before](images/c0053-comparison/provider-before-1280.png) · [After](images/c0053-comparison/provider-after-1280.png) | [Before](images/c0053-comparison/provider-before-1920.png) · [After](images/c0053-comparison/provider-after-1920.png) |
| Guide expanded | [Before](images/c0053-comparison/guide-before-1280.png) · [After](images/c0053-comparison/guide-after-1280.png) | [Before](images/c0053-comparison/guide-before-1920.png) · [After](images/c0053-comparison/guide-after-1920.png) |
| Blank canvas | [Before](images/c0053-comparison/blank-before-1280.png) · [After](images/c0053-comparison/blank-after-1280.png) | [Before](images/c0053-comparison/blank-before-1920.png) · [After](images/c0053-comparison/blank-after-1920.png) |
| Nodes search | [Before](images/c0053-comparison/nodes-before-1280.png) · [After](images/c0053-comparison/nodes-after-1280.png) | [Before](images/c0053-comparison/nodes-before-1920.png) · [After](images/c0053-comparison/nodes-after-1920.png) |

### What the pairs establish

- Launch and guide retain the same controls. The purpose and provider status wording changed. No information was removed.
- Discovery adds optional search, filtering and expandable details. The direct example button remains available. The list retains summaries and resources, with additional details behind Inputs and results. The blank-circuit form remains visible.
- Provider setup retains all fields and save steps. The new text appears beside the same inputs. Runtime limits remain visible and Save profile still requires scrolling at laptop size.
- Blank canvas adds Browse nodes and a suggested three-node sequence. Browse nodes opens the same library as the rail. The user can reach the library from the canvas without locating the rail. The prompt disappears after the first node.
- Nodes adds an instruction above the existing search. Search, preview, insertion and wiring remain unchanged. The compatible-component search adds an empty-result message. Details retains port information and adds a connection hint.

No controls or information were removed in these changes. Preset saving, execution, result reading and editing retain their previous interaction paths. The original C005.3 screenshots of result and provider states should not be used to claim a measured reduction in steps. The matched captures establish visible differences only.
