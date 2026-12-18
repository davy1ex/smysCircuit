# C005.1.2 — Usability and discoverability

## Audit and scope

The initial repository review found the following interaction problems. These are interface and source observations. A first-time human study has not been conducted.

| Journey | Observed obstacle | Correction |
|---|---|---|
| First opening | A seeded canvas offers little explanation of the task. | Provide an optional guide in the existing workspace. |
| Discover examples | Two lists of names compete with creation controls. | Show purpose and requirements before creating a copy. |
| Select provider | Conversation templates have a binding dialog, other templates require finding provider nodes. | Offer local binding in the Operator Dock. |
| Required inputs | Controls depend on opening the dock; resource sources can be unconfigured. | Open the dock for described examples and link to source configuration. |
| Run | The toolbar says Ready before validation. | Show configuration needs and use existing plan validation. |
| Human input | A waiting request can be away from the current view. | Keep the existing actionable dock visible while waiting. |
| Results | Intermediate results require selecting a component. | Link guide destinations to actual nodes and retain Results. |
| Failure | The toolbar notice may lack a path to the missing source. | Surface the preflight error and relevant configuration. |
| Editing and return | Focus and canvas navigation lose context. | Use existing group focus, node navigation and complete view. |
| Conversation | Grid stretches cards and a narrow dock can clip columns. | Top-align cards and stack participant responses in the dock. |

| Example | Purpose and configuration | Result and navigation |
|---|---|---|
| Hello Intelligence | Enter a task and bind a provider. | Markdown viewer |
| Chat Reconstructed | Address the assistant in a bounded conversation. Bind a provider. | Conversation viewer |
| MultiChat | Address independent participants. Bind a provider. | Round responses and participant nodes |
| Intellectual Conference | Introduce a topic and inspect a bounded discussion. Bind a provider. | Conversation viewer and reviewer |
| Brain Gym v3 | Choose a learning topic and respond to the tutor. Bind a provider. | Session record and interaction |
| Know Thyself | Select a local profile and provider. Review proposed changes. | Profile review and approved storage |
| Copium Detector | Describe a decision, facts and justification. Select local profile sections and provider. | Independent logic, bias and principles audits followed by synthesis |
| Genesis Machine | Describe a research question, constraints and context. Bind a provider. | Committed invention report after eight sequential calls |

## Implementation plan

Extend the existing portable workflow schema with optional versioned guidance. Keep guidance free of private data and link only to real graph IDs. Use the existing dock, provider binding, graph focus and execution plan. Preserve all graph editing and existing authorizations. Use deterministic tests and isolated browser runs at desktop sizes. No live inference, new execution capabilities, global modes or automated editing. Stop at this slice for owner review.

## Implemented interaction

The example list now shows purpose and requirements before creation. Conversation templates open directly and share the dock's provider selection. Described workflows open with the existing dock beside the editable canvas. The guide exposes local provider and knowledge configuration, local readiness and links to real nodes and frames. The existing Operate controls provide inputs and final outputs. Results and Node remain available for intermediate values and evidence.

The description is optional portable metadata. Authors can edit it in Workflow actions. Removed graph destinations become unavailable links. A source can be disconnected and reconnected through its existing wire state. Changes autosave and affect subsequent runs. No new execution semantics are introduced.

Participant cards align to the top of each round and keep their own height. Participant headings remain visible during vertical scrolling where the container permits. The dock stacks responses at narrow widths. The expanded conversation retains columns and direct response expansion.

## Walkthroughs

The following steps describe the automated fixture walkthroughs. They are interaction counts for the scripted paths, not measured human performance.

- Hello Intelligence — open New, choose the example, configure a provider, select it, edit the task, run, read the result, and inspect a linked node. The previous path required finding the provider on the canvas.
- Copium Detector — open New, choose the example, select a provider and three local profile sections, run, read the assessment, inspect the logic audit, disconnect principles, run again and reconnect. A local profile can be created through the linked Knowledge library.
- MultiChat — open the example, select the provider, run, address a message, read stacked responses and expand the conversation. The previous dock used desktop columns and stretched shorter cards.

The [baseline discovery screen](images/c00512/00-before-template-discovery.png) was captured from a clean archive of `5ffde0b`. The [guided discovery screen](images/c00512/01-template-discovery.png), guided workspace at [1280](images/c00512/02-guided-1280.png), [1440](images/c00512/02-guided-1440.png) and [1920](images/c00512/02-guided-1920.png), [dock conversation](images/c00512/03-multichat-dock.png) and [expanded conversation](images/c00512/04-multichat-conversation.png) use local fixture data. Earlier conversation views remain available in [C005.1.1 evidence](images/c00511/03-multichat-round.png).

## Acceptance questions

**Can an unfamiliar user operate a complex workflow without studying its implementation?** The guided fixture path is designed to support this, including Copium configuration and comparison. A first-time human study and owner acceptance remain open.

**Is the graph fully inspectable and editable?** Yes. Graph presentation, node configuration, wire controls, group focus, execution evidence and export remain available. Monitor retains its existing read-only behavior.

**Did interaction complexity decrease?** The guided paths remove the conversation setup dialog and canvas searches for provider and knowledge sources. The guide reuses existing controls and navigation. The scripted steps demonstrate the route, while human testing is still needed to measure the benefit.

## Limits

Local readiness cannot predict provider availability or model quality. It checks the saved plan and local resources. Legacy workflows without descriptions retain their existing behavior. Guidance destinations can become stale after editing. Group focus and semantic zoom retain their existing behavior. Physical trackpad use and live inference remain unverified.

The canonical roadmap is [ROADMAP.md](ROADMAP.md) and deferred work is in [BACKLOG.md](BACKLOG.md). C005.2 requires separate approval.

### Navigation in the scripted paths

| Path | Stages | Navigation avoided |
|---|---:|---|
| Hello Intelligence | 8 | No canvas search for the provider or task |
| Copium Detector | 10 | No canvas search for three profile sources or the logic audit |
| MultiChat | 6 | No separate provider setup dialog or horizontal scrolling in the dock |

A stage can contain several field selections. These counts describe the walkthrough above and exclude provider creation details and waiting time. Compare the baseline screen with the guided screen to review the change in discovery.
