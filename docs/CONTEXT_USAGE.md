# Context Usage

## Use

Run a circuit with a configured provider. In **Operator Dock → Results**, filter to model inference and select a call. Expand **Context breakdown** for its content composition, window, reserve, source references and recorded request. Node Focus shows the same measurements for the selected attempt. Reveal private requests explicitly. No model calls occur when inspecting evidence.

Set **Models & Providers → Advanced → Context window tokens** to the model's documented window when known. Leave it blank if unknown. Changing the endpoint or model in the UI clears the value. Generation reserve comes from the effective outgoing output limit when one is present. Remaining capacity is an estimate and excludes generation when the reserve is unknown. A negative remainder warns of a possible overflow. The warning does not block or truncate a request.

## Request audit and contract

The LLM component resolves the explicit input, optional system override, ordered context documents and optional messages. Knowledge sources resolve selected profile sections or files into Context documents with provenance. Conversation Projection selects addressed or authored events for its participant and emits the current input and optional memory. A disconnected memory or context wire supplies nothing. The provider adapter builds the Chat Completions messages, including the JSON context envelope and any local structured-output instructions. Tool results are unsupported. Provider credentials travel in transport headers and never enter the message accounting.

The execution send boundary measures the same payload stored in the attempt. The shared [measurement contract](../packages/contracts/src/context-usage.ts) partitions UTF-8 bytes of message content into system, input, history, knowledge, connected context and protocol formatting. Document JSON and escaped input count once. Formatting includes the context prefix and JSON framing. Message roles, transport JSON and provider-specific framing are excluded. The byte counts are exact for this definition. The token estimate uses ceiling(content bytes / 4) and is a coarse local heuristic. It is not a model tokenizer. Provider prompt usage is a separate observation and may differ substantially. No exact local token count is available.

Source references identify the immediate node, port and fragment index. Private text, resource names and credentials are excluded from the summary. Inspect the protected recorded request for actual content and document provenance. Existing raw execution evidence remains local and can contain private text. Source references follow explicit inputs. Projection comparison counts events visible to the selected participant and events sent through that projection. If the memory wire is disconnected, only the current projected event is counted as sent. Other participants' content is never included in these counts. Indirectly transformed projections may lack comparison data.

The summary is stored per sent attempt in SQLite and survives restart. Connection probes retain their own summary. Historical attempts without it show unavailable. Portable workflow exports exclude runtime evidence. Provider usage is never allocated back to individual categories. Cached tokens are a subset of provider usage.

## Laboratory and acceptance

Open **Templates → Context Usage Laboratory**. Explicit creation creates a fictional local profile. Select a trusted model for Shared model. Run once with a local fixture or an owner-approved provider. The three calls share a question and system instructions. Inspect Question only, With history and With Knowledge in Results. Compare their category bytes and provider usage. Disable the memory and Knowledge wires and run again. Both categories should disappear. Reopen the run after restarting the application and verify the original measurements remain.

The [portable example](../examples/workflows/30-context-usage-laboratory.json) requires selecting a local profile section when imported directly. Template instantiation binds a fictional section. The [anonymized fixture trace](examples/c007-2-context-trace.json) records actual loopback requests without content. The fixture reports four input tokens for every call deliberately, so the estimate and provider observation can be checked independently.

## Extension and limits

A component can emit projection counts on its current input artifact metadata. The executor validates the bounded count and carries it with the committed artifact. Keep these counts free of text and participant identities. Other components need no new execution behavior. Extend the shared measurement contract and deterministic tests when a new message representation is supported. Provider tokenizers and automatic window discovery are unavailable. The configured window may differ from the server's actual setting. No automatic context selection, truncation or chat editing is provided.
