# C008.1 final live acceptance

## Network diagnosis

The Node 24 request used a pinned IPv4 lookup callback. With automatic address-family selection, Node could request an array of addresses while the callback returned a string. The equivalent HTTPS probe failed with `ERR_INVALID_IP_ADDRESS` before an HTTP response. DNS and a separate verified TLS handshake succeeded. The gateway now explicitly selects IPv4 and disables automatic family selection for the pinned connection.

The gateway still rejects non-public DNS answers, validates HTTPS URLs, verifies TLS and does not follow redirects. DNS, TLS, timeout and connection failures now have distinct safe error messages. No HTTP proxy environment variables were present in the diagnostic process. macOS reported no system proxy configuration. Default curl and direct curl produced the same HTTP statuses. The gateway uses direct connections and does not automatically use an HTTP proxy.

The live Node gateway results were

| URL | Status | Extracted text or limitation |
| --- | --- | --- |
| https://example.com/ | 200, 171 characters | Example Domain This domain is for use in documentation examples without needing permission. |
| https://www.iana.org/domains/reserved | 200, 2,823 characters | IANA-managed Reserved Domains Domains Protocols Numbers |
| https://lmstudio.ai/ | 200, 1,846 characters | LM Studio Bionic - Agent for Work and Code |
| https://www.rfc-editor.org/rfc/rfc9110 | 301 | Redirect intentionally not followed |
| https://www.reddit.com/r/LocalLLaMA/ | 403 | Access denied |

All five resolved to public IPv4 addresses and completed TLS 1.3. See `.data/c008-network-probe.json` for addresses, HTTP status, excerpts and gateway outcomes.

## SearXNG

The local configuration exposed Bing, DuckDuckGo and Google. Four site-restricted queries covered LM Studio local models, llama.cpp quantization, Apple Silicon inference and RAG evaluation. Bing returned ten raw results for each of the first two queries and none for the other two. None of the returned URLs belonged to Reddit. DuckDuckGo and Google reported access denied or suspended access. Individual-engine probes confirmed those outcomes for the LM Studio query.

The production domain filter correctly excluded off-domain results. The HTTP 403 from Reddit and SearXNG engine restrictions are external access limitations. Research Viewer now names unavailable engines and explains when no result matches the requested domain. See `.data/c008-searx-probe.json` for raw responses, engine metadata and normalized results.

## Live dialogue

The four-turn dialogue ran with `google/gemma-4-e4b` through LM Studio and the local SearXNG endpoint. See `.data/c008-acceptance-BYWZhr/trace.json` for requests, tool calls, raw search results, execution events and the final answer. `summary.json` in the same directory provides a compact index.

1. The model requested `web_search {"query":"LM Studio Bionic обсуждения и отзывы","domain":""}` twice. The second identical request reused the first search. Bing supplied ten raw results and two survived the word check.
2. The model requested `inspect_sources {"index":2}`. SMYS read https://lmstudio.ai/ successfully and extracted 1,846 characters. The first result, https://lmstudio.ai/download, remained a snippet.
3. The comparison used the recorded first snippet and second page without another network request.
4. The final answer linked both official pages. The model correctly noted that these pages contain no independent user discussions or reviews.

The live reading path passed for the second page. Retrieval of independent discussions remains unverified because the available search engine returned official product pages and the Reddit probes returned no Reddit URLs.

## Reproduce

The following commands perform live network access. The dialogue command also calls the local model. Run them with owner authorization.

```sh
node --import tsx scripts/diagnose-research-network.mjs --allow-live-local
node --import tsx scripts/diagnose-research-engines.mjs --allow-live-local
node --import tsx scripts/diagnose-c008-acceptance.mjs --allow-live-local
```

The scripts write local evidence under ignored `.data/`. They use isolated data and leave saved workflows and conversations unchanged.
