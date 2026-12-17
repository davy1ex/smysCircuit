# Security and privacy

The trust boundary is one local OS user. This application has no multi-user authentication or OS sandbox. Do not expose it on a public interface.

## Implemented

- main.ts binds 127.0.0.1. server.ts checks Host and Origin, requires an accepted Origin for mutations, and sets CSP, framing and MIME headers. Development permits the configured Vite origin.
- Store requires an owner-only directory, creates a PID lock, and uses AES-256-GCM with a random nonce and profile ID plus endpoint as associated data. The separate vault key and database are set to mode 0600. The optional environment key stays in process memory. A missing key with an existing database fails startup.
- Provider DTOs expose key presence only. Endpoint changes require replacement or removal of a stored key. Remote HTTPS destinations require explicit endpoint-bound trust. Loopback HTTP is allowed for localhost and 127.0.0.1.
- The adapter rejects credentials, queries, fragments, IPv6 and forbidden IPv4 destinations. Remote DNS results are checked and the connection uses a pinned address. HTTP redirects are not followed. TLS uses the normal HTTPS client.
- The adapter limits request/output size and response bytes, bounds each call with a hard deadline and streaming inactivity timer, and honors cancellation. The engine bounds planned calls. No automatic retries. Probe requires a separate explicit one-call approval.
- Graph JSON is parsed as data. Known configs are validated, credential-named fields rejected recursively, and unknown types remain unresolved and cannot execute. Import never installs or executes source.
- Private context propagates through committed artifact metadata. The planner requests separate approval for identified private inputs to remote inference, bound to the plan hash. The executor checks actual input sensitivity before sending. Pins and replay retain provenance.
- Raw inspector records the logical request body without authorization headers. Markdown skips HTML and renders links and images as inert text. No automatic image fetch is made by the Markdown renderer.

## Confirmed limitations

The database and run events contain plaintext prompts, context, request bodies and outputs. The vault protects provider credentials only. Literal node text is exported and can contain secrets despite field-name checks. Export warns about embedded private documents. No retention or run-deletion UI exists.

The planner's sensitivity discovery examines known configuration shapes and graph inputs. A trusted extension can produce private data dynamically. The runtime check blocks an unapproved remote send, but a plan-wide approval is not a per-document disclosure ledger. Context labels and JSON role separation cannot prevent prompt injection or detect unmarked secrets.

Source extensions run in the server process with OS permissions. Capability declarations constrain injected services and planning, and provide no isolation from malicious code. No arbitrary Python, filesystem access, tools or side-effect service is implemented.

## Risks and future requirements

Same-account malware can read the vault key and database. PID reuse can leave a stale lock apparently live. DNS waiting is bounded by the call deadline and cancellation. The underlying OS lookup may finish later without sending a request. Localhost is treated as local and connected to 127.0.0.1. Provider compatibility and real network behavior beyond fixtures remain unverified.

Before file access, define explicit roots, canonical path and symlink handling, size limits and write authorization. Before Python, tools or community installation, define trust, isolation, quotas, cancellation, credential access, network policy and effect approvals. A source review alone does not create a sandbox. Human task approval must remain separate from disclosure or write approval.

## Audit classification

No credential disclosure or network-policy bypass was demonstrated by the reviewed tests. Confirmed implementation limits include plaintext local run data and DNS resolution outside the HTTP timeout. Potential risks include unmarked secrets, prompt injection and trusted source code with OS privileges. File sandboxing, tool permissions and durable human decisions are unimplemented protections for future slices. This review did not perform penetration testing.

## C003 human decisions

Human actions are validated and bound to workflow, run and request identity. Acceptance is single-use and committed with the artifact. Local run data includes plaintext proposals and answers. The portable workflow excludes execution history. Human Interlock controls circuit execution only and provides no OS sandbox or filesystem protection.

Runtime limits are per profile and are included in revision-bound execution evidence. Increasing them can increase resource use and provider costs. The optional token limit is sent only when configured and does not guarantee a monetary ceiling. Request inspection excludes authorization headers. Reasoning deltas are not persisted.

## Generation settings

Generation fields use a strict allowlist. They cannot replace messages, model, credentials or destination. Capability selection is manual. Request and generation evidence may include sensitive stop strings and remains in local run history.

## Bounded execution

Conditional routing suppresses inactive components. Loops require finite iteration limits, and model dispatch and active duration have run budgets. Human waits do not authorize future interactions. Private transfer checks and provider deadlines apply to every call. No automatic retries or new network capabilities are introduced.

## Adaptive interaction

Workflow-defined labels and task content are untrusted presentation data. Choices are validated against the persisted request and cannot authorize provider destinations or change runtime budgets. Human input sent to a model follows the existing provider authorization boundary. See [Adaptive interaction](ADAPTIVE_INTERACTION.md).

## Workflow binding edits

Local workflow bindings can change during execution. Runs retain the provider mapping and authorization captured in their snapshot. Changing a binding does not authorize a new call or redirect an existing run. Provider profile edits remain locked during execution.

## Personal knowledge

Profile and imported file content is plaintext in SQLite and may appear in run snapshots and request evidence. Private source selection and external transfer are separate explicit actions. The browser file picker imports a bounded copy and provides no persistent filesystem authority. No folder access or file writes are available. See [Personal Knowledge](PERSONAL_KNOWLEDGE.md) for retention and prompt-injection limitations.


## C004.2 profile authority

A profile write requires a single-use human review and a matching current-run artifact. The knowledge service checks the revision and section content in a SQLite transaction and records an idempotency receipt. Interview snapshots are private and external transfer requires separate plan authorization. Local evidence remains plaintext.

## C005.1 programmable conversations

See [Programmable Conversations](PROGRAMMABLE_CONVERSATIONS.md) and the [targeted architecture audit](CONVERSATION_ARCHITECTURE.md) for the contracts, usage, limits and acceptance procedure.
