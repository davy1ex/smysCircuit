# Security and privacy

SMYS Circuits is designed for one local OS user. The server binds to loopback by default and checks Host and Origin for browser requests. There is no multi-user authentication or OS sandbox. Do not expose it through a public reverse proxy or shared network listener.

## Reporting a vulnerability

Use the repository's private vulnerability reporting channel if the owner has enabled it. Until a private channel is listed, contact the repository owner privately through their published contact method. Avoid posting credentials, private prompts, databases or exploit details in public issues. Include the affected commit, a minimal fictional reproduction and the impact.

## Local data

The default data directory is `~/.thinking-circuits`. Set `CIRCUITS_DATA_DIR` to use a separate owner-only directory. The database, WAL files and execution evidence can contain plaintext prompts, personal knowledge and model responses. Provider credentials are encrypted with AES-256-GCM using a separate local `vault.key` stored alongside the database. This protects the credential field in the database, and anyone able to read both files can recover it. The key does not encrypt profiles or run history.

Keep backups private and review exported workflows before sharing. Literal node text can contain sensitive data. Portable exports omit local credentials and execution history, but cannot detect secrets typed into ordinary text fields.

## Network and execution

Inference sends the explicitly assembled request to the configured provider. External endpoints require endpoint trust, and private inputs to external inference require separate plan-bound approval. A connection test makes a provider request after explicit approval. Editing, importing and opening a workflow do not authorize inference. A local provider can itself contact other services, which is outside the application's control.

The application has no built-in telemetry sender. Package installation and browser installation can access package registries. Source extensions run with the server's OS permissions and require manual review. Markdown HTML is skipped and rendered links and images are inert. Model output and imported text can still contain misleading instructions.

See [Security implementation](docs/SECURITY.md) for technical boundaries and [publication audit](docs/PUBLICATION_SECURITY.md) for release review evidence.
