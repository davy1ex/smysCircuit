# Workflow authoring

## Operator Dock views

Configure the prepared inputs and final outputs through Inspector → Settings → Operator controls. Labels, ordering and collapsed results are saved in the portable workflow. Operate shows the exposed inputs and terminal results. Results browses recorded components independently of exposure, including deterministic components. Node opens from canvas selection and shows the current configuration alongside the selected run's recorded inputs and outputs. A connected field is supplied by its wire.

Follow Run is optional and turns off when a result is selected manually. Browsing history or changing tabs makes no model calls. Human requests remain available across all three views.

Build circuits from registered components and explicit wires. The canvas layout does not determine input or execution order. Use the [node catalog](NODE_CATALOG.md) for ports and capabilities, [workflow format](WORKFLOW_FORMAT.md) for portable data, and [operator guide](OPERATOR_GUIDE.md) for presentation controls.

Open an example through **Workflows → Examples**, or import a linked JSON file. Select a trusted local provider on the model source or inference node. Importing never runs the graph or binds a provider. Set system instructions and text in the editor. Select nodes and configure **Inspector → Settings → Operator controls** for a prepared dock. Exposure changes are saved in the definition. Opening the dock alone makes no calls.

The engine runs a stable sequential topological order. Enabled wires carry committed values. A human request pauses the run until an explicit valid action. A streamed preview is uncommitted. No implicit memory crosses nodes. The diagrams omit provider wires where noted.

## 1. Prompt and response

[Hello Intelligence JSON](../examples/workflows/01-hello-intelligence.json) is executable after binding a provider.

```mermaid
flowchart LR
  T[Text Input] -->|text → input| L[LLM Inference]
  L -->|response → text| V[Markdown Viewer]
```

Set the Task text and the LLM's inline system instructions. Select the local provider on the LLM node. Expose Task text and the response for the dock. Run to stream the response and commit it to the viewer. A missing required input or provider binding blocks execution.

## 2. Compare two inferences

[Controlled Amnesia JSON](../examples/workflows/03-controlled-amnesia.json) compares a blind response with one receiving explicit context.

```mermaid
flowchart LR
  T[Question] --> A[Blind LLM]
  T --> B[Context-aware LLM]
  O[Opinion] --> C[Context From Text]
  C --> B
  P[System Prompt] --> A
  P --> B
  M[Model Provider] --> A
  M --> B
  A --> V1[Viewer A]
  B --> V2[Viewer B]
```

Wire the same question, prompt and provider to both models. Connect the converted opinion only to B's context. Expose the question, opinion and desired results. The engine executes both branches sequentially. Inspect Raw on both nodes to verify isolation. A disconnected opinion has no effect, and a shared context wire defeats the comparison.

## 3. Task approval

[I Didn't Ask You To JSON](../examples/workflows/06-human-interlock.json) decodes a task and gates the executor.

```mermaid
flowchart LR
  T[Task] --> D[Task Decoder LLM]
  D --> H[Human Interlock]
  H --> E[Executor LLM]
  E --> V[Markdown Viewer]
  M[Model Provider] --> D
  M --> E
```

Set the decoder and executor system instructions and choose Review & Edit on the interlock. Expose the task and result. The decoder runs, then the dock requests approval. Approve original, approve edited or reject. Only approval continues to the executor. Never wire the decoder directly to the executor when approval is required.

## 4. Interactive learning

[Brain Gym JSON](../examples/workflows/07-brain-gym.json) generates an exercise and evaluates an independent answer.

```mermaid
flowchart LR
  T[Learning topic] --> G[Exercise Generator]
  G --> H[Human Response]
  G --> C[Context From Text]
  H --> E[Evaluator]
  C --> E
  E --> V[Feedback]
  M[Model Provider] --> G
  M --> E
```

Set the generator and evaluator instructions, choose response mode and bind the shared model. Expose the topic and feedback. The exercise becomes explicit evaluator context. The human answer becomes its input. Removing the context wire leaves the evaluator without the original exercise.

## 5. Two-stage human interview

[Two-stage learning interview JSON](examples/two-stage-interview.json) is an importable composition using current primitives. It asks a fixed opening question, generates one follow-up, collects both answers and summarizes them. It has two sequential human waits and two model calls.

```mermaid
flowchart LR
  Q[Opening question] --> H1[Human Response 1]
  H1 --> F[Follow-up LLM]
  F --> H2[Human Response 2]
  H1 --> J[Join Text]
  H2 --> J
  Q --> C1[Question context]
  F --> C2[Follow-up context]
  C1 --> S[Summary LLM]
  C2 --> S
  J --> S
  S --> V[Markdown Viewer]
  M[Model Provider] --> F
  M --> S
```

Import the JSON, bind Shared model and inspect the two response-mode interlocks. Edit the opening question or the follow-up and summary system instructions. The dock opens at each wait. Submit the first answer to generate the follow-up, then submit the second to generate the summary. Join Text orders the answers and the two context wires preserve question order. Expose the opening question or the summary result as needed. The example is a fixed two-stage graph. Repeated or conditional interviews require future execution semantics.

## Validation

The files above are complete portable definitions. Validate all five with the [local validation procedure](../HANDOFF.md#c00352-documentation-review). Graph validation checks registered types, configuration, connections and required inputs. A successful validation does not bind a provider or prove model quality. For manual acceptance follow the [operator guide](OPERATOR_GUIDE.md) and [acceptance checklist](ACCEPTANCE.md).

## Authoring grouped workflows

Use optional `groups` with unique IDs, valid node references and at most one membership per node. The [department JSON](../examples/workflows/09-intellectual-department.json) and [generator](../scripts/generate-intellectual-department.mjs) show the complete contract. Validate from the repository root with Node 24 and `node --import tsx`.

```ts
import {readFileSync} from 'node:fs';
import {createRegistry} from './packages/components/src/index.ts';
import {validateGraph} from './apps/server/src/modules/workflows/domain/graph.ts';
const graph=JSON.parse(readFileSync('examples/workflows/09-intellectual-department.json','utf8'));
validateGraph(graph,createRegistry(),true);
```

The independent branch receives only the task and circumstances, then the independent analysis. Keep interpretation and preference separate when editing the task. Isolation cannot guarantee objectivity. See [Group Frames](GROUP_FRAMES.md) for clipboard and runtime behavior.

## Monitor-friendly circuits

Use explicit Group Frame membership and short stage titles. Arrange dependencies in reading order and leave space for titles. Genesis Machine demonstrates shared model references, isolated generators, explicit proposal context and a committed report. See [Monitor Guide](MONITOR_GUIDE.md).

## Focus and comparison

Use portable node labels for meaningful titles. Focus edits the same revisioned configuration as the canvas. Result comparison reads actual run artifacts and never changes the graph. See [Interactive workspace](INTERACTIVE_WORKSPACE.md).

## Programmable settings

Connect Number to an exposed Sampling Settings field, then connect its sampling output to LLM Inference. Use Node Focus to expose or restore fields. Disabled wires use local values on the next run. See [Temperature Bench](../examples/workflows/11-temperature-bench.json) and [Inference configuration](INFERENCE_CONFIGURATION.md).

## Conditional and feedback workflows

Use Conditional Route and Branch Merge for mutually exclusive paths. Select Loop State and its dependent body nodes, then choose Create feedback scope from Node actions. Specify the state output, Boolean completion output and finite iteration limit. Connect initial state from outside the scope. Use Workflow actions to edit budgets. See [Conditional execution](CONDITIONAL_EXECUTION.md) for valid boundaries and examples.

## Adaptive interaction workflows

Open Brain Gym v3 or Adaptive Interview from New → Examples. Edit the Structured Value containing the action specification, then connect it to Adaptive Interaction. Route the structured result by its action field. Carry explicit state through a bounded feedback scope. Both examples use configured providers for interpretation and presentation. Their shared composition separates canonical content, accepted preferences and displayed text. See [Adaptive interaction](ADAPTIVE_INTERACTION.md) for the full pattern and validation rules.

## Large graph layout

Use explicit Group Frames for functional regions and keep loop membership separate. Follow the [layout conventions](GRAPH_NAVIGATION.md#authoring-patterns) and review the adaptive example generator.

## Explicit personal context

Add one Human Profile node per selected section. Wire each independently or combine them with Merge Context in the desired order. Use Local Text File for an imported copy. Inspect Context and Raw requests after an authorized run. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md).


## C004.2 interview composition

Open [Know Thyself](KNOW_THYSELF.md) to inspect a bounded interview. Connect explicit state through Loop State and structured inference, then connect a revision-bound proposal to review and application. The write component requires a direct review output.

## Controlled decision audits

[Copium Detector](COPIUM_DETECTOR.md) composes three independent audits and a synthesis. Wire each selected profile section through Merge Context to the Value Auditor only. Disable an individual source wire to remove it from fresh runs. Keep other inputs and settings fixed when comparing results. Additional sections and explicitly imported Local Text File sources can use the same merge.

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.

## Conversation presentation

Connect a conversation state to the registered Conversation Viewer. Choose timeline or participants in its settings. The participant layout uses recorded turn numbers and stable participant IDs. For per-participant live status, connect Conversation Projection's input directly to the inference node. The timeline suits shared discussions and single-participant messages.

An Adaptive Interaction with conversation presentation, text and recipients fields, and send and optional end actions uses the compact composer. Supply recipient options that match the IDs accepted by Conversation Append. Other specifications retain the generic adaptive controls. Presentation cannot add intervention points or change delivery. See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) for the complete wiring and limits.

## Describe a workflow

Use **Workflow actions → Edit workflow description** to add optional guidance. The description travels in the portable JSON and appears in the Operator Dock. The example library shows its summary and requirements before creation. Keep all guidance safe to share.

The optional `description` object has version 1. Its fields are `title`, `summary`, `useCase`, arrays of strings named `resources`, `steps`, `outputs`, `experiments` and `limitations`, and an array of `regions`. Each region has a `label`, `description` and `target` containing a `kind` of `node` or `group` and the existing graph ID. Removed destinations are shown as unavailable. Descriptions never change execution.

Expose operator inputs and results through each node's **Inspector Settings** using its manifest-declared controls. Set labels and ordering for the operator's task. Expose a final viewer and the inputs the operator should change. Keep system instructions and private context out of default exposure. Human requests remain available during a wait. Provider bindings and local knowledge selections are configured in the workspace.

See [Hello Intelligence](../examples/workflows/01-hello-intelligence.json) and [Copium Detector](../examples/workflows/20-copium-detector.json) for portable examples.
