# SearXNG search provider

## Local instance

From the repository root, with Node 24 and Docker Compose installed, prepare the private configuration and start the optional service.

```sh
node scripts/prepare-searxng.mjs
docker compose -f local/searxng/compose.yml up -d
docker compose -f local/searxng/compose.yml logs -f searxng
```

The service binds to **127.0.0.1:8080**. It starts only when you run Compose. The preparation script creates a random instance secret in `.data/searxng/settings.yml` and preserves an existing configuration. The directory is private to the host user. The mounted file is readable inside the container. Keep it out of version control and backups shared with others. The Compose cache uses a named volume.

Stop the service with

```sh
docker compose -f local/searxng/compose.yml down
```

The example enables DuckDuckGo, Google and Bing web engines without API keys. These engines can rate-limit or block automated traffic. Other engines may require keys or additional setup. The template uses the official image's `latest` tag. Pin a reviewed image version for repeatable deployments. See the [configured engines](https://docs.searxng.org/user/configured_engines.html) and [container guide](https://docs.searxng.org/admin/installation-docker.html).

For the standalone model-selected workflow, follow the [Researcher guide](RESEARCHER.md).

## Configure and search

1. Open **Models & Providers → Search providers** and select **SearXNG**.
2. Enter `http://127.0.0.1:8080` or the base URL of your own server. Trust the endpoint and save.
3. Choose **Test connection**. This sends a fixed test query to the saved instance and checks JSON output. No API key is required by this adapter. A public instance must allow JSON and access from your client.
4. Open **Templates → Web Research**. In Web Search choose the application default, Brave or SearXNG. Set the query, optional site domain, dates and result limit. Leave Domain empty for a whole-web search. Review the destination in the research authorization dialog and run.
5. Open **Research Viewer** on Inspect Sources. For chat, open **Chat with Memory**, enable **Web research**, select a search provider and send. Review the destination and open Research Viewer beside the conversation.

The selected server receives the query. A public server can log it and forward it to upstream engines. HTTP connections are unencrypted. Switching providers or editing a base URL is explicit. Settings and the last test status persist locally. A query-free JSON readiness check runs after research authorization and before execution. If it fails, the chat draft remains in the composer. Retest after changing server settings.

## Filtering and security

The adapter sends `site:` for a domain and checks result hostnames locally. It sends a broad `time_range` when the lower date bound fits an available day, month or year range. Engine support varies. Known publication dates are checked against the exact bounds. Unknown dates remain visible and are marked unverified. Results from responding engines are retained when others time out. See the [Search API](https://docs.searxng.org/dev/search_api.html).

Search requests contact only the explicitly configured endpoint and never follow redirects. Source inspection retains the existing public HTTPS and DNS checks, address pinning, size limits and redirect rejection. Local search endpoints do not grant permission to read local pages. Private-marked inputs cannot be searched. Results and source text remain untrusted.

## Manual acceptance

- Configure the loopback instance without a Brave key, test JSON, then run Web Research. Open a result from Inspect Sources and check the recorded source in Research Viewer.
- Search from Chat with Memory and check the destination, citations and viewer.
- Set a domain and date range. Check known dates, unknown-date warnings and partial engine failures.
- Stop a running search or inspection. Confirm no further work starts and completed evidence remains available.
- Stop the server or remove `json` from `search.formats` and restart SearXNG. Confirm the error and the preserved chat draft. Restore JSON, retest and retry.
- Restart SMYS and confirm the selected provider and URL remain. Choose Brave again to verify its saved key remains available.

The automated tests use local HTTP fixtures. They cover JSON failures, redirects, cancellation, restart, the graph, and chat presentation. A successful connection test against a real instance can still return no results when upstream engines block requests. Live model inference requires separate owner approval.
