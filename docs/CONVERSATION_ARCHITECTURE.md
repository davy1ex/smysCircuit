# C005.1 targeted conversation audit

Baseline 73e3ee8, clean main. Reviewed the contracts, registry, graph validation, execution engine, provider adapter, human interaction and existing workspace.

| Capability | Finding |
|---|---|
| Provider messages | Already supported by contracts/data.ts and request.ts. Only user and assistant roles, ordered, maximum 100. No participant identity or delivery metadata. |
| Attributed conversation events | Contract extension needed. Keep events distinct from provider messages; serialize other participants as attributed user data. |
| Multiple histories | Supported by composition using explicit structured loop state and deterministic projections. No implicit memory. |
| Routing | Conditional routes select branches, but cannot validate participant recipient sets. A generic deterministic append and projection are needed. |
| Execution | engine.ts commits validated artifacts, runs sequentially against frozen snapshots, persists human requests and loop continuations, cancels active calls and interrupts active work on restart without replay. Loop limits and model budgets already apply. No scheduler changes needed. |
| Human input | Adaptive Interaction supports explicit actions and text fields, durable single-use responses. End is a workflow action. Arbitrary interruption within inference requires Stop and cancels the run. |
| Presentation | Operator Dock, Node Focus and result history consume attempts and snapshots. A reusable conversation renderer can project committed events and actual partial outputs. No independent state store is needed. |
| Configuration | Edits affect subsequent snapshots only; a waiting run continues its original definition. Provider binding edits likewise do not change the snapshot. |
| Privacy | Engine propagates private input metadata through outputs; connected knowledge is frozen and external private transfers require plan authorization. Runtime data stays out of portable definitions. |

## Minimal design

Use bounded structured JSON for versioned conversation state. Registered append validates stable participant IDs and recipients and preserves immutable event order. Projection selects only addressed or authored events for one participant and emits existing messages plus the current text request. Other participants are attributed in user data, never system instructions. The graph wires state between operations and around existing feedback scopes. Explicit recipient selection is validated before inference. Independent participants receive only human-addressed events; shared participants receive explicitly addressed responses.

Extend the existing renderer contract for conversation state and render it from recorded inputs and actual execution attempts. Use existing Adaptive Interaction, loop state, field extraction, LLM and Boolean components. No new capability, provider API, execution engine, parallelism or background task. State is bounded by the existing 256 KiB artifact limit and provider message limits; exceeding limits fails without truncation. Session continuation requires deliberate state transfer into a new definition/run.

## C005.1 acceptance verification

The conversation workspace opens from the canvas toolbar, viewer card or Operator Dock. It uses the existing run, human interaction and cancellation lifecycle. The viewer fetches the recorded graph for a run so later edits cannot change attribution or topology in historical sessions. Participant panels derive status from actual attempts and committed events. Switching views does not start execution.

The template opening dialog binds the existing provider to the shared demo-model alias. Individual inference nodes remain editable. Group frames and graph positions are presentation metadata. The four portable files contain no provider credentials, runtime data or local knowledge references.

The integration test captures actual requests to a loopback streaming fixture. It checks multi-turn memory, selected delivery, private knowledge isolation, shared responses, restart of a waiting interaction, cancellation and bounded completion. The browser test exercises template binding, editing, presentation switching and request inspection. These checks do not establish live model quality.

## C005.1.1 presentation

The browser reads the recorded run graph, selects committed conversation state from upstream attempts, and groups events by their recorded turn. Participant cells match responses by sender and attempts by node and iteration. The graph's explicit projection-to-inference connection identifies the model attempt. Historical events remain visible in sequence. The shared timeline uses the same state and renders actual partial attempts separately.

The existing adaptive interaction submits the same action and values through the durable single-use endpoint. Drafts and recipient preferences live in the editor's transient UI state. Session selection is a presentation preference. None of these values modifies a workflow definition, request history or execution snapshot. The workspace and canvas share execution state. The compact composer applies to the recognized conversation specification shape and falls back to generic adaptive controls otherwise. Custom topologies without a direct projection-to-model wire may have limited per-participant attempt status attribution.
