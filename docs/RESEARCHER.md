# Researcher

[Researcher](../examples/workflows/34-researcher.json) is a standalone, portable canvas workflow. It accepts a text task and displays a Markdown answer. Opening the template only loads its definition. It does not call a model or search provider.

## Configure and run

1. Configure a trusted model in **Models & Providers**. Select the **LM Studio** or **OpenAI** dialect for a model and chat template that support native function tools. Saving a provider does not establish that the model selects tools reliably.
2. Configure **Models & Providers → Search providers**. Select SearXNG, enter the base URL and explicitly trust it before saving. For a local instance, follow the [SearXNG setup guide](SEARXNG_SEARCH.md) and enable JSON output. A public instance can log queries and forward them to upstream engines. Testing a real connection makes a request and needs authorization. Brave is also supported with its own trusted endpoint and key.
3. Open **Templates → Researcher**, inspect the graph and choose **Use template**. In the workflow guide bind `demo-model` to the configured provider. Edit **Research task** on the canvas or in the Operator Dock.
4. Press **Run** on the canvas. Review the destinations in **Authorize research access** and choose **Authorize and run** only if appropriate. Cancel leaves the workflow unexecuted.
5. Read **Markdown Viewer** or the answer in Results. Open **Inspect Selected Source** in Node Focus and use **Research Viewer** to inspect the selected page, its URL, and any read failure. Inspect Web Search and the model attempts in Results or History for the actual arguments and requests.

The task is the only required user text. Model tool arguments fill the search query, optional domain and date bounds, and the one-based source index. Leave Domain empty for a whole-web search. A value such as `google.com` filters results to that site and its subdomains. Choose Google or other upstream engines in SearXNG itself. Choose the search provider separately in settings or on the Web Search node.

## Graph and limits

The [registered research components](../packages/components/src/model-research.ts) and [search and inspection nodes](../packages/components/src/research.ts) run through the existing sequential executor.

- The task and execution clock feed **Choose research action**. It may answer directly or emit a validated research query to **Web Search.request**.
- Search results feed **Search Snippets**. The second model sees the task, clock and snippets. It can answer, select one result for **Inspect Selected Source.selection**, or request one additional search.
- The second search uses **previous** to reuse an identical request. Its snippets or the selected page context feed the final synthesis along with the first snippets and clock. The branch merges select the active answer. An empty search produces an explicit no-results context.
- The graph allows at most two searches, one page read and three model calls, within a 300-second active budget. Existing run-wide limits and cancellation still apply. The second search supplies snippets only. The first result set is the one available for page selection.
- Search and page text are untrusted data. Private-marked inputs cannot be sent to search. Private external model transfers require separate plan-bound approval. Public HTTPS reads may fail due to access restrictions, redirects or extraction limits. A failed read is labelled as a snippet. Model citations can still be wrong, so verify them against the recorded evidence.

Only direct, ready tool connections are advertised. Invalid arguments and provider errors stop the run with an error. Models without native tools may answer without searching, and a generic dialect receives no tool definitions. For a manual search use **Web Research**, enter the query and optional filters, bind a model and run. That graph reads up to three results in order.

## Existing templates

[Web Research](../examples/workflows/31-web-research.json) sends task text to `Web Search.query`, sends results to `Inspect Sources`, then supplies the task and context to ordinary LLM Inference. It has no model tool selection. The user supplies the task and may edit the query override, domain, dates and limits. A connected query overrides the configured query. Web Search.previous reuses matching results when connected; it does not select a tool. The universal template now starts with an empty domain. Existing saved graphs retain their configuration.

[Model-Driven Research](MODEL_DRIVEN_RESEARCH.md) remains the bounded conversation example 33. Its history and per-turn controls belong to that graph. Example 32 retains its explicit chat search branch.

## Verification and manual acceptance

[Integration tests](../tests/integration/researcher.test.ts) exercise loopback LM Studio and OpenAI dialects, search and read arguments, evidence, no results, direct answers, additional searches, invalid arguments, failures, budgets, private input and generic fallback. [SearXNG tests](../tests/integration/searxng.test.ts) check unrestricted and site-restricted requests. The [browser test](../tests/e2e/researcher.spec.ts) opens the gallery and runs from the canvas using local fixtures.

For owner review, use an authorized provider and a public question. Confirm the graph starts only after Run and authorization. Inspect the search request, selected source and actual URL in Results. Try a question needing no external evidence and a query with no results. Verify the answer identifies missing evidence. Model choice, source quality and live availability require separate owner acceptance. No live calls are part of the automated checks.
