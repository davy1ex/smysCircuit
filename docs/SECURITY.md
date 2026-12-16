# Security and privacy

## C001 implementation

The server accepts exact loopback Host and Origin values. Mutations require an Origin. Provider destinations use pinned public IPv4 addresses for HTTPS or the explicitly selected localhost/127.0.0.1 endpoint. IPv6 and redirects are unsupported. Provider keys use AES-256-GCM in the local vault; optional environment keys stay in process memory. The dedicated data directory must be owned by the operator with mode 0700. Vault key and database files use mode 0600. The source extension mechanism is trusted code and does not provide isolation.

## Local boundary
Bind only to IPv4 loopback by default; exact Host/Origin checks and same-origin API; reject foreign/missing Origin for browser mutation endpoints (explicit narrowly scoped non-browser mechanism if needed), no permissive CORS; CSP and framing protection, safe Markdown. No telemetry or remote listener. Single trusted OS account; malware or same-account attacker is outside isolation promise. Do not expose publicly without separate authentication/threat model.

## Providers and secrets
GUI credential input write-only. AES-256-GCM per-record random nonce, AAD binds profile and normalized endpoint, separate owner-only local key file, fail safely if missing. Env credentials not persisted. No keys in exports, logs, event traces, errors, browser storage or request inspector. Key retention prohibited on endpoint change; explicit replace/remove. Validate HTTPS remote endpoints and explicit loopback HTTP local inference; reject forbidden URL schemes, userinfo, redirects, DNS/private network surprises, link-local/metadata addresses; local allowlist for approved inference endpoints. Pin resolved address for outbound connection to avoid rebinding; verify TLS. External endpoint trust is explicitly granted at configuration and bound to the normalized destination. Changing it invalidates trust. Existing external profiles require trust before use. Loopback endpoints need no additional trust prompt. Profile snapshot revisions prevent unauthorized destination change between planning and send. Backup whole data directory with matching vault key and owner-only permissions; stop process first.

## Personal context and files
Local profile is editable by user, initially empty. Named sections chosen explicitly per node; no inferred religion, health, politics or personality. Files and profile may contain sensitive data. Use workspace-managed root plus individually owner-authorized directories/files; canonical path checks, prevent traversal and symlink escapes, revalidate at open/write, reject unsafe symlinks/races where platform guarantees unavailable. UTF-8 text only P0; file count/size caps, sorted traversal, no hidden files or credential files by default. No arbitrary home-directory read. Save File writes within approved root; no implicit overwrite, atomic replacement where supported, explicit confirmation on existing destination. No side effect from opening/importing workflow.

Profile sections, file contents and model inputs are local plaintext by default; vault protects credentials, not all personal artifacts. UI explains retention, offers explicit run deletion and clear pins/references as needed; deleting a profile section does not silently erase historical snapshots. User controls backups/deletion. No claim of secure disk erasure.

## Disclosure gate
Before cloud calls display destination, selected data sources, relevant sensitivity and actual resolved input preview. Run authorization covers specific destination and declared local source scope; if runtime-produced sensitive data or changed sources fall outside approval, block before sending and require fresh explicit consent. Treat derived outputs of sensitive inputs as sensitive unless user explicitly reclassifies. A disconnected wire must not leak via previous history or pins; deliberately selected pins show provenance and sensitivity. No auto transfer of profile data. Separate task approval from data disclosure authorization. Inspect raw logical payload sanitized for secrets; source data remains visible locally to operator, export opt-in only.

## Untrusted data and extensions
Imported workflow JSON validated, bounded, no code, no automatic installs or execution. Unknown components blocked. Ignore instructions inside retrieved documents as authority to perform actions; label sources and separate from system instructions. This reduces but does not eliminate prompt injection; P0 LLM has no tools/side effects beyond explicit provider call, graph controls file sinks. Source-installed community code executes with OS permissions; require owner review, rebuild and manual registration. Capabilities are not sandboxing.

## Deferred Python and tools
Do not create a generic FastAPI arbitrary-code endpoint in P0. If approved later, prefer a bounded child process with explicit trusted-code consent, timeout/output caps, process-tree termination, isolated workdir and reduced environment; real sandboxing is separate and must not be claimed. Imported code inert. Researcher uses chosen search API and separate fetch with SSRF defenses, quotas, citations/provenance; tool-call support requires verified provider capabilities, tool schemas, explicit permissions and bounded loop. Telegram/remote workflow invocation require effect approvals and no auto replay.

## C002 boundaries

Explicit context and message sources enter requests only through enabled connections or deliberately replayed snapshots. System overrides replace inline instructions. Model references resolve through existing local provider bindings and vault trust checks. Pins and history remain local and are excluded from workflow exports. Embedded text is included and may contain private information, so the export dialog offers a preview.

Imported drafts cannot execute source code. Known configurations are strictly validated and credential-named configuration fields are rejected recursively. Literal text can still contain sensitive information entered by the operator. The request inspector records the same logical body serialized for HTTP and excludes authorization headers. File, profile and tool capabilities remain unimplemented.

## C002.2 private context

Embedded documents may be marked private. Derived artifacts retain private sensitivity, including transformations and pins. A plan containing private inputs to external inference requires a separate explicit transfer approval bound to the plan hash. The executor checks actual input sensitivity before sending. Unexpected private data without approval blocks the call. Loopback inference remains local. The export dialog reports embedded private document counts. Review literal text before sharing, since sensitivity labels cannot detect all secrets.

Context is serialized as user-role data with JSON escaping. Role separation and escaping do not eliminate prompt injection. Trusted source extensions retain local OS permissions.
