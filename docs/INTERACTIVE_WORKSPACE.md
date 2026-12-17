# Interactive workspace

## Surfaces

| Surface | Use |
|---|---|
| Canvas | Wire components, edit ordinary inputs, inspect bounded previews and observe status. |
| Node Focus | Expand a header arrow or double-click the header for substantial editing, reading and result comparison. Escape and Close return to the same canvas. |
| Operator Dock | Operate exposed controls while watching the graph, browse Results, or inspect the selected Node. |
| Monitor Mode | Observe the same run and graph with graph editing disabled. Human actions remain available. |

Text edits autosave through the workflow revision path. The smaller Expand Text dialog retains Save and Cancel. Focus edits autosave immediately. Neither editing nor browsing starts inference. A connected field remains supplied by its wire. The local component label can be edited in Focus under Component label.

## Results and human actions

Open a component and use Previous result or Next result to browse its recorded outputs. Follow latest is optional. Compare results selects two stored results from the workflow. Choose each side explicitly and open Recorded inputs or Recorded configuration to inspect its evidence. Failed partial output is uncommitted. Private values require disclosure. Compare does not call a provider.

For a waiting human component, open Focus and read the complete proposal or question. Edit the answer or review draft and use the explicit action. Closing Focus leaves the request pending. The draft is shared with the canvas and dock in the mounted workflow. The server validates single-use actions.

## Manual acceptance

1. Open Hello Intelligence. Write a long request on the canvas, expand the Task header and edit in Focus. Close with Escape, wait for Saved and reload to verify persistence.
2. With an approved provider, explicitly Run. Open LLM Focus while it streams and read the full result after completion. Refine the request and run again. Browse both results and compare their recorded configurations.
3. Open ChatGPT Disassembled and inspect the separate system, context and messages components. Verify connected fields cannot override their wires.
4. In Controlled Amnesia toggle the context wire, run again and compare the blind and context-aware results. Inspect each recorded input.
5. In I Didn't Ask You To review the proposal in Focus. Test approval, edited approval and rejection in separate runs. In Brain Gym type a substantial answer, close and reopen Focus, then submit and inspect feedback.
6. In Intellectual Department fit the graph, zoom in and out with a physical trackpad, pan and select nodes. Confirm titles, connections and selection remain stable near the detail threshold. Repeat with mouse and keyboard.
7. In Genesis Machine enter Monitor Mode and explicitly Run. Inspect real streaming and committed previews, progress and unknown usage. Capture a completed view and review results. Each full run makes eight calls. Obtain owner approval before any live inference.

## Extension examples

The [manifest contract](../packages/contracts/src/index.ts) declares fields, ports and supported operator controls. The [shared field editor](../apps/web/src/shared/config-editors/field.tsx) handles supported kinds. The [circuit shell](../apps/web/src/features/circuit-node/index.tsx) renders the canvas and [Node Focus](../apps/web/src/features/node-focus/index.tsx) consumes the same manifest and attempts. [HumanInteraction](../apps/web/src/entities/human-interaction/index.tsx) owns action controls and shares drafts through its provider. [Result history](../apps/web/src/shared/result-history/index.ts) references stored runs and nodes. New specialized widgets require reviewed frontend changes.

## Fixture evidence

The [browser test](../tests/e2e/interactive-workspace.spec.ts) captures the following views using deterministic loopback responses.

- [Canvas input](images/c0038-canvas-input.png) and [full-screen text](images/c0038-fullscreen-text.png)
- [LLM inspection](images/c0038-fullscreen-llm.png) and [human response](images/c0038-fullscreen-human-response.png)
- [Comparison](images/c0038-controlled-amnesia-comparison.png)
- [Department overview](images/c0038-department-overview.png) and [working view](images/c0038-department-working.png)
- [Genesis streaming](images/c0038-genesis-streaming.png) and [completed](images/c0038-genesis-completed.png)

These captures demonstrate fixture-backed behavior. Physical trackpad and live-model acceptance remain with the owner.

The [refinement comparison](images/c0038-comparison.png) shows two actual fixture-backed runs with their recorded configurations and inputs. The [Controlled Amnesia comparison](images/c0038-controlled-amnesia-comparison.png) shows two components from one run. The fixture responses are illustrative test data and do not establish model quality.

## C003.9 controls

Number and Boolean edit typed values. Sampling and Inference Settings use the same editors in Focus and the Operator Dock. Focus exposes declared parameter inputs and displays connected sources. Recorded generation can be opened in result comparison.

## Desktop shell integration

The Node Library and contextual Actions menu use the same editor state as Node Focus. Direct expansion controls remain on component cards. Library details and previews never create executable nodes. Use the canvas presentation selector to switch Graph and Monitor while retaining selection and viewport.

## Iteration history

Node Focus offers an Iteration history selector for repeated invocations. Each entry reads the committed artifacts and recorded inputs of that invocation. Results and Compare results use the same stored evidence. Loop-dependent nodes require a complete workflow run for execution.

## Adaptive interaction surfaces

Canvas, Operator Dock and Node Focus render the same pending specification and share drafts. Action submission is explicit. Long task and feedback content scrolls, and action controls remain reachable. Previous interactions show recorded choices. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## Canvas location

Locate a result on the canvas from Results or Node. The selected run remains unchanged. See [Graph navigation](GRAPH_NAVIGATION.md).
