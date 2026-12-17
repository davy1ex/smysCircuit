# SMYS Circuits

<img src="apps/web/public/favicon.svg" width="64" height="64" alt="SMYS Circuits S-circuit logo" />

SMYS Circuits is a local visual workspace for wiring, running and inspecting explicit LLM workflows. It supports typed connections, ordered context, reusable prompts, scoped execution, pins, streaming inspection, visual Group Frames and portable definitions. Editable examples cover inference, explicit inputs, controlled comparisons, human interaction and Intellectual Department. Context Laboratory is available under Diagnostics. [Copium Detector](docs/COPIUM_DETECTOR.md) provides a reusable four-call decision audit.

## Launch

Use Node 24 and npm on macOS, the verified development environment.

```sh
npm ci
npm run build
npm start
```

Open [SMYS Circuits](http://127.0.0.1:4317). Configure a provider under **Providers** using an OpenAI-compatible base URL, exact model ID and optional bearer key. The adapter appends /chat/completions. Trust external destinations explicitly. Select the local provider on the inference or model source node. Run authorizes bounded inference. Test connection separately authorizes one request. Editing and importing never call a provider.

Data defaults to ~/.thinking-circuits. CIRCUITS_DATA_DIR selects a dedicated owner-only directory and PORT selects the loopback port. An optional read-only environment profile uses CIRCUITS_PROVIDER_ENDPOINT, CIRCUITS_PROVIDER_MODEL and optionally CIRCUITS_PROVIDER_KEY. Keep keys out of shell history.

## Workspace

Use New to create a circuit or open an example. See the [workflow demos](docs/WORKFLOW_DEMOS.md) for the full inventory, provider setup and manual acceptance checklist. Drag node headers, connect handles or use the keyboard-accessible port buttons. Double-click empty canvas to add a component, or press / to search the library. Select a wire to toggle it, including with T. Cmd/Ctrl+S flushes saves and Cmd/Ctrl+Enter runs. Select a node for inspection, scoped runs, replay and eligible pins. The inspector shows inputs, outputs, execution details and the raw logical request. The console displays recorded events.

Human Interlock pauses for approval, editing, rejection or an answer. Brain Gym requires a human answer. A waiting run occupies the single execution slot and survives server restart. Stop cancels only the owning workflow’s run.

Use **Workflows** to open, rename, duplicate or delete stored circuits. Tabs keep independent edits and viewports. Closing a tab preserves its workflow. Use Shift-click or Cmd/Ctrl-click to select nodes, then Cmd/Ctrl+C and Cmd/Ctrl+V to reuse them across tabs. Cross-workflow provider references require local selection. Run remains globally sequential, and background runs continue when switching tabs. Export includes embedded text. Review it before sharing.

For the Russian-language friend-lateness demonstration, open **New → Controlled Amnesia — Late Friend**. See the [demonstration guide](docs/WORKFLOW_DEMOS.md#15--controlled-amnesia-late-friend) for the opinion wires and comparison steps.

## Develop and verify

```sh
npm run dev
npm run check
npm run build
npm run test:e2e
```

Development serves the UI on 127.0.0.1:5173 and API on port 4317. Tests use isolated data and deterministic loopback fixtures. Browser tests require Chrome or Playwright Chromium. No live inference is part of the default suite.

## Documentation

- [Architecture](docs/ARCHITECTURE.md), [audit](docs/ARCHITECTURE_AUDIT.md), [technical debt](docs/TECHNICAL_DEBT.md)
- [Domain model](docs/DOMAIN_MODEL.md), [execution](docs/EXECUTION.md), [state](docs/STATE_MANAGEMENT.md), [data protocol](docs/DATA_PROTOCOL.md)
- [Operator guide](docs/OPERATOR_GUIDE.md), [workflow authoring](docs/WORKFLOW_AUTHORING.md)
- [Component contract](docs/COMPONENT_CONTRACT.md), [development guide](docs/COMPONENT_DEVELOPMENT.md), [catalog](docs/NODE_CATALOG.md)
- [Persistence](docs/PERSISTENCE.md), [API](docs/API.md), [security](docs/SECURITY.md), [workflow format](docs/WORKFLOW_FORMAT.md)
- [Human interaction](docs/HUMAN_INTERACTION.md), [workflow demos](docs/WORKFLOW_DEMOS.md), [recording plan](docs/RECORDING_PLAN.md)
- [Feature matrix](docs/FEATURE_MATRIX.md), [testing](docs/TESTING.md), [status](docs/STATUS.md), [handoff](HANDOFF.md)
- [Roadmap](docs/ROADMAP.md), [PRD](docs/PRD.md), [design](docs/DESIGN.md), [UX](docs/UX.md), [video scenarios](docs/VIDEO_MVP.md)
- [Brand assets](docs/branding/README.md)
- [Agent contract](AGENTS.md), [contributing](CONTRIBUTING.md), [decisions](docs/DECISIONS.md), [acceptance](docs/ACCEPTANCE.md), [changelog](CHANGELOG.md)

Source extensions require manual review and registration and run with local OS permissions. The license holder and publication approval remain pending. See [LICENSE.template](LICENSE.template).

## Operator Dock

Toggle **Operator dock** on the workspace rail to read and edit beside the canvas. Follow Run tracks execution, and Selected Node shows declared presentations for the current selection. Configure exposure in **Inspector → Settings → Operator controls**. Pending human actions open the dock and require an explicit submission.

See the [operator guide](docs/OPERATOR_GUIDE.md) for screenshots, troubleshooting and examples. Workflow authors can use the [authoring guide](docs/WORKFLOW_AUTHORING.md). Coding agents should start with [AGENTS.md](AGENTS.md).

## Group Frames

Select nodes and choose **Group Selection** to organize the canvas. Frames move their explicit members and support copying across workflows. Open **Intellectual Department** from New for the five-section recording example. See [Group Frames](docs/GROUP_FRAMES.md) for editing, serialization and limits.

## Monitoring a circuit

Use Monitor Mode to observe a running circuit on the existing canvas. The [Monitor Guide](docs/MONITOR_GUIDE.md) covers controls and recording with Genesis Machine.

## Interactive workspace

Use the component header arrow for full-screen editing and reading. Browse and compare stored results without starting inference. See the [interactive workspace guide](docs/INTERACTIVE_WORKSPACE.md) for acceptance steps and screenshots.

## Inference controls

Use Temperature Bench from New to explore typed generation settings. See [Inference configuration](docs/INFERENCE_CONFIGURATION.md) for provider compatibility, precedence and manual verification.

## Node Library

Open Nodes on the navigation rail to browse registry-derived previews or a compact list. Search by description, tag or port type, bookmark components, inspect their details, and click or drag to add them. Drag a connection into empty canvas to discover compatible components. See the [operator guide](docs/OPERATOR_GUIDE.md#desktop-shell-and-node-library) and [component contract](docs/COMPONENT_CONTRACT.md#component-metadata-and-discovery).

## Conditional execution

Use Conditional Route, Branch Merge and bounded Feedback Scopes for explicit branching and repetition. Brain Gym v2 demonstrates durable retries and iteration history. See [Conditional execution](docs/CONDITIONAL_EXECUTION.md) and [workflow demos](docs/WORKFLOW_DEMOS.md).

## Adaptive interaction

Open **New → Brain Gym v3 — Adaptive Tutor** or **Adaptive Interview** to explore workflow-defined human actions. Both examples require a configured trusted provider. They interpret one free-text submission at a time and retain accepted preferences. See [Adaptive interaction](docs/ADAPTIVE_INTERACTION.md) and [C003.10.1 acceptance](docs/ACCEPTANCE.md#c003101-adaptive-interaction).

## Complex circuits

Use Navigate, frame focus and the optional overview map to inspect large graphs. See [Graph navigation](docs/GRAPH_NAVIGATION.md).

## Personal Knowledge

Open **Knowledge** to manage local profiles and explicitly imported text files. Connect individual sections or file copies through Context outputs. The three C004.1 examples create fictional resources on opening. See [Personal Knowledge](docs/PERSONAL_KNOWLEDGE.md).


## Know Thyself

[Know Thyself](docs/KNOW_THYSELF.md) opens an adaptive personal knowledge interview from Knowledge. Review and approve changes before saving a reusable profile.

## C005.1 programmable conversations

See [Programmable Conversations](docs/PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](docs/CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.
