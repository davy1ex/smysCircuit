# SMYS Circuits 0.1.0-rc.1

Release candidate for owner review. The proposed version follows the existing 0.1.0 package version and Developer Preview history. No release or tag has been created.

## Highlights

- Browse saved workflows with previews, search, favorites and project management.
- Explore the template gallery by use case and create an independent circuit from Basic Inference.
- Configure LM Studio or a custom Chat Completions-compatible provider, discover models explicitly and set a local default.
- Inspect typed inputs, execution evidence, human decisions and bounded feedback in the editor.
- Manage local preferences through Settings. Workflow exports omit local provider credentials and execution history.

## Upgrade guidance

Stop the application and back up the entire private data directory, including `vault.key`, before upgrading. Startup applies SQLite migrations. Keep the backup until the upgraded projects and history have been checked. The default directory is `~/.thinking-circuits`; use `CIRCUITS_DATA_DIR` to select another private directory.

## Review

Follow [the manual checklist](C006_5_ACCEPTANCE.md) and [release review](C006_5_RELEASE_REVIEW.md). See [known limitations](C006_5_LIMITATIONS.md) before distribution.
