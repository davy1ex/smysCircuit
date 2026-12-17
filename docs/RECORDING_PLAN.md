# Recording plan

Record the current application with progressively richer editable circuits. Use actual observed outputs and separately authorize live inference. Keep credentials and personal information out of footage.

## Current collection

Open the named examples from New or Workflows. See the [workflow demos](WORKFLOW_DEMOS.md) for setup, invariants, recording moments and the live acceptance checklist.

1. Hello Intelligence — establish the input, inference and viewer.
2. ChatGPT Disassembled — inspect the independent request sources.
3. Controlled Amnesia — toggle the opinion context and compare requests.
4. Internet Argument Machine — show both arguments and the reasoning evaluation.
5. Broken Telephone — check the original requirements against the final relay.
6. I Didn't Ask You To — show waiting, editing, approval and rejection.
7. Brain Gym — submit an answer and inspect the exercise and feedback.
8. Context Laboratory — use Diagnostics for a close-up of ordering and provenance.

## Historical and future scenes

Community component creation and a public release require later owner-approved slices. Circuit Architect remains experimental. Historical builds are useful when showing the addition of a capability. Use a separate checkout and database, leaving the development branch untouched.

```sh
git worktree add --detach "$HOME/.codex/worktrees/recording/smysCircuit" c91c571
cd "$HOME/.codex/worktrees/recording/smysCircuit"
npm ci
npm run build
CIRCUITS_DATA_DIR=/tmp/circuits-recording-c001 PORT=4318 npm start
```

Choose the commit from Git history and use a fresh owner-only data directory. Remove the worktree after review with `git worktree remove`. Never reuse a current database with an older build. Historical C001 is at c91c571 and C002.1 is at 4c1447c. C002.3 is at ef0cc29. No recording flags or simulated live behavior are required.

## C003.5 recording preparation

Open the example in Editor, switch to Operator and show the same workflow without starting a run. After separately authorizing the provider and request budget, record Brain Gym before submission and after evaluation. Expand the result and return to the circuit. Record the human review and edited draft in I Didn't Ask You To. Repeat for rejection if budget permits. Reference the fixture screenshots in [Workflow demos](WORKFLOW_DEMOS.md). Keep Monitor Mode and Genesis Machine for C003.6.

## C003.5.1 recording

Open Brain Gym and toggle the Operator Dock. Fit the canvas explicitly if needed. Record the topic, observed Exercise Generator streaming, the waiting Human Response node and the complete question. Enter and submit an answer, then record evaluator streaming and committed feedback. Inspect the provider request in Raw. Use a dedicated test database for any separately authorized live review. The linked [fixture screenshots](WORKFLOW_DEMOS.md) provide a reproducible reference.

## C003.6 department reveal

Open Intellectual Department and use Fit View. Capture the five Russian section titles at desktop resolution. Zoom into the Advocate, then reveal the full circuit. Open the Operator Dock to show the task and final result. During an authorized run, show the active frame and node. Inspect the independent request, then disconnect the opinion wire and rerun. The [fixture captures](WORKFLOW_DEMOS.md) provide a reproducible layout reference. Live inference requires separate owner approval.

## Genesis takes

Select the local provider and review per-call limits before starting. Fit the circuit, start one run and enter Monitor Mode. Record actual execution and save the final report. Start each additional take explicitly. Measure duration from run timestamps. See [Monitor Guide](MONITOR_GUIDE.md).

## C003.8 interaction take

Record the Hello Intelligence write, run, read, refine and rerun cycle. Compare stored results in Focus. Use Controlled Amnesia for the context comparison, Brain Gym for the human answer and Genesis Machine for monitoring. Capture real outputs and obtain approval before live inference. See [fixture captures](INTERACTIVE_WORKSPACE.md#fixture-evidence).

## C003.9 recording

Open Temperature Bench, select the shared provider and fit the canvas. Record the numeric slider and Sampling Settings exposure. After owner authorization, run the three calls and inspect their requests. Change one value, obtain approval for the next run and compare recorded generation. Fixture captures are linked in [Workflow demos](WORKFLOW_DEMOS.md).

## Branding and Application Shell recording

Use Hello Intelligence for the normal editor and Node Focus. Use Intellectual Department for the grouped circuit and active frame view. Use Genesis Machine for Monitor Mode, Brain Gym for human waiting, and Temperature Bench for typed settings. Capture actual execution only with a deterministic local fixture or an owner-authorized provider. Live inference and probes require separate approval.

The [shell captures](images/shell/) include the baseline, desktop sizes, library, grouped canvas, active fixture execution, Monitor Mode and Node Focus. Refresh the recording views with `CAPTURE_SMYS_SHELL=1 npm run test:e2e -- tests/e2e/branding-shell.spec.ts tests/e2e/genesis-monitor.spec.ts` after building. Captures use local fixture responses and show fixture workflow names where applicable.

## C003.10 recording

Open Brain Gym v2, focus the feedback scope and run with an owner-approved provider. Record answer 9, the hint and answer 5 with reasoning. Show the final outcome and evaluator iteration history. Capture a separate five-incorrect-answer run for the limit outcome. Live calls require explicit owner approval.

## C003.10.1 recording

Show the current task in the Operator Dock, submit an incorrect answer, request a hint, change language, and inspect the resulting counters. Then open Adaptive Interview and record a correction. Fixture screenshots are labeled in the [acceptance guide](ACCEPTANCE.md#c003101-adaptive-interaction). Live calls require owner authorization.

## C003.10.2 graph review

Record the complete Brain Gym overview, focus a region, then locate the waiting interaction with the dock open. Demonstrate opt-in canvas follow and manual suspension. Use a deterministic fixture or obtain owner approval for live inference. See [Graph navigation](GRAPH_NAVIGATION.md).

## Late Friend amnesia

Open the [Late Friend workflow](WORKFLOW_DEMOS.md#15--controlled-amnesia-late-friend). Show the shared facts and the two opposing opinions, then run with owner approval. Read the actual responses. Select and disable both opinion context wires, run again with approval, and inspect Raw to show what each model received. Re-enable the wires for the original configuration. Fixture responses are suitable for rehearsing the interface and must be labeled as fixtures.

## C004.1 recording

Open the three Personal Knowledge examples with fictional resources. Show section editing, the private selection control, the two laboratory requests and a disconnected rerun. Show file refresh in Writing Style Context and the Digital Conscience comparison. Review all visible material before recording. Live inference requires separate owner approval.


## C004.2 recording

Record a fictional profile interview, adaptive follow-up, draft review, edited selection, approved save and section drag into another circuit. Follow [Know Thyself](KNOW_THYSELF.md) for LM Studio setup and privacy checks.

## C004.4 Copium Detector

Fit the graph, preview the selected Principles section, and record an authorized run. Open the audit and final reports. Disable the Principles wire, run again and compare recorded syntheses. Show actual requests for both runs. Follow the [recording checklist](COPIUM_DETECTOR.md#recording-checklist) and [Russian notes](COPIUM_RECORDING_RU.md).

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.
