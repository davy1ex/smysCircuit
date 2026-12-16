# Operator guide

Thinking Circuits operates a saved circuit from the same workspace used to build it. Start with [workflow demos](WORKFLOW_DEMOS.md) or open **Workflows → Examples**. Examples do not run on opening. Configure and bind a trusted provider before an authorized run.

## Workspace surfaces

| Surface | Use |
|---|---|
| Circuit editor | Connect typed ports, edit node configuration, select nodes and observe execution on the canvas. |
| Operator Dock | Read and edit declared presentations beside the canvas, follow a run and respond to pending human actions. |
| Inspector | Select a node and inspect Settings, Inputs, Execution, Outputs, Raw or Circuit. Raw shows the recorded logical provider request and available error details. |
| Console | Review recorded execution events. Select an event to locate its node. |

The dock uses the same graph, run and human action handler as the editor. It does not start a run when opened. See [state management](STATE_MANAGEMENT.md) for ownership and persistence.

## Open and navigate

1. Toggle **Operator dock** on the left workspace rail. Drag the divider to resize or focus it and use the left and right arrow keys.
2. Use **Maximize** for long reading and **Restore** to return to the split view. Close with the dock's × or the rail toggle.
3. **Follow Run** shows the current observed component, readable input, streaming text and committed results. **Locate on canvas** moves the canvas only when requested.
4. **Selected Node** follows canvas selection. It shows declared field editors and results for that component, even when they are not exposed in the prepared interface. Open the disclosures for system instructions, documents and messages. Unsupported fields remain in the editor.

Width, visibility and mode are stored per workflow in browser storage. Canvas selection and viewport belong to the editor. Unsent human drafts survive selection and open-tab switching while the editor remains mounted. Reloading or closing the workflow tab discards drafts.

## Read and edit

Edit exposed text in the dock or select its source in the editor. Expand opens a larger text editor. **Save text** updates the local configuration through autosave. For system prompts, select the System Prompt node or the LLM's system field in Selected Node. A connected system port overrides the inline fallback. Prompt Library loads a copy of text into a supported field.

During a run, streaming text is labeled **uncommitted**. A completed result is labeled committed. Expand a Markdown result to read tables, code or math and switch to source view. Copy and download are explicit actions. Historical and stale labels identify results from an earlier run or definition revision. Inspect the node's Inputs and Raw tabs for the actual recorded data. Opening a disclosure may reveal private context, so check the screen before sharing it.

## Human actions

A new pending request opens the dock and shows an **Action required** banner. It stays available in either mode. Use **Go to waiting node** to locate the node. Read the full proposal or question before acting.

- Approval offers **Approve original** or **Reject**.
- Review & Edit also offers **Approve edited** after editing the task.
- Human Response accepts an independent answer through **Submit answer** or allows **Cancel**.

Typing does not submit. The server validates each action once against the pending workflow, run and request. A waiting run occupies the global execution slot. Stop cancels the owning run. See [human interaction](HUMAN_INTERACTION.md).

## Configure presentations and troubleshoot

Select a node, open **Inspector → Settings → Operator controls**, and choose declared controls. Set labels, order and optional collapsed results. These settings are saved with the workflow. See [component contract](COMPONENT_CONTRACT.md) for supported control kinds. An empty exposure list hides prepared controls for that node. Legacy workflows with no exposure settings anywhere receive safe defaults for ordinary text input and model responses.

If controls are missing, check the selected mode and the node's manifest controls. Selected Node can inspect supported presentations without prepared exposure. A provider selector and interaction mode remain editor fields. Human requests appear while waiting regardless of exposure.

If execution fails, read the dock's failed component and primary error. **Provider evidence** opens Raw in the inspector. Partial output is uncommitted and downstream skipped nodes are consequences. A timeout can occur while a stream is still producing text. Review the [runtime diagnosis](C003_5_1_DIAGNOSIS.md). A new Run makes new calls, so inspect the cause and budget before starting again.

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
