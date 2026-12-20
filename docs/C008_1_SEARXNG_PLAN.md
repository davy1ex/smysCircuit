# C008.1 — SearXNG search provider

## Scope

Extend the existing Web Search gateway, result format, graph and chat controls with an explicitly configured SearXNG endpoint. Retain Brave and existing definitions. Add an opt-in Compose service for a loopback instance.

## Constraints

Endpoint configuration and source-page retrieval have separate network policies. Search requests never follow redirects. Source retrieval retains the public HTTPS address checks. Provider changes invalidate the research plan. Private inputs remain prohibited. No automatic inference, provider fallback or container startup.

## Verification

Exercise normalization, dates, partial engine failures, endpoint validation, JSON errors, cancellation, persisted settings and plan authorization with local fixtures. Build the production application and run relevant browser tests. Check a real local SearXNG instance if Docker is available. Record unavailable gates explicitly.
