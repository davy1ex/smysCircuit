# Programmable conversations

Open New and choose Chat Reconstructed, MultiChat, Intellectual Conference or The Useless Messenger. Select a configured provider in each LLM node or bind the shared demo-model alias in workflow settings. Run, enter a message and select recipients. Send resumes the existing run. End session commits the ending without another model call. Stop cancels the run. The viewer opens from its canvas card or the Operator Dock. Switching views preserves the run.

## Build a circuit

Initialize Structured Value with version 1, participants (stable id, name and human/model kind), an empty events array and ended false. Connect Loop State to Conversation Append and a Human Interlock or Adaptive Interaction result. Configure sender and recipients, or use action mode with send and end actions and a recipients selection field. Conversation Projection selects a participant by ID. Wire its input and memory to LLM Inference, active state and response to Append, and skip and appended state to Branch Merge · structured. Chain participants explicitly. Connect the final state to Conversation Viewer. Use the viewer state as loop feedback and an explicit Boolean as the stop condition. Configure finite iterations and call budgets.

For independent chat, address AI responses to the human only. For shared discussion, address responses to the specific participants who should receive them. For bounded autonomous discussion, seed the topic once and compare the loop index to a round limit. The supplied conference and autonomous graphs use the same structure with different editable settings.

## Visibility and limits

Events record sender, recipients, sequence, turn and source artifact. The viewer can display all committed events while projection selects only addressed or authored events. Own responses become assistant messages. Other senders become attributed user data in a JSON envelope. System instructions remain separate. The final incoming message is the current request. Disable Include previous messages on a projection to remove its earlier history from the next run. The current message remains present.

Each run uses its frozen graph and provider bindings. To record a comparison, finish or stop the run, change the wire or projection setting, then start a new run with a unique sentinel. Inspect actual provider requests in Node Focus. Connect knowledge only to the intended inference node. Private data retains its sensitivity and remote transfer requires separate authorization.

The viewer reads recorded artifacts and real partial streams. Partial responses are uncommitted. Sequential calls can take time. Waiting consumes the global execution slot. Stop cancels an active inference. Restart restores waiting requests and interrupts active work without retry. A session can carry history into a new run by explicitly copying its committed state into a new initial value and resetting ended to false. Remove runtime private content before exporting. State is limited to 100 events, 256 KiB per artifact and 100 provider history messages. No automatic truncation or summarization occurs. Provider context windows may be smaller.

## Manual acceptance

Send two turns in Chat Reconstructed and inspect the second request. In MultiChat send to all, then select only one participant and inspect the other requests. In Intellectual Conference inspect the proposer, critic and reviewer inputs and edit recipient settings between runs. In The Useless Messenger submit a topic and observe three sequential rounds and automatic completion. Use a configured LM Studio OpenAI-compatible endpoint for manual provider acceptance. No live inference was authorized for implementation verification.

## Recording

Show the graph, open the viewer, send a question and follow up. Open MultiChat and select all, then one recipient. Show the explicit communication wiring in Conference. Run the autonomous variant and show its limit. Inspect recorded requests and disable history for a fresh run. Use actual responses for recording and label fixture evidence as fixture data.
