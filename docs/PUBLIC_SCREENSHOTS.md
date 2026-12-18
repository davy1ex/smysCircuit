# Interface walkthrough

The template gallery opens from **Templates**. Inspect Basic Inference to see its prepared example result or graph. **Use template** creates an editable project without running it.

The editor places the connected nodes on the canvas. The Operator Dock provides task input and recorded results. The left rail opens Workflows, Templates and Models.

## Capture the current interface locally

From a built checkout on Node 24, run

```sh
SMYS_CAPTURE_RELEASE=1 node scripts/verify-release-first-run.mjs
```

This starts a temporary production instance and loopback fixture. The gallery and editor captures are written to `.data/release-review/`. They are local development evidence and must stay out of commits and public documentation. The command also verifies one fixture run and restart. Install Playwright's browser if Chrome is unavailable.

Older review reports may refer to local captures that are absent from a fresh clone. Their text records the observed results.
