> Historical planning record. Status and future scope in this file reflect earlier checkpoints. Use [PRD](PRD.md) for the current view.

# Product requirements — v0.1 proposal

## Problem
A linear message timeline conflates task definition, instructions, conversation state, evidence, processing and results. Long histories make context and experiments hard to inspect or reuse. A model may act on a misunderstood request. Existing visual automation tools are relevant precedents; this project is not a claim that visual workflows are novel.

## Product hypothesis
Explicit, inspectable, reusable circuits can improve operator control and make certain reasoning workflows easier to reproduce and debug. The structure is reproducible; model output is not necessarily deterministic. A second spatial dimension is a presentation metaphor, not a mathematical claim about chat systems.

## Users and jobs
- Creator/experimenter: wire models, intentionally alter context, show results and failures on video.
- Individual operator: compare options, audit decisions, control private data, save useful artifacts.
- Contributor: add a component or prompt preset using a documented contract without redesigning the executor.

## P0 — video-capable release
| ID | Requirement |
|---|---|
| P01 | Full canvas, searchable categorized node palette, typed port connections, edge enable/disable, node configuration inline or in inspector, saved viewports and workflows. |
| P02 | Text input, system prompt, local provider reference, editable LLM inference, explicit optional context, memory input as explicit messages, no implicit shared history. |
| P03 | Local user profile with editable sections and explicit selected-section output, read file/folder and save file within authorized workspace; no silent cloud transfer. |
| P04 | Inspect resolved inputs, sanitized request, observed streaming events, status, time, usage when reported, errors, terminal outputs and provenance. |
| P05 | Execute graph, execute node with resolved inputs, execute prerequisites, repeat with recorded input, pin output, mark stale, cancel safely; no automatic downstream effects for node-only runs. |
| P06 | Task Decoder and durable Human Interlock; pause, show task and relevant upstream artifacts, edit, approve or reject; no dependent inference before approval. |
| P07 | Role-specific editable presets: Supportive Assistant, Logic Auditor, Bias Detector, Value Check, Critic, Synthesizer, Generator, Judge, Mutator, Crossbreed. Actual validated contracts, not only labels. |
| P08 | Markdown Viewer on canvas, copy/download, independent file sink, side-by-side comparison via multiple viewers; visible intermediate results in each node. |
| P09 | Versioned JSON definitions, import/export, portable binding placeholders, built-in example circuits; no keys, profile contents or run data by default. |
| P10 | Source-level extension contract, registry, manifest-driven UI, reviewed community example, agent instructions, tests and license. |
| P11 | Observability console, honest metrics and explicit run limits; stable restart behavior and regression tests. |

P0 is the target product slice set, not a commitment that it fits one day. The minimum filmable gate is the three cases in VIDEO_MVP; reduce secondary preset count or folder convenience before compromising observable execution or the human gate. Record any scope reduction with owner approval. Do not treat a static screenshot as a functioning feature.

## P1 / optional escalation after P0
Explicit conditional branch/merge semantics; bounded repeat/subgraph and autonomous evolution; deterministic selection and rubric calibration; Web Search and Fetch Document; explicit tools port with provider capability checks; Python execution with opt-in security design; reusable workflow inputs/outputs and workflow invocation; Telegram and other effects; parallel scheduling; plugin installation UX. No automatic discovery or execution of downloaded extensions.

## Not goals
Universal n8n clone, chatbot replacement for everyone, cloud SaaS, agent marketplace, hidden memory, prompt marketplace, unrestricted shell execution, diagnosis of human intentions, or proof that multiple LLMs outperform a single prompt. The earlier idea-board product is not being migrated.

## Success evidence
All three demo circuits can be assembled from reusable nodes, actually execute, persist and be rerun. A disconnected opinion is absent from the sanitized outgoing request. An unapproved task cannot execute downstream. A profile change produces an inspectable changed input. A community contributor can add a component without editing scheduler internals. Human reviewer can understand the graph and see two outputs side by side. Record real results separately from fixture tests and avoid promising a favorable outcome.

## C002 delivered scope

P01, P02, P04, P05, P08 and P09 gain explicit typed context and memory, prompt and provider sources, scoped execution, pins, request inspection and portable JSON. P07 gains the basic persistent prompt library and nine reusable instruction templates. Specialized structured role engines, human gates and personal file sources remain later work.

## C003 delivered scope

P06 uses a readable TEXT Task Decoder proposal and the registered Human Interlock component. Approval, review and editing, and human response share one durable interaction lifecycle. Brain Gym demonstrates a single exercise with explicit exercise context and an independent human answer. Profile and file sources remain outside C003.

## C003.5 operator experience

Circuit engineering uses the canvas to configure and connect components. Circuit operation uses an authored selection of inputs, results and status controls from the same workflow. Operators can review durable human requests and return to the canvas at any time. Mode changes never run or reset a workflow. Brain Gym is the primary acceptance scenario. See OP-01 through OP-08 in [Acceptance](ACCEPTANCE.md).
