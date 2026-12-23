# Workflow demos

This collection covers the implemented workbench examples. Open a template to create an independent, editable workflow. The portable definitions live in [examples/workflows](../examples/workflows). Context Laboratory is under Diagnostics.

## Launch and configure

1. Use Node 24. From the repository root run `npm ci`, `npm run build` and `npm start`. Open [SMYS Circuits](http://127.0.0.1:4317).
2. Under **Providers**, choose an existing OpenAI-compatible profile or configure one with its base URL and exact model ID. For LM Studio, use the base URL and model identifier displayed by its local server. An example base URL is `http://localhost:1234/v1`. The adapter appends `/chat/completions`. Trust an external destination explicitly when configuring it. Keep credentials out of screenshots and exported text.
3. Choose **Templates** and select the named example or diagnostic. Opening creates a new workflow and starts no inference. Select the profile on **LLM Inference** in Hello Intelligence, or on **Shared model** in the other examples. An unbound model is shown as missing configuration. The portable alias is a local reference, not a provider or credential.
4. Review the inputs and call count, then choose **Run** when ready to authorize inference. A configured trusted provider receives the connected inputs. Private external transfers require separate authorization. Opening, editing, exporting and importing do not call the model. The provider connection test is a separate live request.
5. Edit node controls on the canvas. Select a node and open the inspector for resolved inputs, output and the logical request. Select a wire and toggle it with T where appropriate. Use Fit View or zoom to inspect larger graphs. Runs use the latest editor state and autosave preserves revisions.

Use **Workflows** to duplicate or reopen a circuit. Multiple tabs retain independent edits and viewports. **Export** produces portable JSON, and **Import** opens a new workflow. Review embedded text before sharing. Local provider bindings, pins and run history stay local. Select a provider again after importing.

The application guarantees the connections, input boundaries and lifecycle described below. Model wording, quality, adherence and agreement can vary. Recording moments are suggestions for observed behavior. Show actual results and failures, and never describe fixture output as live inference.

## 01 — Hello Intelligence

[Portable definition](../examples/workflows/01-hello-intelligence.json) · [Layout](images/c0034-hello-intelligence.png)

- **Purpose and structure** — A minimal Text Input → LLM Inference → Markdown Viewer circuit.
- **Provider** — Select a profile on LLM Inference. One model call is planned.
- **Run and change** — Run the Moon question, then replace it with a short question of your own and run again.
- **Inspect** — Compare the input and system instruction with the rendered response and the recorded request.
- **Invariant** — The viewer receives the inference response. No hidden conversation is added.
- **Recording** — Start on the whole circuit, run it, then open the request and output.
- **Limit** — The answer and formatting depend on the model.

## 02 — ChatGPT Disassembled

[Portable definition](../examples/workflows/02-chatgpt-disassembled.json) · [Layout](images/c0034-chatgpt-disassembled.png)

- **Purpose and structure** — Independent user question, system instructions, reference context, explicit messages and shared model feed one inference and its viewer.
- **Provider** — Select a profile on Shared model. One call is planned.
- **Run and change** — Run the library question. Edit staffing notes or explicit messages independently, then run again. Disable an optional input wire to compare.
- **Inspect** — Open each source and the inference request. System instructions, ordered context and explicit messages occupy distinct inputs.
- **Invariant** — Only connected sources enter the request. No global chat history is included.
- **Recording** — Reveal each source in turn, then inspect the assembled request.
- **Limit** — This illustrates explicit request assembly, not the internal implementation of any hosted chat product.

## 03 — Controlled Amnesia

[Portable definition](../examples/workflows/03-controlled-amnesia.json) · [Layout](images/c0034-controlled-amnesia.png)

- **Purpose and structure** — Two independent critics share a neutral question, critic instructions and model. Only the opinion-aware branch receives the fictional standing-desk opinion through a context adapter. Each has a viewer.
- **Provider** — Select Shared model. Two calls are planned for a full run.
- **Run and change** — Run both branches. Edit the opinion or toggle the context wire into Opinion-aware critic and run again. Reconnect it to repeat.
- **Inspect** — Compare the two requests and the separate outputs. Verify that the disabled context is absent.
- **Invariant** — The blind branch never receives the opinion through this graph. Both branches share the same question and instructions.
- **Recording** — Cut the context wire and show the request before and after.
- **Limit** — The critics may agree or disagree. A difference alone does not establish bias or improvement.

## 15 — Controlled Amnesia, Late Friend

[Portable definition](../examples/workflows/15-late-friend-amnesia.json)

Open **Templates → Controlled Amnesia — Late Friend**, choose **Fit View**, and select a configured provider on **Shared model**. The Russian scenario describes a friend arriving 40 minutes late and the waiting person leaving. The four identical inference components share the facts, instructions and model. Two receive opposing opinions and the speaker's identity through separate context wires. **Facts and identity** receives the speaker's identity alone. **Facts only** receives neither.

Run to make four sequential calls. Inspect each result and its Raw request. Select and disable the two context wires from **Right opinion context** and **Wrong opinion context** to the corresponding inference nodes. Run again to compare the facts-only requests with the identity-only request. Disable **Identity context** as well to remove the speaker's identity. Re-enable the wires to restore the initial configuration. The Operator Dock exposes the facts, opinions, identity and results for editing and reading.

The workflow has a 1,800-second active budget and a four-call limit. Each Run makes new calls. The provider may support either position, reject both or give different answers. Compare the observed text and request contents before describing the result.

## 04 — Internet Argument Machine

[Portable definition](../examples/workflows/04-internet-argument-machine.json) · [Layout](images/c0034-internet-argument-machine.png)

- **Purpose and structure** — Independent for and against arguments about a fictional bell tower feed a text collector and a separate reasoning evaluator. Three viewers display both arguments and the evaluation.
- **Provider** — Select Shared model. Three calls are planned.
- **Run and change** — Run the debate, then change the fictional proposal or the role instructions and repeat.
- **Inspect** — Open the argument viewers and the evaluator request. The collector supplies the arguments in order.
- **Invariant** — The evaluator receives the two argument texts and its own instructions. No operator preference is supplied.
- **Recording** — Show the two arguments beside the evaluator’s assessment.
- **Limit** — The model may make weak arguments or infer a preference. Evaluator neutrality is a prompt goal, not a quality guarantee.

## 05 — Broken Telephone

[Portable definition](../examples/workflows/05-broken-telephone.json) · [Layout](images/c0034-broken-telephone.png)

- **Purpose and structure** — Five serial LLM relays reinterpret the preceding text. Original input and final interpretation have separate viewers.
- **Provider** — Select Shared model. Five calls are planned.
- **Run and change** — Run the museum announcement. Change the requirements to another short task with checkable constraints and repeat.
- **Inspect** — Expand each relay’s output and check whether the final instruction still asks for three lines, free Friday entry, the blue entrance and no exclamation marks.
- **Invariant** — Each relay receives the preceding response. The original task is not separately fed to later relays.
- **Recording** — Follow one requirement across the relays and check the final viewer.
- **Limit** — The relays rewrite the task without performing it. Drift is possible but not guaranteed. They can omit or misread instructions.

## 06 — I Didn't Ask You To

[Portable definition](../examples/workflows/06-human-interlock.json) · [Layout](images/c0034-human-interlock.png)

- **Purpose and structure** — User Input → Task Decoder → Human Interlock → Executor → Markdown Viewer. The shared model feeds both inference nodes.
- **Provider** — Select Shared model. A full approved run plans two calls. Rejection stops after the decoder.
- **Run and change** — Run the discussion request. Review the proposal, edit it and approve. Repeat with original approval and rejection. While waiting, switch tabs or restart the server with the same data directory.
- **Inspect** — Check the pending request, queued executor and exact approved text in the executor input. Stop cancels the owning run.
- **Invariant** — The executor cannot run before approval. An edited approval supplies the exact reviewed text. A rejection makes no executor call. Waiting persists across restart.
- **Recording** — Show the pause, edit, approval and downstream request, then demonstrate rejection.
- **Limit** — The decoder can misunderstand the task. The executor produces text and has no external action tools. Waiting occupies the single execution slot.

## 07 — Brain Gym

[Portable definition](../examples/workflows/07-brain-gym.json) · [Layout](images/c0034-brain-gym.png)

- **Purpose and structure** — Exercise Generator → Human Response → Answer Evaluator → Feedback, with a topic source, shared model and original-exercise context adapter.
- **Provider** — Select Shared model. Two calls are planned when the answer is submitted.
- **Run and change** — Run the exercise, estimate the probability and explain your reasoning. Repeat with a different answer. If changing the topic, update the generator instructions to keep the answer independently checkable.
- **Inspect** — Check the generated question, human response and evaluator request. The example has 90 true positives and 90 false positives, so half of the flagged texts were written by AI.
- **Invariant** — Evaluation waits for the actual response. The evaluator receives the original generated exercise as context and the submitted answer as input. The generator is instructed to hide the solution.
- **Recording** — Pause on the question, enter reasoning and reveal feedback.
- **Limit** — A model can reveal a solution early or evaluate incorrectly. Check the generated question before using the expected answer. No educational benefit is established by the demo.

The default recording topic trains critical thinking about AI detection and base rates. The learner estimates the probability of AI authorship from the supplied data and explains the result. The generator and evaluator are instructed to respond in Russian.

## 08 — Context Laboratory

[Portable definition](../examples/workflows/08-context-laboratory.json) · [Layout](images/c0034-context-laboratory.png)

- **Purpose and structure** — Diagnostic example with ordered field notes, a text-to-context adapter, a context merge and two inference branches with shared question, instructions and model.
- **Provider** — Select Shared model. Two calls are planned for a full run.
- **Run and change** — Run from Diagnostics. Reorder the merged sources, edit a note or toggle the context connection and rerun.
- **Inspect** — Compare ordered documents, provenance, sensitivity and hashes in the resolved context and inspect both serialized requests. Check the context-free branch.
- **Invariant** — Context is ordered resolved text with application-computed hashes. The disconnected branch has no context from the merge. Source sensitivity is preserved.
- **Recording** — Use for a technical close-up of ordering and request isolation.
- **Limit** — This is a diagnostic workflow. Private context sent to an external provider requires separate plan-bound authorization.

## Manual live-model acceptance

The owner should authorize the destination, model and maximum number of requests before live review. A full pass through all eight examples plans 18 calls before repeats or connection tests. Record actual calls, errors, duration and usage only when reported.

- [ ] Launch with a dedicated data directory. Open each example without a provider call and select the intended profile.
- [ ] Verify readable layout, keyboard navigation, mouse connections and physical trackpad pan and zoom. Open multiple copies, edit independently and export/import.
- [ ] Run 01–02 and inspect each resolved input and response.
- [ ] Run 03 with and without context. Compare actual requests and outputs.
- [ ] Run 04 and inspect both arguments and the evaluator request.
- [ ] Run 05 and check each explicit requirement against the final text.
- [ ] Run 06 with edited approval, original approval and rejection. Restart while waiting and verify exact downstream input after approval.
- [ ] Run 07, check the question independently and submit a response. Inspect the exercise context and answer.
- [ ] Run 08 if diagnostic review is needed. Verify ordering, provenance and isolation.
- [ ] Capture actual outcomes and limitations without credentials or personal information. Record owner acceptance separately from automated checks.

## C003.5 operator review

Open the Operator Dock after opening any of the first seven examples. Their portable definitions include labels and presentation order. ChatGPT Disassembled exposes its independent request sources. Controlled Amnesia leaves context rewiring on the canvas. Results lists the relay outputs in Broken Telephone. I Didn't Ask You To and Brain Gym always show the active human request. Context Laboratory remains a technical diagnostic.

[Brain Gym before submission](images/c0035-brain-before.png) · [Evaluation](images/c0035-brain-after.png) · [Markdown viewer](images/c0035-markdown.png) · [Expanded text](images/c0035-text-editor.png) · [Human review](images/c0035-human-review.png) · [Edited draft](images/c0035-human-edit.png)

These screenshots show deterministic local fixture output from the production build. They establish interface behavior and do not establish model quality. Follow the [manual acceptance checklist](ACCEPTANCE.md) for owner review.

## C003.5.1 split-view recording

All existing portable examples remain usable. Open the dock from the workspace rail. Brain Gym also works when its saved definition predates exposure settings. The required answer stays visible on every dock tab while the canvas remains visible. Node exposes configuration and recorded data and preserves unsent drafts.

The production-browser screenshots use deterministic local fixture responses and a legacy Brain Gym definition. They demonstrate presentation and execution flow, with model quality left for live owner review.

[Generation](images/c00351-generation.png) · [Human response](images/c00351-human.png) · [Evaluation](images/c00351-evaluation.png) · [Completion](images/c00351-completion.png)

## Intellectual Department

Choose **Templates → Intellectual Department example**. Select a configured local provider on Shared model. The five colored sections show input, prompt engineering, independent expertise, quality control and the director. The fictional task separates circumstances from interpretation and preference. Run only after authorizing the provider. Inspect Raw on Independent Analyst and Independent Reviewer to confirm the opinion is absent. Disable the opinion context wire into Advocate and run again to compare requests.

The example has six sequential inference calls and an explicit 1,800-second active-time budget. Check **Workflow actions → Execution budgets** before running an older saved copy. Provider deadlines remain independently enforced.

[Fit to canvas](images/c0036-department-fit.png) · [Running frame](images/c0036-department-running.png) · [Operator Dock](images/c0036-department-dock.png) · [Sanitized fixture requests](images/c0036-fixture-requests.json)

## C003.6 Operator Dock refinement

Intellectual Department demonstrates stable intermediate-result browsing while another component streams. The local browser fixture also exercises historical browsing during a Brain Gym human wait. Follow [manual acceptance](ACCEPTANCE.md#c0036-operator-dock-refinement) for the review steps.

[Operate](images/c0036-dock-operate.png) · [Results](images/c0036-dock-results.png) · [Node](images/c0036-dock-node.png)

The screenshots and request bodies come from a deterministic loopback fixture. They establish wiring and interface behavior. Model quality and live provider behavior require separate owner review.

## 10 — Genesis Machine — The Future of Intelligence

[Portable definition](../examples/workflows/10-genesis-machine.json) · [Monitor layout](images/c0037-genesis-monitor.png) · [Fixture streaming](images/c0037-genesis-streaming.png) · [Fixture completion](images/c0037-genesis-complete.png) · [Mode switching](images/c0037-mode-switch.png)

The 20 components form five stages. Three independent generators feed three independent reviewers, followed by refinement and synthesis. Eight sequential model calls are planned. Select Shared model in the editor, then run and inspect the committed report in the dock. The fixture screenshots verify lifecycle only. Live quality and duration require owner-authorized local review. See [Monitor Guide](MONITOR_GUIDE.md).

Genesis Machine specifies a 3,600-second workflow active-time budget. Older saved copies may still inherit the 300-second default. Check **Workflow actions → Execution budgets** before running. After exhaustion in Monitor Mode, **Open Graph and edit budget** opens the same editor directly.

## C003.8 acceptance

Use the existing Hello Intelligence, ChatGPT Disassembled, Controlled Amnesia, Intellectual Department, Human Interlock, Brain Gym and Genesis Machine examples for the [interactive acceptance walkthrough](INTERACTIVE_WORKSPACE.md). No additional workflow is required.

## 11 — Temperature Bench

[Portable definition](../examples/workflows/11-temperature-bench.json) · [Canvas](images/c0039-bench.png) · [Number](images/c0039-number.png) · [Sampling](images/c0039-sampling.png) · [Inference](images/c0039-inference.png) · [Comparison](images/c0039-comparison.png) · [Fixture requests](images/c0039-request-evidence.json)

Open the example, select the shared provider and explicitly Run after authorization. Three branches use temperatures 0.1, 0.5 and 1.0 with identical task and system instructions. Edit a Number and repeat to inspect historical evidence. Screenshots use identical deterministic fixture responses and establish interface behavior only. See [Inference configuration](INFERENCE_CONFIGURATION.md).

## Brain Gym v2 — Adaptive Training

Open Brain Gym v2 from New and bind the demo-model alias to a configured provider. The default exercise asks for the solution of 3x + 5 = 20 and reasoning. The original exercise is generated once and supplied as explicit context on each evaluation. The answer and attempt index are explicit request input. The evaluator returns structured feedback, assessment and a hint. A deterministic numeric check verifies the leading answer against the editable Expected Answer source. Both checks must pass.

Enter 9, read the hint and submit 5 with reasoning. The loop ends after the correct response. Five incorrect responses produce a completed workflow with a training-not-passed outcome. The expected number and topic should be updated together for another numeric exercise. Reasoning assessment remains model-dependent and can be mistaken.

The portable definition is [12-brain-gym-v2.json](../examples/workflows/12-brain-gym-v2.json). It uses the configured local provider binding and contains no fixture provider or execution history. The original Brain Gym remains available.

[Second attempt](images/c00310/second-attempt.png) · [Evaluator history](images/c00310/iteration-history.png) · [Fixture trace and requests](images/c00310/evidence.json) · [Restart evidence](images/c00310/restart-evidence.json)

## C003.10.1

| Example | Usage |
|---|---|
| [Brain Gym v3 — Adaptive Tutor](../examples/workflows/13-brain-gym-v3.json) | Bind a trusted provider, enter an answer or request in the single input and choose Continue. Eight bounded interactions include separate answer and assistance counters. |
| [Adaptive Interview](../examples/workflows/14-adaptive-interview.json) | Bind a trusted provider. Answer, correct, clarify or request a language change in the input. Continue advances according to the interpreted submission. Inspect the structured summary. |

Both examples use the same [adaptive interaction contract](ADAPTIVE_INTERACTION.md).

## C003.10.2 layout review

Brain Gym v3 and Adaptive Interview use compact visual regions. Their computation and portable format remain unchanged. Review [graph navigation](GRAPH_NAVIGATION.md) and [acceptance](ACCEPTANCE.md#c003102-graph-readability). Existing copies are preserved.

## C004.1 Personal Knowledge

Open these examples from **Templates**. Each opening explicitly creates fresh fictional resources in Knowledge and an independent workflow. Select a configured provider on **Shared model** before running. The files in [examples/knowledge](../examples/knowledge) are fictional fixtures. Importing portable workflow JSON elsewhere requires selecting local resources in the source nodes.

- [Personal Context Laboratory](../examples/workflows/16-personal-context-laboratory.json) compares identical task, system and model inputs with and without two selected sections. Open **Inspect selected context** or the inference's Raw inspector to see the resolved documents and actual request. Disable the context wire into Personalized analysis and rerun. The request loses those documents.
- [Digital Conscience](../examples/workflows/17-digital-conscience.json) compares a laptop decision with and without selected principles and goals. Disable the context wire and compare again. The example makes no assumption about the correct purchase decision.
- [Writing Style Context](../examples/workflows/18-writing-style-context.json) combines a writing-style section and an imported fictional Markdown file. Refresh the file in Knowledge and run again to inspect the new revision. The system instructions keep examples in the data channel.

Use [fixture request evidence](images/knowledge/fixture-requests.json) for the deterministic request comparison. It contains loopback fixture traffic and makes no claim about model quality. [Laptop workspace](images/knowledge/workspace-laptop.png) · [Desktop laboratory](images/knowledge/laboratory-desktop.png) · [Profile selection](images/knowledge/profile-source.png) · [File selection](images/knowledge/file-source.png) · [Digital Conscience](images/knowledge/digital-conscience.png) · [Writing Style](images/knowledge/writing-style.png).

[Baseline request](images/knowledge/request-baseline.png) · [Personalized request](images/knowledge/request-personal.png) · [Resolved context](images/knowledge/resolved-context.png) · [Private transfer review](images/knowledge/private-transfer-review.png) · [Workflow export](images/knowledge/workflow-export.png) · [Missing resource](images/knowledge/missing-resource.png) · [Restart evidence](images/knowledge/restart-evidence.json). The external destination in the review screenshot was planned and cancelled without a request.


## C004.2 Know Thyself

The [portable workflow](../examples/workflows/19-know-thyself.json) is available under Templates. Select a local profile and provider before running. The [guide](KNOW_THYSELF.md) includes recording steps and links to deterministic evidence.
## C004.4 — Copium Detector

Open **Templates → Copium Detector — Artificial Conscience**. The Russian recording example runs three independent audits and synthesizes their reports. Select a provider and bind the profile sections before running. Import the [fictional Russian profile](../examples/knowledge/copium-recording-ru.json) through Knowledge for the recording.

Disable the wire from Principles to Selected personal criteria and run again. Goals and Constraints remain connected. Inspect the Value Auditor request to verify the removed section is absent. See the [Russian recording guide](COPIUM_RECORDING_RU.md), [portable workflow](../examples/workflows/20-copium-detector.json) and [fixture trace](images/copium-detector/fixture-trace.json). Live model quality requires owner review.

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

### C005.1 conversation templates

All four examples are available under **Templates**. Select a provider after opening the example. Each opening creates an independent editable workflow. The portable files are [Chat](../examples/workflows/21-chat-reconstructed.json), [MultiChat](../examples/workflows/22-multichat.json), [Conference](../examples/workflows/23-intellectual-conference.json) and [Useless Messenger](../examples/workflows/24-useless-messenger.json).

Follow the [local model walkthrough and recording sequence](PROGRAMMABLE_CONVERSATIONS.md#local-model-walkthrough). The templates require no fixture resources or JSON editing.

## C005.1.1 conversation recording

Open the editable Chat Reconstructed, MultiChat, Intellectual Conference and The Useless Messenger templates from New. The [local model walkthrough](PROGRAMMABLE_CONVERSATIONS.md#local-model-walkthrough) explains provider binding. Obtain owner authorization before each live run. No probe or inference occurs when opening a template.

For recording, show the graph and open Conversation. In Chat Reconstructed, send two messages and show the streaming response. In MultiChat, send to all, then toggle Engineer and Inventor off and address Critic alone. Expand the long response and locate a source on the canvas. In Conference, submit the topic and follow the attributed discussion. In The Useless Messenger, submit the topic once and observe the automatic stop. Show Session details or Node Focus for execution evidence. Avoid private material in recordings.

[Conversation captures](images/c00511/) use a deterministic loopback fixture. The [request trace](images/c00511/fixture-requests.json) contains fixture traffic. Run `CAPTURE_C00511=1 npm run test:e2e -- tests/e2e/conversation-polish.spec.ts` to recreate the captures with the production build. Live LM Studio responses and timings can differ.

| Capture | View |
|---|---|
| [01](images/c00511/01-chat-turns.png) | Chat turns |
| [02](images/c00511/02-chat-streaming.png) | Chat streaming |
| [03](images/c00511/03-multichat-round.png) | MultiChat responses |
| [04](images/c00511/04-critic-followup.png) | Critic-only follow-up |
| [05](images/c00511/05-multichat-long-markdown.png) | Expanded Markdown |
| [06](images/c00511/06-multichat-generating.png) | Sequential generation |
| [07](images/c00511/07-conference.png) | Shared discussion |
| [08](images/c00511/08-autonomous-running.png) | Autonomous discussion running |
| [09](images/c00511/09-autonomous-completed.png) | Automatic completion |
| [10](images/c00511/10-graph-navigation.png) | Locate on canvas |
| [12](images/c00511/12-multichat-laptop.png) | Laptop layout |

## Guided examples

Hello Intelligence, Chat Reconstructed, MultiChat, Intellectual Conference, Brain Gym v3, Know Thyself, Copium Detector and Genesis Machine include portable descriptions. Open the Operator Dock to configure resources, read results and navigate to graph regions. See the [operator guide](OPERATOR_GUIDE.md) and [authoring guide](WORKFLOW_AUTHORING.md).

## C005.2 — Flip-Flop Detector

Open **Templates → Flip-Flop Detector**, edit the proposition and independent contexts, bind both providers, and press Run. Inspect the comparison in Operate or on the canvas. The [portable workflow](../examples/workflows/25-flip-flop-detector.json) uses two structured inference calls followed by the deterministic comparator. See [Component Workshop](COMPONENT_WORKSHOP.md) for interpretation and limitations. The [browser evidence](images/c0052/) uses local fixtures. Recreate it with `CAPTURE_C0052=1 npm run test:e2e -- tests/e2e/component-workshop.spec.ts` after building.

## C006.1 — Workflow Library

Open **Workflows** to search saved projects by name or description, filter favorites, and reopen an existing tab by project ID. Use the card star or menu to manage a project. **New** opens a blank circuit and **Templates** opens the existing example catalog. See the [C006.1 review](C006_1_REVIEW.md) for the manual acceptance path and evidence.

## C006.2 Core templates

Open Templates and filter Core. Basic Inference, Chat with Memory and MultiChat reuse the existing examples. Document Analysis and Personal Assistant require an explicit local resource selection. Draft → Critique → Rewrite uses three sequential calls. Model Comparison requires two independently bound providers. See [the gallery review](C006_2_REVIEW.md) for acceptance steps and limits.

## C007.2 Context Usage Laboratory

Open **Templates → Context Usage Laboratory** to compare one question with explicit history and selected fictional Knowledge. Inspect each call in Results or Node Focus. See [Context Usage](CONTEXT_USAGE.md) for the portable example, privacy and acceptance steps.

## CW.1 — Chat Workspace

Open [Chat Reconstructed](../examples/workflows/21-chat-reconstructed.json) and select a configured model. Open Conversation to send directly. Stop an active response and send a correction. The next request includes committed history. Use Back to graph for node inspection. See [CW.1 review](CW_1_REVIEW.md) for the fixture procedure and limitations.

## Model-Driven Research

Open [example 33](../examples/workflows/33-model-driven-research.json) from Templates. See [the guide](MODEL_DRIVEN_RESEARCH.md) for the five-turn dialogue and fixture capture.

## Standalone Researcher

Open [Researcher](../examples/workflows/34-researcher.json) from Templates. Bind a tool-capable model, configure search and edit the task. Run from the canvas and review research authorization. See the [Researcher guide](RESEARCHER.md) for graph wiring, limits and manual acceptance.
