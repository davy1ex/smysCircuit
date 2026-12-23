# C008.1 Web Search and Source Inspection

See [Explicit source selection](SOURCE_SELECTION.md) for the shared turn and graph selection boundary.

For the current graph-driven chat example and migration behavior, see [Graph-driven chat workspace](GRAPH_DRIVEN_CHAT.md). The earlier composer inserted a temporary research branch into the run snapshot.

For standalone model-selected search and reading, see [Researcher](RESEARCHER.md).

## Use

In Models & Providers, enter a Brave Search API key under Web Search and trust https://api.search.brave.com. The key is encrypted with the local vault and is excluded from workflow exports. Saving settings makes no request. Brave Search requires an account and may charge for searches. See the [API reference](https://api-dashboard.search.brave.com/api-reference/web/search/get).

Open **Templates → Web Research**. Configure a model binding, edit the question and search filters, and run. Review the research access dialog before authorizing. The Inspect Sources node offers Research Viewer in Node Focus. History retains the search, snippets, read outcomes and source links.

For chat, open **Chat with Search**, enable **Web research** in the composer, and send a question. The composer recognizes Reddit, explicit domains in common English search phrases, and “last two years” or the corresponding Russian phrase. It shows the effective filters. Authorize the research plan, then open Research Viewer beside the conversation. The submitted message becomes the search query. Turn the option off for ordinary chat. Search is explicit for each turn.

## Graph contract

- **Web Search** accepts optional text on `query`, overriding the configured query. Configure an optional site domain, inclusive date bounds and a result limit of 1–20. An empty Domain searches the whole web. `google.com` restricts results to that site. Select the search provider separately. Its `results` port carries `core.web-search-result@1.0.0`.
- **Inspect Sources** accepts that result type and reads up to `maxPages` (1–8) in result order. It outputs `core.research-result@1.0.0` and a Context port. Connect Context and the question to LLM Inference, then its response to Markdown Viewer. The portable example is `examples/workflows/31-web-research.json`.
- Context contains the URL and actual page text for successful reads. Failed reads contribute explicitly labelled search snippets. Skipped results contribute nothing. Context documents have application-computed hashes. The recorded model request shows the delivered material. The viewer identifies delivery by the recorded context artifact identity.
- Source text is untrusted data. It cannot grant capabilities or schedule actions. Ask the model to cite URLs and distinguish snippets from pages. Model citations remain fallible. Research Viewer opens original links and displays the actual evidence.

## Limits and security

Each run permits five search requests and twenty page requests, within the workflow active-time budget. Stop cancels pending requests and prevents subsequent steps. A completed search remains recorded if inspection is stopped. An in-progress inspection commits its results only when it finishes. Individual read failures remain visible.

Only HTTPS public IPv4 destinations are read. DNS addresses are checked and pinned. Redirects, compressed responses and oversized responses are rejected. Requests have a 15-second deadline. HTML extraction is basic and may miss content rendered by JavaScript. Reddit and other sites may deny access. Private-marked input cannot be sent to search. Search and page access require plan-bound authorization.

Brave supports custom page-age ranges and site query operators. Results are additionally checked for domain membership and known page dates. Brave's page age may be a modification date. Unknown dates remain visible with a warning and cannot establish publication within the requested period. No video transcript connector is implemented. YouTube search can return indexed video pages, and reading a page does not retrieve a transcript. Search costs are not reported by this adapter.

## Acceptance

Use a configured Brave key and trusted model only when ready to authorize external access. For offline verification use `npm run check` and `npm run build` with Node 24. The research integration tests use a deterministic search and read gateway and a loopback model fixture. The browser test uses the production web build with the same local fixtures. Run `CAPTURE_C008=1 npm run test:e2e -- tests/e2e/research.spec.ts --workers=1` to record the chat-to-source scenario under ignored `.data/c008-1/`.

Check the domain, time range, unknown-date warning, empty results, provider errors, a failed source, Stop during inspection and the restored run in History. Open the source from Research Viewer. For the ordinary graph, run Web Research and inspect the same viewer on Inspect Sources. Live Brave access and live inference require separate owner authorization for coding agents.

## First-run setup

Enable Web research in chat. If Brave has no key, choose Configure Brave, enter the key and trust the destination. Save the settings and choose Continue sending. The message and effective filters remain available throughout. Review and authorize external access before the run starts.

A rejected key offers Configure Brave again. Rate limits and network failures are reported separately and allow an explicit retry. No automatic retry or connection probe is performed. Saving a key confirms local configuration only. Brave validates it on the next authorized search.

The browser fixture scenario covers missing and rejected keys, rate limiting, network failure and successful source inspection. Run `CAPTURE_C008_SETUP=1 npm run test:e2e -- tests/e2e/research-setup.spec.ts --workers=1` to record it locally under ignored `.data/c008-setup/`.
