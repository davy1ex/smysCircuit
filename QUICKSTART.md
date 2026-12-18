# Quick Start

## Requirements

Use Node.js 24 and npm. The verified development environment is macOS. Other operating systems remain unverified. Install and start LM Studio with a model loaded if you want to run local inference. SMYS Circuits does not include model weights.

## Install and start

Clone the repository using the URL provided by its owner, then enter the checkout.

```sh
git clone https://github.com/davy1ex/smysCircuit.git smys-circuits
cd smys-circuits
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Stop the server with Ctrl+C. The `PORT` environment variable changes the loopback port. To keep a separate data directory, set `CIRCUITS_DATA_DIR` to an owner-only directory before starting.

## Connect a model

1. Open **Providers**. Add a profile with an alias, model ID and OpenAI-compatible base URL. For a typical local LM Studio server, use `http://127.0.0.1:1234/v1` and the exact model ID shown by LM Studio.
2. For a remote OpenAI-compatible service, enter its HTTPS base URL and key if required. Review the destination and explicitly trust it before saving. The adapter appends `/chat/completions`.
3. Open **New → Hello Intelligence**. Select the profile in the Operator Dock, edit **Your question** and press **Run workflow**. Read the result below the question. Use **How to use this workflow** to locate or inspect the task and result on the canvas. A run sends data to the selected provider.

A connection test is a separate request. Private data sent to an external provider requires additional approval. A local server must be running and its model loaded before a request can succeed.

## Troubleshooting

- If installation reports an engine error, check `node --version` and switch to Node 24.
- If the port is occupied, stop the other process or set `PORT` to another port.
- If inference fails, check the base URL, model ID, provider trust and server availability. Inspect the run error before retrying.
- If the data directory is rejected, ensure it is owned by your user and has mode 0700. Preserve the matching vault key when restoring a database.

See the [workflow demonstrations](docs/WORKFLOW_DEMOS.md), [operator guide](docs/OPERATOR_GUIDE.md) and [security guidance](SECURITY.md).

To reuse a configuration, select a node and choose **Node actions → Save as preset**. Select the fields to copy, then find the preset in **Nodes**. See [Component Workshop](docs/COMPONENT_WORKSHOP.md) for the source contribution procedure.
