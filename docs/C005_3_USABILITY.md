# C005.3 — Usability acceptance

## Scope and baseline

The clean checkout at 1edb54b contains the C005.2 checkpoints 0a4b364, 7a4a917 and ed12256. Production browser inspection uses an isolated SQLite workspace and a loopback fixture. The owner request authorizes C005.3 only.

## Plan

Improve discovery in the existing workflow lists, explain provider setup and circuit construction at their point of use, and update introductory documentation. Preserve execution, graph, storage, authorization and component contracts. Verify with targeted production browser tests and the full project gates. Capture matching desktop and laptop views. Human usability and live inference remain separate owner decisions.

## Interface walkthrough

The developer walked the visible production interface with an empty isolated data directory. Opening, configuring and running Hello Intelligence used a deterministic loopback provider. The output was fixture text. The observations below describe actions and visible controls. Human task completion times and comprehension were not measured.

| Scenario | Baseline actions and decisions | Observed friction and correction |
|---|---|---|
| First launch | Read the seeded Hello Intelligence canvas and Operate dock. Decide whether to configure a model. | The graph exposes many technical ports at small zoom. The dock supplies the task and result, but the readiness message named a symbolic binding. The guide now explains the missing provider in ordinary terms. |
| Model configuration | Open Configure providers, enter alias, endpoint and exact model ID, save, close, then select the profile in the dock. Remote destinations additionally require trust. | The endpoint and model fields needed prior provider knowledge. Added an LM Studio starting URL and model ID guidance. Saving does not test the connection. |
| Discovery | Open New, scan the examples, select one. | Long mixed list and a competing blank-circuit form obscured a starting point. Added a recommended introduction, search, categories, complexity, follow-up expectations and expandable inputs and results. |
| First execution | Select the provider, edit the question, run, read the dock result. | The initial Run action could lead to a configuration error. Readiness now names the missing selection and emphasizes setup. The result remains in Operate. |
| Comprehension | Expand How to use this workflow, locate or inspect a stage, use Results for recorded output. | Stage navigation was inside a disclosure. Existing authored guide links remain the route to real nodes and groups. Their descriptions depend on the author. |
| Editing | Edit the exposed question or use Node Focus for settings, wait for autosave, run again. | Canvas and dock expose the same editable value at different scales. The dock is the easier entry for the introductory task. Changes affect subsequent runs. |
| Construction | Create a named blank circuit, open Nodes, search and add Text Input, LLM Inference and Markdown Viewer, connect compatible ports, select provider. | An empty canvas offered no direction. Added a short in-canvas starting instruction and node search entry. Port discovery and keyboard connection remain available. |
| Component Workshop | Select an LLM, open Node actions and Save as preset, choose fields, then search Nodes and insert the saved copy. | Presets live above component results after search. The save dialog explains field selection and exclusions. Existing preset tests exercise independent copies. |
| Error recovery | Attempt a run without a binding, read the configuration message, open provider settings, save and bind, then run again. | A symbolic alias in the error was unclear. The guide now identifies provider selection and offers configuration. Network failures still require inspecting provider evidence. |

The editor, Node Focus, Operator Dock, conversation view, Workflows, Nodes, Knowledge, Models and Component Workshop retain their existing shared state. Knowledge selection and private transfer approval remain explicit. No additional permanent panel or application mode was introduced.

## Before and after

- Launch [before](images/c0053/before-launch-1280.png) and [after](images/c0053/after-launch-1280.png)
- Discovery [before](images/c0053/before-discovery-1280.png) and [after](images/c0053/after-discovery-1280.png)
- Provider setup [before](images/c0053/before-provider-1280.png) and [after](images/c0053/after-provider-1280.png)
- Construction [before](images/c0053/before-blank-1280.png) and [after](images/c0053/after-construction-1280.png)
- The [capture directory](images/c0053/) also includes 1920×1080 views, baseline errors, Node Focus and results. Screenshots use fictional fixture data.

## Circuit Assistant feasibility

| Capability | Deterministic support today | Future dependency |
|---|---|---|
| Explain a workflow | Authored descriptions, group frames, exact edges and guide links | Explicit selection of graph data, grounded explanations and access to source nodes |
| Diagnose problems | Local readiness, typed ports, registry validation and recorded errors | Structured diagnostics and reviewable suggestions for cases beyond validation |
| Propose a workflow | Node discovery and compatible-port suggestions | Validated graph proposal format, explicit provider authorization and user review before applying changes |

Keep Circuit Assistant within Agent Engineering. Contextual help and deterministic validation cover the confirmed obstacles without inference cost or additional data transfer. Any future assistant needs explicit data selection, bounded calls, graph validation and reviewable changes. No assistant is implemented here.

## Remaining limits

The walkthrough is developer-performed. Human usability acceptance, physical trackpad behavior and live-model quality remain unverified. Complexity and interaction labels are curated estimates for built-in examples. Custom workflows depend on their authored guidance. Provider availability cannot be established by local readiness alone.

## Decisions and evidence boundaries

The example categories and complexity labels are presentation metadata maintained alongside the existing example list. They do not change portable workflow definitions. The search and category controls remain within the existing library. The guide continues to use real graph destinations and the existing readiness API.

The walkthrough identified provider terminology, hidden stage navigation, and empty-canvas direction as observable interface issues. Whether these changes reduce hesitation for new users remains a hypothesis until observed with independent participants. The workflow guide cannot describe every custom graph automatically. The editor still requires understanding that ports carry typed data and that a connection determines a dependency.

For source contributions, use [Component Workshop](COMPONENT_WORKSHOP.md) and [Contributing](../CONTRIBUTING.md). Presets copy selected allowed fields into independent nodes. Provider bindings and knowledge selections are excluded.

## Verification

Node 24.24.0 on macOS. Clean offline install, lint, typecheck, 131 deterministic tests and production build passed. The focused first-run browser checks passed. The final serial production suite passed 104 tests with one opt-in capture skipped. See [status](STATUS.md#c0053--usability-acceptance--first-run-experience) for commands and environment notes. The developer walkthrough used a loopback fixture. Independent human usability testing and live-model verification remain pending.
