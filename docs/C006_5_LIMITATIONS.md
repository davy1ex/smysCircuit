# Release candidate limitations

- Real LM Studio and remote HTTPS compatibility require owner-authorized manual verification. Automated inference uses loopback fixtures.
- Verified environment is macOS with Node 24. Other operating systems and physical trackpad behavior remain unverified.
- The service is intended for one local OS user. SQLite prompts, profiles and run evidence may be plaintext. Protect the data directory and vault key together.
- The provider adapter supports Chat Completions. Model discovery expects OpenAI-style model IDs and may require manual entry.
- Vite reports a large main JavaScript chunk. No measured first-load performance guarantee is provided.
- Public screenshot captures are unavailable in the candidate tree. Generate local captures with the [interface walkthrough](PUBLIC_SCREENSHOTS.md). Historical review links may reference local-only evidence.
- Artwork provenance, GitHub security settings and independent first-time usability acceptance need owner review. See [publication security](PUBLICATION_SECURITY.md).
