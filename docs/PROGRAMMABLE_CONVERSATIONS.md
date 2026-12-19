# Programmable conversations

See [Conversation streaming](CONVERSATION_STREAMING_REVIEW.md) for live response and reasoning behavior, Stop semantics, and browser verification.

Open New and choose Chat Reconstructed, MultiChat, Intellectual Conference or The Useless Messenger. Select a configured provider in each LLM node or bind the shared demo-model alias in workflow settings. Run, enter a message and select recipients. Send resumes the existing run. End session commits the ending without another model call. Stop cancels the run. The viewer opens from its canvas card or the Operator Dock. Switching views preserves the run.

## Build a circuit

Initialize Structured Value with version 1, participants (stable id, name and human/model kind), an empty events array and ended false. Connect Loop State to Conversation Append and a Human Interlock or Adaptive Interaction result. Configure sender and recipients, or use action mode with send and end actions and a recipients selection field. Conversation Projection selects a participant by ID. Wire its input and memory to LLM Inference, active state and response to Append, and skip and appended state to Branch Merge · structured. Chain participants explicitly. Connect the final state to Conversation Viewer. Use the viewer state as loop feedback and an explicit Boolean as the stop condition. Configure finite iterations and call budgets.

For independent chat, address AI responses to the human only. For shared discussion, address responses to the specific participants who should receive them. For bounded autonomous discussion, seed the topic once and compare the loop index to a round limit. The supplied conference and autonomous graphs use the same structure with different editable settings.

## Visibility and limits

Events record sender, recipients, sequence, turn and source artifact. The viewer can display all committed events while projection selects only addressed or authored events. Own responses become assistant messages. Other senders become attributed user data in a JSON envelope. System instructions remain separate. The final incoming message is the current request. Disable the memory wire from Conversation Projection to LLM Inference to remove earlier history from the next run. The current message remains present. The projection also offers an Include previous messages setting.

Each run uses its frozen graph and provider bindings. To record a comparison, finish or stop the run, change the wire or projection setting, then start a new run with a unique sentinel. Inspect actual provider requests in Node Focus. Connect knowledge only to the intended inference node. Private data retains its sensitivity and remote transfer requires separate authorization.

The viewer reads recorded artifacts and real partial streams. Partial responses are uncommitted. Sequential calls can take time. Waiting consumes the global execution slot. Stop cancels an active inference. Restart restores waiting requests and interrupts active work without retry. A session can carry history into a new run by explicitly copying its committed state into a new initial value and resetting ended to false. Remove runtime private content before exporting. State is limited to 100 events, 256 KiB per artifact and 100 provider history messages. No automatic truncation or summarization occurs. Provider context windows may be smaller.

## Manual acceptance

Send two turns in Chat Reconstructed and inspect the second request. In MultiChat send to all, then select only one participant and inspect the other requests. In Intellectual Conference inspect the proposer, critic and reviewer inputs and edit recipient settings between runs. In The Useless Messenger submit a topic and observe three sequential rounds and automatic completion. Use a configured LM Studio OpenAI-compatible endpoint for manual provider acceptance. No live inference was authorized for implementation verification.

## Recording

Show the graph, open the viewer, send a question and follow up. Open MultiChat and select all, then one recipient. Show the explicit communication wiring in Conference. Run the autonomous variant and show its limit. Inspect recorded requests and disable history for a fresh run. Use actual responses for recording and label fixture evidence as fixture data.

## Local model walkthrough

Start LM Studio's local server and load a model. In **Providers**, configure its displayed OpenAI-compatible base URL (commonly `http://localhost:1234/v1`) and exact model ID. Use a trusted local endpoint and enable streaming if supported. Check the runtime deadlines for the model. Saving a provider or opening a template makes no inference call.

With owner authorization for live inference, select **New**, choose a conversation example, select the configured provider and click **Open circuit**. The resulting circuit can be edited and exported. Open **Conversation** on the canvas toolbar and click **Run workflow**. The shared provider can be changed per inference node. The open-unbound option permits later configuration.

1. **Chat Reconstructed** — select Assistant, send a question and a follow-up. Open Assistant in Node Focus and expand **Actual provider request** to inspect the earlier turn. End session when finished.
2. **MultiChat** — select Engineer, Critic and Inventor and send a topic. Read their separate panels. Select only Critic for the next message and send. Inspect the requests to confirm the other two received no new call. End session.
3. **Intellectual Conference** — submit a topic once. Follow Proposer, Critic and Reviewer in the timeline and inspect their explicitly addressed inputs. The workflow ends after its configured rounds.
4. **The Useless Messenger** — submit one topic and watch the participants exchange messages without further human input. The workflow stops at its configured limit. Stop run cancels an active call.

For recording, show each graph briefly, then use the conversation workspace. In MultiChat capture the all-recipient message and the single-recipient follow-up. In Conference show the explicit recipient labels. In Useless Messenger capture the running and succeeded states and call count. For a memory comparison, end the chat, select the wire from Assistant history’s memory output to Assistant’s memory input, choose **Disable wire**, start a new run and inspect the second request. Each new run makes new calls. Obtain authorization before each live run.

The [12 browser captures](images/c0051/) use deterministic loopback responses. The [request evidence](images/c0051/fixture-requests.json) records fixture traffic only. Live LM Studio compatibility and response quality remain for owner review.

## Example sizes

| Workflow | Nodes | Wires | Execution |
|---|---:|---:|---|
| Chat Reconstructed | 10 | 13 | One selected assistant per turn |
| MultiChat | 18 | 27 | Up to three independently addressed participants per turn |
| Intellectual Conference | 20 | 28 | Three participants over three rounds |
| The Useless Messenger | 20 | 28 | Three participants over three rounds after one human topic |

The two bounded group examples share an executable topology and differ in presentation. To change selective communication, edit the recipient IDs on a participant's Conversation Append node, then start a new run. Only explicitly delivered events enter another participant's projection.

The [fictional private-knowledge request trace](images/c0051/fixture-knowledge-requests.json) shows the connected Engineer request alongside the independent Critic and Inventor requests. The captured follow-up addresses Critic alone.

## C005.1.1 conversation workspace

Open **Conversation** on the canvas toolbar, the viewer card, or the Operator Dock. The workspace shares the editor's run and durable interaction. **Back to graph** returns to the same circuit. Select a session to browse its recorded graph and events. Switching views does not run or resume anything. The selected session and unsent message remain available while switching within the open workflow.

Set the Conversation Viewer presentation to **participants** for aligned response columns or **timeline** for chronological messages. Each round uses the recorded turn number and sender and recipient IDs. Previous rounds remain visible. A participant who was not addressed has a placeholder, and an addressed participant shows the status of that turn's attempt. Columns follow the recorded participant order. Large sets scroll horizontally at a minimum column width. Timeline presentation gives single-participant conversations a centered reading area and displays shared discussions in event order.

Participant names and colors follow the recorded participant list. The response menu offers expansion, copying and canvas navigation. Session details expose technical status and call count. Private conversations and private partial outputs require disclosure. Streaming text remains uncommitted. The workspace follows new content near the bottom and offers **Jump to latest** when reading older content.

For conversation-shaped adaptive interactions, recipient chips select all initially and retain the selection during the session. A single recipient is automatic. **Enter** sends, **Shift+Enter** inserts a newline, and composition input is respected. **Session actions** contains End session when the workflow declares it. **Stop run** cancels active execution. During generation, the composer accepts a draft for the next turn and replaces Send with Stop run. The next message can be sent when the workflow requests human input. Autonomous workflows show no composer after their initial human input.

Custom workflows can reuse the registered viewer and the existing adaptive interaction presentation. The compact composer recognizes the supplied text, recipients, send and optional end action contract. Other adaptive specifications retain their general controls. Routing is still validated by Conversation Append. The presentation derives active attempts from connected Conversation Projection nodes. Split presentation is deferred. There is no separate conversation store or inference runtime.

See the [recording walkthrough](WORKFLOW_DEMOS.md#c00511-conversation-recording) for fixture evidence and the owner procedure.

## Context Usage

Conversation Projection records the selected participant's visible event count as bounded artifact metadata. The inference send records the count sent through the directly connected projection. Disconnecting memory leaves the current event only. See [Context Usage](CONTEXT_USAGE.md) for privacy and limitations.

## CW.1 daily chat

Open Chat Reconstructed and choose Conversation. Send directly from the composer. Stop cancels the current run. A follow-up starts a new bounded run with committed history, excluding unfinished output. Retry last message resubmits an unanswered prompt once. The existing graph, provider settings and recorded metrics remain available. See [CW.1 review](CW_1_REVIEW.md).
