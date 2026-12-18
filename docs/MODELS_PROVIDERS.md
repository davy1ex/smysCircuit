# Models & Providers

## Connect your first model

1. Open a workflow and choose **Configure providers** in its Operator guide, or open **Models** from the workspace rail.
2. Choose **LM Studio**, **OpenAI**, or **Custom OpenAI-compatible**. Give the profile a name and enter the server's base URL. LM Studio commonly uses `http://127.0.0.1:1234/v1`. For Ollama, vLLM and llama.cpp, use the server's OpenAI-compatible base URL where available.
3. Enter a key if required. For an external destination, review and trust the displayed address. **Discover models** requests `/models` only when clicked. Select a result or enter the exact Model ID manually. Servers without model listing can still be used.
4. Save the profile, then choose **Set as default**. **Test connection** asks for authorization for one small, non-sensitive inference. Saving and selecting a default make no inference requests.
5. Close Settings to return to the same workflow. The guide shows the resolved provider. Run explicitly when ready. Select another provider in a node's properties to override the default for that node. Existing explicit workflow bindings retain priority.

Use **Clear default** to remove the application fallback. Profiles are local to the installation. Names, endpoints, model IDs, limits and defaults persist across restarts. A changed destination needs fresh trust. A stored key must be replaced or removed when changing its endpoint.

## Compatibility and errors

The adapter uses Chat Completions. The selected dialect controls the permitted generation fields. Model-specific support is unknown until verified with the provider. Generic compatibility is assumed for the limited basic fields. Expand **Advanced** for streaming, dialect, sampling, output limits, request deadline and inactivity timeout. See [Inference configuration](INFERENCE_CONFIGURATION.md) for field mappings and precedence. Native schema output requires the OpenAI dialect and supported schemas.

Check the server and URL when a connection fails. HTTP 400 usually requires checking the dialect or generation fields, 401 the key, 404 the URL or model ID, and 429 the quota or rate limit. Review the timeout and server availability for deadline failures. Expand **Technical diagnostics** for the safe error code and message. A missing model listing does not establish that inference is unavailable.

## Architecture and privacy

The existing provider adapter and registry remain authoritative. Model discovery uses a bounded GET to the configured endpoint, with the same destination policy, DNS address checks and credential isolation as inference. It does not follow redirects. Discovery is explicit, and draft keys are used only for that request unless saved. No model capability is inferred from its name or list entry.

The local default stores a provider ID in SQLite. An explicit connected model takes precedence over the node's local binding. A workflow binding takes precedence over the application default when the alias is unbound. Effective provider and generation settings are captured in the execution snapshot. Portable workflows contain aliases and configuration, never provider credentials or the local default. Private external transfers still require plan-bound authorization.

Keys are encrypted with AES-256-GCM in the local database using the owner-only vault key file. The key is write-only in the UI. Protect and back up the entire private data directory. Environment-managed profiles remain read-only apart from trust and default selection.

## Extension and limits

Settings categories and preferences remain registered through the [Settings registry](SETTINGS.md). The provider page is an embedded feature with its own local storage and trust lifecycle. Add a reviewed dialect through the existing capability mapping, request whitelist, validation and tests. Arbitrary request bodies, new adapters, an Extension Manager and third-party installation remain outside this slice. Discovery supports the OpenAI-style `data[].id` response only and has a 15-second deadline. No automatic retries or background probes are performed.

See [C006.4 acceptance](C006_4_REVIEW.md) for verification and manual review.
