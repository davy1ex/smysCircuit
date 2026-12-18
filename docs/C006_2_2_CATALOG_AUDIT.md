# C006.2.2 catalog audit

Generated from the current registry and curated use cases with `node --import tsx scripts/document-c00622.mjs`. Node counts describe the portable graphs, not completed runs. The previous category is the C006.2.1 gallery classification. Historical graphs remain addressable by their original IDs.

## Previous and current catalog

| Previous name | Previous category | Current placement | Reason / distinction |
| --- | --- | --- | --- |
| Basic Inference | Core | Basic Inference · Core | The smallest single-response circuit. |
| ChatGPT Disassembled | Laboratory | ChatGPT Disassembled · Archive · Laboratory | Shows request parts in a legacy layout. → hello-intelligence |
| Controlled Amnesia | Laboratory | Controlled Amnesia · Laboratory | Isolates opinion context. Late Friend also adds identity context. |
| Internet Argument Machine | Playground | Internet Argument Machine · Archive · Playground | A fixed debate preceding interactive proposal review. → intellectual-conference |
| Broken Telephone | Playground | Broken Telephone · Archive · Playground | A mechanism demonstration of information loss. |
| I Didn't Ask You To | Applications | I Didn't Ask You To · Archive · Laboratory | Isolates one human approval mechanism. |
| Brain Gym | Applications | Brain Gym (original) · Archive · Applications | Precedes numeric checks and adaptive interaction. → brain-gym-v3 |
| Context Laboratory | Laboratory | Context Laboratory · Laboratory | Focuses on general context assembly. Controlled Amnesia isolates opinion bias. |
| Intellectual Department | Applications | Intellectual Department · Archive · Laboratory | Precedes the interactive conference. → intellectual-conference |
| Genesis Machine | Playground | Genesis Machine · Playground | A playful multi-stage synthesis with a higher call count. |
| Temperature Bench | Laboratory | Temperature Bench · Laboratory | Varies settings on a model instead of comparing model bindings. |
| Brain Gym v2 | Applications | Brain Gym v2 · Archive · Applications | Adds numeric checks to the original. v3 uses adaptive interaction. → brain-gym-v3 |
| Brain Gym v3 | Applications | Brain Gym · Applications | Current adaptive practice uses typed checks and interaction actions. |
| Adaptive Interview | Applications | Adaptive Interview · Applications | Collects answers without the reviewed profile update of Know Thyself. |
| Controlled Amnesia — Late Friend | Laboratory | Controlled Amnesia — Late Friend · Archive · Laboratory | Extends Controlled Amnesia with identity context. → controlled-amnesia |
| Personal Context Laboratory | Laboratory | Personal Context Laboratory · Laboratory | Demonstrates source selection. Personal Assistant uses the user’s selected section. |
| Digital Conscience | Applications | Digital Conscience · Archive · Applications | Earlier personal-criteria assessment. Copium separates several checks. → copium-detector |
| Writing Style Context | Applications | Writing Style Context · Archive · Laboratory | Demonstrates two source types. No current template reproduces the style-source example. |
| Know Thyself | Applications | Know Thyself · Applications | Includes a durable review and revision-bound write. |
| Copium Detector | Applications | Copium Detector · Applications | Combines distinct checks into a verdict. |
| Chat with Memory | Core | Chat with Memory · Core | The canonical conversational workflow was formerly called Chat Reconstructed. |
| MultiChat | Core | MultiChat · Core | Independent perspectives without a reviewer-led synthesis. |
| Intellectual Conference | Applications | Intellectual Conference · Applications | Review roles interact around a proposal, unlike independent MultiChat answers. |
| The Useless Messenger | Playground | The Useless Messenger · Archive · Playground | Uses the same node configurations, connections and loop as Intellectual Conference. → intellectual-conference |
| Flip-Flop Detector | Laboratory | Flip-Flop Detector · Laboratory | Checks position differences rather than a full multi-criteria audit. |
| Document Analysis | Core | Document Analysis · Core | Analyzes source text rather than a free-form question. |
| Personal Assistant | Core | Personal Assistant · Core | Uses a selected source without editing the profile. |
| Draft → Critique → Rewrite | Core | Draft → Critique → Rewrite · Core | Each stage consumes the preceding result. |
| Model Comparison | Core | Model Comparison · Core | Compares model bindings with the same input. |

## Use cases and dependencies

### Basic Inference — `hello-intelligence`

- Placement and readiness — Core · primary.
- Scenario — `inference`.
- Audience — Workflow beginners.
- Task — Ask a model one question and inspect its answer.
- Inputs — Question, Model binding.
- Result — One response to the question.
- Limits — One model call. No conversation memory.
- Distinction — The smallest single-response circuit.
- Registered nodes — 1 × `core.text`, 1 × `core.llm`, 1 × `core.markdown`.

### ChatGPT Disassembled — `chatgpt-disassembled`

- Placement and readiness — Archive · Laboratory · historical.
- Scenario — `request-assembly`.
- Audience — Component authors.
- Task — Inspect the parts of a model request.
- Inputs — Question, Model binding.
- Result — A response from an assembled request.
- Limits — Historical request assembly demonstration.
- Distinction — Shows request parts in a legacy layout. Suggested successor: `hello-intelligence`.
- Registered nodes — 1 × `core.text`, 1 × `core.prompt`, 1 × `core.context`, 1 × `core.memory`, 1 × `core.provider`, 1 × `core.llm`, 1 × `core.markdown`.

### Controlled Amnesia — `controlled-amnesia`

- Placement and readiness — Laboratory · experimental.
- Scenario — `opinion-context`.
- Audience — Researchers studying context effects.
- Task — Compare criticism with and without a supplied opinion.
- Inputs — Topic and opinion, Model binding.
- Result — Two critiques with different context.
- Limits — Two model calls. The comparison is illustrative.
- Distinction — Isolates opinion context. Late Friend also adds identity context.
- Registered nodes — 2 × `core.text`, 1 × `core.context-from-text`, 1 × `core.prompt`, 1 × `core.provider`, 2 × `core.llm`, 2 × `core.markdown`.

### Internet Argument Machine — `internet-argument-machine`

- Placement and readiness — Archive · Playground · historical.
- Scenario — `argument-debate`.
- Audience — Workflow historians.
- Task — Inspect a generated argument and counterargument.
- Inputs — Topic, Model binding.
- Result — Opposing arguments and evaluation.
- Limits — Three model calls. No source verification.
- Distinction — A fixed debate preceding interactive proposal review. Suggested successor: `intellectual-conference`.
- Registered nodes — 1 × `core.text`, 3 × `core.llm`, 1 × `core.join-text`, 3 × `core.markdown`, 1 × `core.provider`.

### Broken Telephone — `broken-telephone`

- Placement and readiness — Archive · Playground · historical.
- Scenario — `text-relay`.
- Audience — Component authors.
- Task — Trace text changes through sequential relays.
- Inputs — Original message, Model binding.
- Result — A final relayed message.
- Limits — Five model calls.
- Distinction — A mechanism demonstration of information loss.
- Registered nodes — 1 × `core.text`, 2 × `core.markdown`, 5 × `core.llm`, 1 × `core.provider`.

### I Didn't Ask You To — `human-interlock`

- Placement and readiness — Archive · Laboratory · historical.
- Scenario — `human-interlock`.
- Audience — Component authors.
- Task — Inspect a human review before execution.
- Inputs — Task, Human edit or approval, Model binding.
- Result — An executed reviewed task.
- Limits — Legacy interlock demonstration.
- Distinction — Isolates one human approval mechanism.
- Registered nodes — 1 × `core.text`, 2 × `core.llm`, 1 × `core.human-interlock`, 1 × `core.markdown`, 1 × `core.provider`.

### Brain Gym (original) — `brain-gym`

- Placement and readiness — Archive · Applications · historical.
- Scenario — `adaptive-practice`.
- Audience — Workflow historians.
- Task — Inspect the original exercise and evaluation flow.
- Inputs — Exercise answer, Model binding.
- Result — An evaluated answer.
- Limits — Original human interlock version without a bounded adaptive loop.
- Distinction — Precedes numeric checks and adaptive interaction. Suggested successor: `brain-gym-v3`.
- Registered nodes — 1 × `core.text`, 2 × `core.llm`, 1 × `core.human-interlock`, 1 × `core.context-from-text`, 1 × `core.markdown`, 1 × `core.provider`.

### Context Laboratory — `context-laboratory`

- Placement and readiness — Laboratory · experimental.
- Scenario — `context-composition`.
- Audience — Authors learning context assembly.
- Task — Inspect how explicit context changes a response.
- Inputs — Task and context, Model binding.
- Result — Responses with and without context.
- Limits — Uses circuit-defined context only.
- Distinction — Focuses on general context assembly. Controlled Amnesia isolates opinion bias.
- Registered nodes — 1 × `core.context`, 2 × `core.text`, 1 × `core.context-from-text`, 1 × `core.merge-context`, 1 × `core.prompt`, 1 × `core.provider`, 2 × `core.llm`, 2 × `core.markdown`.

### Intellectual Department — `intellectual-department`

- Placement and readiness — Archive · Laboratory · historical.
- Scenario — `review-synthesis`.
- Audience — Workflow historians.
- Task — Inspect a fixed chain of independent reviews and synthesis.
- Inputs — Topic, Model binding.
- Result — A synthesized assessment.
- Limits — Six model calls. Fixed roles.
- Distinction — Precedes the interactive conference. Suggested successor: `intellectual-conference`.
- Registered nodes — 3 × `core.text`, 1 × `core.provider`, 2 × `core.join-text`, 2 × `core.context-from-text`, 6 × `core.llm`, 1 × `core.markdown`.

### Genesis Machine — `genesis-machine`

- Placement and readiness — Playground · experimental.
- Scenario — `idea-synthesis`.
- Audience — People exploring speculative ideas.
- Task — Develop and review an idea through a bounded sequence.
- Inputs — Starting topic, Model binding.
- Result — An idea and reviewed synthesis.
- Limits — Eight sequential model calls. No autonomous evolution.
- Distinction — A playful multi-stage synthesis with a higher call count.
- Registered nodes — 3 × `core.text`, 1 × `core.provider`, 4 × `core.join-text`, 8 × `core.llm`, 3 × `core.context-from-text`, 1 × `core.markdown`.

### Temperature Bench — `temperature-bench`

- Placement and readiness — Laboratory · experimental.
- Scenario — `sampling-comparison`.
- Audience — People exploring sampling settings.
- Task — Compare responses at different sampling settings.
- Inputs — Prompt, Model binding.
- Result — Responses from three sampling configurations.
- Limits — Sampling support depends on the provider. No statistical benchmark.
- Distinction — Varies settings on a model instead of comparing model bindings.
- Registered nodes — 1 × `core.text`, 1 × `core.prompt`, 1 × `core.provider`, 3 × `core.number`, 3 × `core.sampling`, 3 × `core.llm`, 3 × `core.markdown`.

### Brain Gym v2 — `brain-gym-v2`

- Placement and readiness — Archive · Applications · historical.
- Scenario — `adaptive-practice`.
- Audience — Workflow historians.
- Task — Inspect the first bounded practice loop.
- Inputs — Exercise answer, Model binding.
- Result — Numeric check and feedback.
- Limits — Up to 5 iterations with the legacy human interlock.
- Distinction — Adds numeric checks to the original. v3 uses adaptive interaction. Suggested successor: `brain-gym-v3`.
- Registered nodes — 3 × `core.text`, 1 × `core.llm`, 1 × `core.context-from-text`, 1 × `core.structured-value`, 1 × `core.loop-state`, 4 × `core.field-extractor`, 4 × `core.join-text`, 1 × `core.human-interlock`, 1 × `core.structured-llm`, 1 × `core.route-structured`, 1 × `core.merge-text`, 1 × `core.markdown`, 1 × `core.number`, 1 × `core.numeric-answer-check`, 1 × `core.boolean-logic`.

### Brain Gym — `brain-gym-v3`

- Placement and readiness — Applications · primary.
- Scenario — `adaptive-practice`.
- Audience — Learners practicing numeric problems.
- Task — Practice a numeric task with feedback and adaptive hints.
- Inputs — Task and answer through the interaction, Model binding.
- Result — A bounded practice session with checks and hints.
- Limits — Up to 8 loop iterations. Numeric checks cover supported answers.
- Distinction — Current adaptive practice uses typed checks and interaction actions.
- Registered nodes — 1 × `core.text`, 4 × `core.structured-value`, 4 × `core.structured-llm`, 5 × `core.object-update`, 1 × `core.loop-state`, 9 × `core.field-extractor`, 1 × `core.adaptive-interaction`, 1 × `core.text-equals`, 4 × `core.route-structured`, 4 × `core.structured-to-text`, 2 × `core.join-text`, 3 × `core.merge-structured`, 1 × `core.boolean-logic`, 1 × `core.route-text`, 1 × `core.numeric-answer-check`, 1 × `core.markdown`.

### Adaptive Interview — `adaptive-interview`

- Placement and readiness — Applications · primary.
- Scenario — `adaptive-interview`.
- Audience — Interviewers collecting answers.
- Task — Conduct a bounded interview that adapts to replies.
- Inputs — Interview topic, Human replies, Model binding.
- Result — A sequence of adaptive questions and replies.
- Limits — Up to 10 loop iterations. Does not write a profile.
- Distinction — Collects answers without the reviewed profile update of Know Thyself.
- Registered nodes — 4 × `core.structured-value`, 4 × `core.object-update`, 1 × `core.loop-state`, 5 × `core.field-extractor`, 1 × `core.adaptive-interaction`, 1 × `core.text-equals`, 4 × `core.route-structured`, 4 × `core.structured-to-text`, 2 × `core.join-text`, 2 × `core.structured-llm`, 2 × `core.merge-structured`, 1 × `core.markdown`.

### Controlled Amnesia — Late Friend — `late-friend-amnesia`

- Placement and readiness — Archive · Laboratory · historical.
- Scenario — `identity-context`.
- Audience — Context researchers.
- Task — Compare facts, opinion and identity context.
- Inputs — Topic and context, Model binding.
- Result — Four responses covering opposing opinions, facts and identity.
- Limits — Historical illustrative comparison.
- Distinction — Extends Controlled Amnesia with identity context. Suggested successor: `controlled-amnesia`.
- Registered nodes — 4 × `core.text`, 1 × `core.prompt`, 1 × `core.provider`, 4 × `core.llm`, 4 × `core.markdown`, 3 × `core.context-from-text`.

### Personal Context Laboratory — `personal-context-laboratory`

- Placement and readiness — Laboratory · experimental.
- Scenario — `personal-context`.
- Audience — Authors exploring personal context.
- Task — Compare a baseline response with a fictional profile-aware response.
- Inputs — Task, Model binding.
- Result — Baseline and personalized responses.
- Limits — Explicit use creates the example’s fictional local resources. Review resource selection before running.
- Distinction — Demonstrates source selection. Personal Assistant uses the user’s selected section.
- Registered nodes — 1 × `core.text`, 1 × `core.prompt`, 1 × `core.provider`, 2 × `core.human-profile`, 1 × `core.merge-context`, 2 × `core.llm`, 2 × `core.markdown`, 1 × `core.context-to-text`.

### Digital Conscience — `digital-conscience`

- Placement and readiness — Archive · Applications · historical.
- Scenario — `decision-criteria`.
- Audience — Workflow historians.
- Task — Inspect a decision against fictional personal criteria.
- Inputs — Decision, Model binding.
- Result — An assessment of the decision.
- Limits — Explicit use creates fictional local resources.
- Distinction — Earlier personal-criteria assessment. Copium separates several checks. Suggested successor: `copium-detector`.
- Registered nodes — 1 × `core.text`, 1 × `core.prompt`, 1 × `core.provider`, 2 × `core.human-profile`, 1 × `core.merge-context`, 2 × `core.llm`, 2 × `core.markdown`, 1 × `core.context-to-text`.

### Writing Style Context — `writing-style-context`

- Placement and readiness — Archive · Laboratory · historical.
- Scenario — `writing-context`.
- Audience — Component authors.
- Task — Inspect profile and file context for a writing task.
- Inputs — Writing task, Model binding.
- Result — A style-informed draft.
- Limits — Explicit use creates fictional profile and file resources.
- Distinction — Demonstrates two source types. No current template reproduces the style-source example.
- Registered nodes — 1 × `core.text`, 1 × `core.prompt`, 1 × `core.provider`, 1 × `core.human-profile`, 1 × `core.local-text-file`, 1 × `core.merge-context`, 1 × `core.llm`, 1 × `core.markdown`, 1 × `core.context-to-text`.

### Know Thyself — `know-thyself`

- Placement and readiness — Applications · primary.
- Scenario — `profile-review`.
- Audience — People maintaining a personal profile.
- Task — Review proposed changes to a selected personal profile.
- Inputs — Explicit local profile selection in the circuit, Human answers and approval, Model binding.
- Result — A reviewed profile proposal and an authorized update.
- Limits — Up to 8 iterations. Writes require current-run review and a matching profile revision.
- Distinction — Includes a durable review and revision-bound write.
- Registered nodes — 1 × `core.profile-snapshot`, 1 × `core.structured-value`, 1 × `core.loop-state`, 5 × `core.field-extractor`, 1 × `core.adaptive-interaction`, 1 × `core.object-update`, 1 × `core.route-structured`, 1 × `core.structured-to-text`, 1 × `core.structured-llm`, 1 × `core.update-knowledge-draft`, 1 × `core.merge-structured`, 1 × `core.profile-proposal`, 1 × `core.review-profile-changes`, 1 × `core.apply-profile-changes`.

### Copium Detector — `copium-detector`

- Placement and readiness — Applications · primary.
- Scenario — `argument-audit`.
- Audience — People reviewing a claim.
- Task — Inspect a claim through logic, bias and values checks.
- Inputs — Claim and selected criteria, Configured profile sources where used, Model binding.
- Result — Checks and a reasoned verdict.
- Limits — Four model calls. Configure profile sources explicitly or disconnect them. Model judgments cannot independently verify external facts.
- Distinction — Combines distinct checks into a verdict.
- Registered nodes — 3 × `core.text`, 2 × `core.join-text`, 1 × `core.provider`, 4 × `core.prompt`, 4 × `core.llm`, 4 × `core.markdown`, 3 × `core.human-profile`, 1 × `core.merge-context`.

### Chat with Memory — `chat-reconstructed`

- Placement and readiness — Core · primary.
- Scenario — `chat-memory`.
- Audience — People continuing a conversation.
- Task — Continue a conversation using the circuit’s bounded history.
- Inputs — Message or human reply, Model binding.
- Result — A conversation with follow-up responses.
- Limits — Up to 10 loop iterations. History is explicit circuit state. No automatic tools, branching or global chat history.
- Distinction — The canonical conversational workflow was formerly called Chat Reconstructed.
- Registered nodes — 2 × `core.structured-value`, 1 × `core.loop-state`, 1 × `core.adaptive-interaction`, 2 × `core.conversation-append`, 1 × `core.conversation-project`, 1 × `core.llm`, 1 × `core.merge-structured`, 1 × `core.conversation-viewer`.

### MultiChat — `multichat`

- Placement and readiness — Core · primary.
- Scenario — `independent-perspectives`.
- Audience — People exploring a question.
- Task — Ask three independent participants for perspectives on one topic.
- Inputs — Topic, Model binding.
- Result — Three participant responses.
- Limits — Bounded interaction loop, up to 6 iterations. Participants share the configured model binding.
- Distinction — Independent perspectives without a reviewer-led synthesis.
- Registered nodes — 2 × `core.structured-value`, 1 × `core.loop-state`, 1 × `core.adaptive-interaction`, 4 × `core.conversation-append`, 3 × `core.conversation-project`, 3 × `core.llm`, 3 × `core.merge-structured`, 1 × `core.conversation-viewer`.

### Intellectual Conference — `intellectual-conference`

- Placement and readiness — Applications · primary.
- Scenario — `review-conference`.
- Audience — People reviewing proposals.
- Task — Run a bounded discussion with a proposer, critic and reviewer.
- Inputs — Proposal or topic, Human review actions, Model binding.
- Result — A reviewed proposal.
- Limits — Up to 3 discussion rounds. Human interaction is explicit.
- Distinction — Review roles interact around a proposal, unlike independent MultiChat answers.
- Registered nodes — 1 × `core.structured-value`, 1 × `core.text`, 1 × `core.human-interlock`, 4 × `core.conversation-append`, 1 × `core.loop-state`, 1 × `core.number`, 3 × `core.conversation-project`, 3 × `core.llm`, 3 × `core.merge-structured`, 1 × `core.conversation-viewer`, 1 × `core.compare`.

### The Useless Messenger — `useless-messenger`

- Placement and readiness — Archive · Playground · historical.
- Scenario — `review-conference`.
- Audience — Workflow historians.
- Task — Inspect an earlier copy of the bounded discussion.
- Inputs — Conversation topic, Human interaction, Model binding.
- Result — A short discussion record.
- Limits — Up to 3 rounds. Participants have no external tools.
- Distinction — Uses the same node configurations, connections and loop as Intellectual Conference. Suggested successor: `intellectual-conference`.
- Registered nodes — 1 × `core.structured-value`, 1 × `core.text`, 1 × `core.human-interlock`, 4 × `core.conversation-append`, 1 × `core.loop-state`, 1 × `core.number`, 3 × `core.conversation-project`, 3 × `core.llm`, 3 × `core.merge-structured`, 1 × `core.conversation-viewer`, 1 × `core.compare`.

### Flip-Flop Detector — `flip-flop-detector`

- Placement and readiness — Laboratory · experimental.
- Scenario — `position-comparison`.
- Audience — People checking position consistency.
- Task — Compare two model positions on a proposition.
- Inputs — Proposition, Model A and B bindings.
- Result — A comparison of the positions.
- Limits — A categorical comparison cannot establish factual truth.
- Distinction — Checks position differences rather than a full multi-criteria audit.
- Registered nodes — 1 × `core.text`, 2 × `core.context`, 2 × `core.structured-llm`, 1 × `community.position-comparator`, 1 × `core.markdown`.

### Document Analysis — `document-analysis`

- Placement and readiness — Core · primary.
- Scenario — `document-analysis`.
- Audience — Readers reviewing local documents.
- Task — Extract key points and questions from a selected document.
- Inputs — Local text or Markdown file, Model binding.
- Result — A structured analysis of the document.
- Limits — One selected local file. No web retrieval or OCR.
- Distinction — Analyzes source text rather than a free-form question.
- Registered nodes — 1 × `core.text`, 1 × `core.local-text-file`, 1 × `core.merge-context`, 1 × `core.llm`, 1 × `core.markdown`.

### Personal Assistant — `personal-assistant`

- Placement and readiness — Core · primary.
- Scenario — `personal-assistant`.
- Audience — People seeking profile-aware help.
- Task — Ask for help using a deliberately selected profile section.
- Inputs — Question, Local profile section, Model binding.
- Result — An answer informed by the selected section.
- Limits — Private sections require explicit selection and consent. Profile selection does not authorize external transfer.
- Distinction — Uses a selected source without editing the profile.
- Registered nodes — 1 × `core.text`, 1 × `core.human-profile`, 1 × `core.llm`, 1 × `core.markdown`.

### Draft → Critique → Rewrite — `draft-critique-rewrite`

- Placement and readiness — Core · primary.
- Scenario — `writing-revision`.
- Audience — Writers and editors.
- Task — Draft a text, critique it and revise it.
- Inputs — Writing brief, Model binding.
- Result — A draft, critique and revised text.
- Limits — Three sequential model calls.
- Distinction — Each stage consumes the preceding result.
- Registered nodes — 1 × `core.text`, 3 × `core.llm`, 1 × `core.join-text`, 1 × `core.markdown`.

### Model Comparison — `model-comparison`

- Placement and readiness — Core · primary.
- Scenario — `model-comparison`.
- Audience — People comparing configured models.
- Task — Compare two model responses to the same question.
- Inputs — Question, Model A binding, Model B binding.
- Result — Two independently generated responses.
- Limits — Requires two explicit bindings. No automatic quality score.
- Distinction — Compares model bindings with the same input.
- Registered nodes — 1 × `core.text`, 2 × `core.llm`, 2 × `core.markdown`.

## Interpretation

Brain Gym original uses a human interlock and model evaluation. v2 adds a bounded loop and numeric check. The current Brain Gym (v3 graph) uses adaptive interaction, typed routing and numeric checks. The old versions remain in the archive. Chat Reconstructed is the existing Chat with Memory graph, with explicit bounded conversation state. No second chat template was added. Controlled Amnesia compares opinion context; Late Friend adds identity context and remains available in the archive. Context Laboratory demonstrates general context assembly.

The position comparator is a reviewed community component registered with the application. Component Workshop registers reviewed source and saves configuration presets. Neither presets nor visual group frames execute nested workflows.
