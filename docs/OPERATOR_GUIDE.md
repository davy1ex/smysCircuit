# Operator guide

SMYS Circuits operates a saved circuit from the same workspace used to build it. Start with [workflow demos](WORKFLOW_DEMOS.md) or open **Workflows → Examples**. Examples do not run on opening. Configure and bind a trusted provider before an authorized run.

To start with fresh results, use **Graph → Workflow actions → Clear execution data…**. Review the deletion counts before confirming. Prompts and the circuit are preserved. See [clearing execution data](EXECUTION_DATA_CLEARING.md).

## Workspace surfaces

| Surface | Use |
|---|---|
| Circuit editor | Connect typed ports, edit node configuration, select nodes and observe execution on the canvas. |
| Operator Dock | Read and edit declared presentations beside the canvas, follow a run and respond to pending human actions. |
| Inspector | Select a node and inspect Settings, Inputs, Execution, Outputs, Raw or Circuit. Raw shows the recorded logical provider request and available error details. |
| Console | Review recorded execution events. Select an event to locate its node. |

The dock uses the same graph, run and human action handler as the editor. It does not start a run when opened. See [state management](STATE_MANAGEMENT.md) for ownership and persistence.

## Open and navigate

Select a canvas node, group or wire to open Inspect. Click another object to update the panel. Click empty canvas to close Inspect. The × closes the panel while retaining selection.

Use **Operator** on the workspace rail or the top bar to open Operate for a prepared workflow. Results lets you select an execution and component. Enable **Follow Run** to track the active component. Pending human actions remain visible on every tab.

Drag the divider to resize or focus it and use the arrow keys. Maximize and Restore are available in Operator and Results. Width and mode are stored per workflow in browser storage. Canvas selection and viewport belong to the editor. Unsent human drafts survive selection and open-tab switching while the editor remains mounted. Reloading or closing the workflow tab discards drafts.

## Read and edit

Edit exposed text in Operate or select its source on the canvas. Expand opens a larger text editor. **Save text** updates the local configuration through autosave. For system prompts, select the System Prompt node or open the LLM’s System instructions disclosure in Inspect. A connected system port overrides the inline fallback. Prompt Library loads a copy of text into a supported field.

During a run, streaming text is labeled **uncommitted**. A completed result is labeled committed. Expand a Markdown result to read tables, code or math and switch to source view. Copy and download are explicit actions. Historical and stale labels identify results from an earlier run or definition revision. Open Node Focus and expand Recorded inputs, request and diagnostics for the actual recorded data. Opening a disclosure may reveal private context, so check the screen before sharing it.

## Human actions

A new pending request opens the dock and shows an **Action required** banner. It stays available on every tab, including while browsing historical results. Use **Go to waiting node** to locate the node. Read the full proposal or question before acting.

- Approval offers **Approve original** or **Reject**.
- Review & Edit also offers **Approve edited** after editing the task.
- Human Response accepts an independent answer through **Submit answer** or allows **Cancel**.

Typing does not submit. The server validates each action once against the pending workflow, run and request. A waiting run occupies the global execution slot. Stop cancels the owning run. See [human interaction](HUMAN_INTERACTION.md).

## Configure presentations and troubleshoot

Select a node, open **Inspector → Settings → Operator controls**, and choose declared controls. Set labels, order and optional collapsed results. These settings are saved with the workflow. See [component contract](COMPONENT_CONTRACT.md) for supported control kinds. An empty exposure list hides prepared controls for that node. Legacy workflows with no exposure settings anywhere receive safe defaults for ordinary text input and model responses.

If controls are missing, check the selected tab and the node's manifest controls. Node can inspect supported fields without prepared exposure. Provider selection and interaction mode remain workflow configuration. Human requests appear while waiting regardless of exposure.

If execution fails, read the dock's failed component and primary error. **Provider evidence** opens Raw in the inspector. Partial output is uncommitted and downstream skipped nodes are consequences. A total deadline can occur while a stream is still producing text. An inactivity timeout indicates no generation progress within the configured interval. Review the [runtime diagnosis](C003_5_1_DIAGNOSIS.md). A new Run makes new calls, so inspect the cause and budget before starting again.

## Practice workflows

- **Hello Intelligence** — edit Task, run, and read the model response in the Markdown Viewer.
- **Controlled Amnesia** — change the opinion source and compare the blind and context-aware responses. Inspect Raw on each model node to verify the difference.
- **I Didn't Ask You To** — review the decoded task and approve, edit or reject it. Use separate runs to compare actions.
- **Brain Gym** — enter a learning topic, read the generated exercise, submit your answer, then read the evaluator feedback. Inspect Raw on the evaluator to verify the explicit context and answer.

Select a provider on each example's Shared model node when present. Live calls require owner authorization. The following screenshots use deterministic local fixtures.

![Brain Gym generation](images/c00351-generation.png)
![Brain Gym human response](images/c00351-human.png)
![Brain Gym evaluation](images/c00351-evaluation.png)
![Brain Gym completion](images/c00351-completion.png)

See [acceptance](ACCEPTANCE.md) for manual review and [workflow authoring](WORKFLOW_AUTHORING.md) to build circuits.

## Provider runtime limits and troubleshooting

Open **Providers**, select a profile and expand **Advanced · Runtime limits**. Time values are whole seconds from 1 to 3600. The optional maximum output tokens value is a whole number from 1 to 131072. Leave it empty for the provider default. New and legacy profiles default to 60 seconds for both timers.

For a local LM Studio model, a starting point is a 300-second request deadline, 120-second stream inactivity timeout and provider-default output limit. Adjust these for the model and machine. A longer deadline can allow more resource use.

1. Read the failure in the Operator Dock. Open **Provider evidence** and inspect the error code, elapsed time, limit and partial output. The console records the terminal error.
2. For REQUEST_DEADLINE, inspect total duration and consider a longer deadline or shorter generation. For STREAM_INACTIVITY, check model loading and generation activity in LM Studio. Role and keepalive messages do not reset inactivity.
3. For PROVIDER_CONNECTION, check the endpoint and whether LM Studio is listening. For PROVIDER_RESPONSE, check the provider status and supported parameters. For INVALID_STREAM, inspect the provider's streaming compatibility and finish behavior. Stop produces CANCELLED.
4. Save any intended profile changes and review the call count before running again. A new run makes new requests. There is no automatic retry.

See [manual acceptance](ACCEPTANCE.md) for the owner-authorized LM Studio procedure.

For an environment-managed profile, set the optional runtime limit environment variables before starting the server. The dialog displays the effective values. See [API](API.md) for variable names and ranges.

## Working with grouped circuits

The Operator Dock continues to show the authored task and result while frames organize the canvas. Use Results to browse recorded member outputs. Select a frame header to inspect its summary or edit its settings. Select a member node to inspect its controls and evidence. See [Group Frames](GROUP_FRAMES.md) for creation, movement and clipboard instructions.

## Monitor Mode

Choose Monitor Mode in the top bar to hide graph editing controls. Use the status strip to open the Operator Dock or events. Return to the editor to change inputs or configuration. Human requests still require an explicit response. See [Monitor Guide](MONITOR_GUIDE.md).

## Node Focus

Use the arrow in a component header or double-click the header to open Node Focus. Close it with the visible close button or Escape. The canvas remains mounted and retains its viewport and selection. Text edits in Node Focus autosave through the workflow revision mechanism. Inference shows recorded inputs, current settings and actual output separately. Open the recorded configuration disclosure to inspect the settings used for that execution.

Human requests can be reviewed and answered in Node Focus. Closing it leaves the request pending and preserves the draft in the current workspace. Submit, approve, reject and cancel remain explicit actions.

## Result navigation and comparison

Open Node Focus from a component header or the Node tab. Previous and Next browse recorded results for that component. Follow latest is optional. Compare results opens two independent selectors covering the workflow's recorded components and runs. The comparison displays stored text and offers recorded inputs and configuration disclosures. Selecting a result never runs a model. Private values require an explicit reveal.

## Generation controls

Open Node Focus on a settings component to expose numeric or Boolean inputs. Connect a source on the canvas. Local values remain editable as fallbacks. Operator Dock input controls for these fields can be exposed explicitly. See [Inference configuration](INFERENCE_CONFIGURATION.md).

## Desktop shell and Node Library

Use the navigation rail for Workflows, Nodes, Prompts, Models, History and Operator. The tab strip creates, closes and switches workflows. Its overflow menu lists hidden tabs. Choose Graph or Monitor Mode in the canvas selector. The adjacent fullscreen button retains the current workflow and run.

Open Nodes to browse the registry. Preview is the default and List is available for compact browsing. Search by description, tag, category or port type as well as name. Expand categories, bookmark components and open Details to inspect usage and limits. Click a component to add it or drag it to the desired canvas position. Drag a handle to empty canvas and select a compatible port to create a wire. Configurable inputs require the labeled exposure action.

Select a node or frame and open Actions, or right-click it for contextual operations. The canvas bottom-right controls handle zoom, fit and technical tools. Workflow actions contains import and export. Pending human actions remain available through the Operator Dock.

## Feedback and attempts

Use Focus scope on a dashed Feedback Loop frame to inspect its body. The header shows the current iteration and limit. Respond through the Operator Dock or the existing human view. Previous answers are expandable. Open an evaluator in Node Focus and choose Iteration history to inspect each recorded result. See [Brain Gym v2](WORKFLOW_DEMOS.md#brain-gym-v2--adaptive-training).

## Adaptive human interaction

When a run waits, the Operator Dock opens the current task, feedback, available actions and any configured input fields. Choose an enabled action to continue. Required fields must be filled first. Use Go to waiting node or Node Focus to inspect the same request on the canvas. Previous interactions remain expandable. Closing a view leaves the run waiting. Unsent drafts survive view switching and are discarded on browser reload. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## Navigating a large circuit

Use Navigate for active, waiting, failed and selected components. Locate on canvas from Results preserves the viewed run. Canvas following is opt-in and stops on manual navigation. See [Graph navigation](GRAPH_NAVIGATION.md).

## Personal Knowledge

Use **Knowledge** to manage profiles and imported text copies. Source selection is available in Node Focus and on the canvas. Private sources require explicit selection. External transfer requires a separate run authorization. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).


## C004.2 Know Thyself

Start an interview from a Knowledge profile. Bind a provider, run the circuit and use the Operator Dock to answer or finish. Review and select changes before saving, then open the profile from the completion action. See [Know Thyself](KNOW_THYSELF.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

## Conversation workspace

Use **Conversation** to open the workflow's viewer beside the usual workspace navigation. **Back to graph** returns to the circuit. Choose a recorded session from the Session list. Use the response menu to expand, copy or locate its source on the canvas. Open Session details for the technical status and call count. Private content requires explicit disclosure.

MultiChat keeps responses aligned by round. Toggle recipient chips or choose All before sending. The single-participant messenger selects its recipient automatically. Enter sends and Shift+Enter adds a line. Session actions contains End session when available. Stop run cancels active work. Drafts survive switching between the graph and conversation while the workflow remains open. Scroll up to read older messages and use Jump to latest to resume following.

## Use a described workflow

Choose **Templates** to browse examples. Read the purpose and requirements before opening one. Open **Operator** beside the canvas to see the workflow guide. Use **Workflows** to find saved projects.

1. Select a configured provider in the dock. Use **Configure providers** to add one. Configure any local knowledge sources shown in the dock.
2. Edit the exposed inputs and wait for the local readiness check. Choose **Run** in the top bar when ready. Opening a template and checking readiness make no model calls.
3. Respond to any **Action required** request. Read the final result in Operate or open Results to inspect intermediate components. Use **Locate active component** during execution.
4. Open **How to use this workflow** for steps, limitations and links to actual nodes and groups. Locate a destination on the canvas or inspect its configuration. The canvas remains editable in Graph presentation.

Copium Detector compares the decision with facts and selected profile sections. The logic, bias and values audits feed the final assessment. To compare without personal principles, disconnect the principles source in the guide, run again and compare the recorded results. Reconnect it to restore the original wiring. Changing a connection edits the workflow and autosaves. Private external transfers still require separate authorization.

Readiness checks use the saved local graph and resources. A ready workflow can still fail at the provider or during execution. Inspect failure diagnostics and the actual request through Results or Node Focus.

## First circuit

Open **Templates**, then choose **Hello Intelligence**. Search and filter the examples by purpose. Expand **Inputs and results** for requirements and expected output. Open **Operator** to use the dock, configure and select a provider, edit **Your question**, then run when ready. Each run sends data to the selected provider. Read the result in Operate or expand **How to use this workflow** to inspect the actual graph.

For a blank circuit, use **Browse nodes** to add Text Input, LLM Inference and Markdown Viewer. Connect the text output to the model input and the model response to the viewer. Select a provider before running. Save reusable configuration from Node actions and find the copy in Nodes. See [Component Workshop](COMPONENT_WORKSHOP.md) for limits.

## Inspecting a component

Select a component and choose **Inspector** at the bottom of the canvas, or use its **Inspect** action. The right panel opens **Inspect** with the selection's settings. Expand Sampling or Generation and reasoning for optional values. Connections shows upstream sources. Use **Open Node Focus** for detailed editing and recorded inputs and outputs.

Use **Operate** for the workflow's exposed inputs and human actions. **Results** selects recorded component output and can follow the run. Selecting a canvas component while reading results keeps the Results view open. **Inspect error details** opens the recorded failure evidence. Locate a failed component before changing its settings, then run explicitly when ready. A skipped downstream component is not an independent failure.

For a group, select its frame to focus or edit it. Shift-select components to create a group from the selection. Close the right panel with its close button and reopen it using Inspector or Operator.

## C005.3.2 contextual right panel

Select a node, group or wire to open its properties. Selecting another object updates Inspect immediately. Click empty canvas to close Inspect, or use × to close it while retaining the selection. Drag the divider or use its arrow keys to resize. Long fields and inference settings open on demand.

Use **Open Node Focus** for detailed editing and recorded evidence. The **Operator** control opens the separate Operate view for author-exposed inputs and results. The top bar owns Run and Stop. See the [C005.3.2 review](C005_3_2_REVIEW.md) for the action changes and acceptance procedure.

## Node properties and connections

Inspect and Node Focus show the current component purpose, ordered input sources,
output destinations and loop limits. Disabled wires remain visible in the summary.
Select a source button to locate it on the canvas. A local fallback is used when
its override is disconnected or disabled. Open **Saved local fallback** to
inspect or edit it. Sampling and generation settings remain collapsed initially.

Human message takes its task and actions from the connected specification.
Its state and progress fields control presentation. Loop State has no editable
configuration. Its initial source, outputs and loop scope appear in the
connection summary. Recorded run configuration remains available separately in
Node Focus. Structured inference displays committed JSON on the canvas, and
Results and Focus provide recorded evidence. Private values retain their reveal
controls.

The first edit to legacy Operator controls preserves the other nodes' effective
defaults in the workflow. Explicit empty exposure lists continue to hide
controls. See the [P1 review](NODE_PROPERTIES_P1_REVIEW.md).

## Chat branching and context transfer

Use a message menu to branch or discuss alongside. Select fragments across chats and review them before creating a new conversation. See [Branching and Context Transfer](CW_BRANCHING_CONTEXT_TRANSFER.md).

## Conversation navigation

For the in-view conversation tree, source-message navigation and deletion review, see [Conversation navigation](CONVERSATION_NAVIGATION.md).
