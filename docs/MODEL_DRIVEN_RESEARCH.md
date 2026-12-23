# Model-driven research

For a standalone text-task workflow without Conversation View, use [Researcher](RESEARCHER.md).

## Use

Open **Templates → Model-Driven Research**, bind a trusted model and configure a search provider. Set the model provider dialect to **LM Studio** or **OpenAI** when appropriate. Open Conversation and send a normal message. Research opens the compact mode menu. Choose Manual search to supply a query and filters explicitly, or Off to run without network nodes. The application asks for research authorization before each run that can access the web.

For an existing Chat with Memory or Chat with Search graph, open **Workflow actions → Create model-driven research copy**. This creates a separate graph with the current provider bindings. The original conversation, graph and history remain unchanged. The new copy starts from the graph's initial state. Transfer selected conversation material through the existing conversation controls when needed. The copy has a newly arranged layout.

## Architecture and evidence

The old Chat with Search graph routes the entire message through Web Search when its Boolean is enabled. Its LLM receives the configured system prompt, the conversation projection and any inspected context. The former provider adapter sent no tool definitions and accepted only text responses. This explains why a model could answer or translate without requesting a search.

The new graph uses Model Research Step, Web Search, Inspect Sources, Search Results to Context, branch merges, a final LLM, Execution Date and Time and Research History. Inspect a model node in Node Focus to see its connected tools. Only direct, ready connections to the matching registered node are advertised. Search and read operations execute in those nodes. The model's proposed arguments are validated before use. The Web Search node controls the result limit and can restrict the domain and date range. Private inputs cannot be searched.

The first model can answer, search, or inspect a recorded previous search. The second can answer, search again, or inspect the first search when available. A final inference receives the resulting attributed context. Each turn allows at most two tool choices and three inference calls. Existing run-wide search, page, time and model budgets still apply. The adapter returns tool selections to graph routing. Subsequent requests carry results in the Context protocol envelope and explicit conversation messages. The graph does not send OpenAI tool-role messages.

Research History carries bounded recorded evidence from the selected preceding turn. Edits, retries and excluded conversation messages clear that carried evidence. It retains up to five searches and 40 documents within 48,000 characters. The latest search determines which sources are available for ordinal follow-ups. Search results and page reads remain inspectable in Research Viewer. The execution clock supplies the server's current local date, time zone and UTC timestamp.

## Provider support

[LM Studio tool use](https://lmstudio.ai/docs/developer/openai-compat/tools) documents function definitions on Chat Completions and returned tool calls. Native support depends on the model and its chat template. The adapter accepts JSON and streamed tool calls for explicitly selected LM Studio and OpenAI dialects. Generic and vLLM dialects currently fall back to text. A configured dialect does not establish that a particular model reliably selects tools. Multiple simultaneous tool calls and malformed arguments are rejected. Manual search remains available without native tool selection.

## Verification

See [recorded fixture excerpts](MODEL_RESEARCH_EVIDENCE.md) for the actual system prompt, tool arguments, gateway calls, history and clock context.

Run `npm run check`, `npm run build` and `npm run test:e2e -- tests/e2e/model-research.spec.ts --workers=1` with Node 24. To capture actual requests to the deterministic loopback fixture and execution events, run `CAPTURE_MODEL_RESEARCH=1 node --import tsx --test tests/integration/model-research.test.ts`. The output is stored locally in ignored `.data/model-research/fixture-evidence.json`. It includes request bodies, tool arguments, search and read calls, and committed artifacts. These are fixture results.

The integration scenario checks the five Russian dialogue turns, both streaming and JSON responses, a second search, manual search, a disabled branch and an unsupported dialect. It checks the final request for history, date and time zone. The browser test checks the compact controls and the independent copy. Existing research browser tests cover source viewing and configuration.

For manual review, send the questions in order and inspect each recorded request and Research Viewer. Verify the model chooses the expected tools and cites available sources. Live model quality and actual web search require separate owner authorization for coding agents. See [C008.1 diagnostics](C008_1_SEARCH_DIAGNOSTICS.md) for the authorized local run and its limitations.
