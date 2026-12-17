# Know Thyself

Know Thyself is an editable SMYS Circuits workflow for acquiring personal knowledge. It asks an adaptive question, accumulates a draft and presents section changes for explicit review. Only the approved selection can be saved. Other circuits consume individual profile sections through Human Profile sources.

## Start

1. Open **Knowledge** and create a Profile or select an existing one.
2. Choose **Start interview** on the profile card or **Update through interview** in the profile overview. Save any profile edits first.
3. Choose Initial acquaintance or Update profile, set optional objectives and a preferred language, and select a configured provider. Select **Include private sections** if the existing private content should be available to the interview.
4. Open the interview circuit. If you deferred provider selection, open the Analyze and ask next question node and select a provider in Node Focus. The New dialog also offers a portable Know Thyself template. Select a local target profile in its Profile Interview Source before running.
5. Run the circuit. Review the destination and authorize private transfer separately if the provider is external. A trusted endpoint alone does not grant that transfer.
6. Answer in the multiline field and choose Continue. Skip topic moves past a question. Review & Finish ends early. An answer can include a correction, clarification, language request or several subjects. Continue submits text for interpretation. Finish with text also submits that text for interpretation.
7. Expand Relevant information to see the accumulated draft. In review, reveal private sections, compare existing content, edit proposals and deselect unwanted sections. Approve selected changes explicitly, or reject the proposal.
8. After success, choose **Open Profile**. Drag an individual section onto another circuit and connect its Context output. Private sources require explicit selection in their configuration.

No model calls occur when opening a template or creating a profile. No profile changes occur during the interview.

## Composition and state

The portable [workflow](../examples/workflows/19-know-thyself.json) uses the normal registry and sequential executor. Group Frames show the functional regions. Profile Interview Source freezes the selected profile and revision for the run. The state includes the profile, mode, objectives, language, current question, feedback, preview, proposed changes, skipped questions, round and completion flag. The latest response is passed explicitly. Structured to Text omits the display-only preview and feedback from model requests. The workflow does not inject a global conversation or send a complete transcript.

Adaptive Interaction suspends through the existing durable human lifecycle. A direct finish without text bypasses inference. Structured Inference returns a question, feedback, language, completion flag and proposed section changes. Update Knowledge Draft validates the shape and merges suggestions by section name. Existing content is supplied to the model for preservation. Interpretations are labeled as unconfirmed. New sections default to private. The model can make mistakes and its evidence is unverified.

The default scope permits eight interactions and eight model calls. The loop ends on completion, its iteration limit or the configured model budget. The optional `stopOnModelBudget` loop setting requires exactly one inference component in the loop and stops at the iteration boundary with the last committed state. Review still requires a separate action. Active time and provider deadlines remain enforced. A provider failure or invalid JSON stops execution without automatic repair or retry. Inspect the recorded draft in Results after a failure.

## Review and persistence

Profile Change Proposal produces inert data with the target ID, expected revision, section identity, operation, existing and proposed content, sensitivity and model-reported provenance. Review Profile Changes presents that data and records the operator's selected edits. Rejection stops the run. Refresh against current profile retains selected edits and creates a new review identity with current section contents. Review again before approval. Deleted or colliding sections require a new proposal.

Apply Profile Changes accepts only the direct committed output of a current-run Profile Changes review. The runtime verifies the stored accepted interaction and recomputes the approved selection. A Boolean or a fabricated structured value cannot authorize a write. SQLite checks the revision and existing section content, updates the profile transactionally and records an idempotency receipt. Unrelated sections retain their content and IDs. A concurrent change is rejected. An interrupted active execution is never automatically retried.

## Privacy and reuse

Interview state and derived artifacts are marked private, including an initially empty profile. Private input to an external provider requires plan-bound transfer authorization. Local history, snapshots and the database contain plaintext personal information. Review the actual provider request in Node Focus when needed. Application receipts retain the approved proposal in the local database. Removing a profile does not remove historical execution evidence or application receipts. The credential vault does not encrypt profile content. Exported workflow definitions contain local resource references and configuration, while approved profile content stays in the Knowledge library. Reconnect references after moving a workflow to another installation.

Use Human Profile to select Occupation, Principles, Goals, Constraints or Preferences independently. [Digital Conscience](../examples/workflows/17-digital-conscience.json) and [Personal Context Laboratory](../examples/workflows/16-personal-context-laboratory.json) provide examples of explicit context wiring. Select local profile sections when configuring their sources. Disconnecting a source removes that context from subsequent runs.

## Extend the composition

Use the registered Profile Interview Source, Update Knowledge Draft, Profile Change Proposal, Review Profile Changes and Apply Profile Changes components with the ordinary loop and structured inference components. A different workflow can select its own questions, schema and limits. Connect review directly to application. Review and application remain separate nodes. See [Component development](COMPONENT_DEVELOPMENT.md) for registry contracts, typed ports, documentation and tests. Component source requires manual review and registration.

## Live-model acceptance and recording

Live inference requires owner approval. For a separately authorized LM Studio session, load a model, configure its loopback OpenAI-compatible endpoint in Providers and select it for the circuit. Set a suitable request deadline in provider settings. Start a fictional profile and describe work, interests, goals and principles. Ask a follow-up clarification, change language or skip a topic. Finish, inspect proposed changes, edit one and exclude another. Approve, open the profile and drag a saved section into a second circuit. Confirm actual requests and saved content. Local models may produce invalid JSON, repeat questions or miss corrections. Stop and inspect the recorded request if validation fails. No live model was used for the automated evidence.

For recording, use a fictional profile and the steps above. Keep the canvas and Operator Dock visible. The [browser captures](images/know-thyself/) and [fixture trace](images/know-thyself/fixture-trace.json) show a deterministic local test. They do not establish live model quality. See [Acceptance](ACCEPTANCE.md) for review steps.

## Limits

The snapshot and each structured artifact must fit the existing 256 KiB output limit. The current review supports updates and additions. Clearing an existing section requires an explicit edit and approval. The profile stores Markdown content and sensitivity, while proposal provenance remains in the run and application receipt. Only the initial English and Russian starter questions are localized directly. Other languages rely on the model after the first response. There is no background extraction, retrieval, folder access, tool execution or automatic personalization.
