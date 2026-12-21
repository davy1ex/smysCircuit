<p align="center">
  <img src="apps/web/public/brand/mark.svg" width="72" alt="SMYS Circuits logo">
</p>

# SMYS Circuits

[English](README.md) · [Русский](README.ru.md)

SMYS Circuits is a local visual platform for composing reusable nodes into AI workflows. Build inference laboratories, document and research circuits, human review processes and compatible chat workspaces on the canvas. Inspect each node’s inputs and recorded results.

![Intellectual Department in the circuit editor](https://raw.githubusercontent.com/davy1ex/smysCircuit/5ffde0bed397f534a7d9e837f580bb6db6640a4a/docs/images/shell/grouped.png)

## Your first five minutes

With Node.js 24 and a running model server, clone and start the application.

```sh
git clone https://github.com/davy1ex/smysCircuit.git smys-circuits
cd smys-circuits
npm ci
npm run build
npm start
```

Open [http://127.0.0.1:4317](http://127.0.0.1:4317). Model weights are not included.

1. Open **Models** in the left rail. Choose **LM Studio** or **Custom OpenAI-compatible**. For a typical local LM Studio server enter `http://127.0.0.1:1234/v1`.
2. Choose **Discover models** and select a model, or enter its exact ID manually. Save the profile and choose **Set as default**. For remote HTTPS providers, supply a key if needed and explicitly trust the destination.
3. Close Settings. Open **Templates**, inspect **Basic Inference**, then choose **Use template**.
4. Open **Operator Dock** from the editor toolbar, edit **Your question** and choose **Run**. Read the result in the dock. Reopen the project from **Workflows** after restarting.

The template gallery shows cards with example results and graph previews. The editor shows the connected nodes on the canvas alongside the Operator Dock. Browsing and saving a provider make no inference requests. Run sends the workflow’s inputs to the selected provider.

## Explore and get help

- [Quick Start and troubleshooting](QUICKSTART.md)
- [Models & Providers](docs/MODELS_PROVIDERS.md) · [Operator guide](docs/OPERATOR_GUIDE.md)
- [Interface walkthrough and local screenshots](docs/PUBLIC_SCREENSHOTS.md)
- [Workflow demonstrations](docs/WORKFLOW_DEMOS.md) · [Documentation map](docs/README.md)
- [Product vision](docs/PRD.md) · [Architecture](docs/ARCHITECTURE.md) · [Feature inventory](docs/FEATURE_MATRIX.md) · [Current status](docs/STATUS.md)
- Report bugs in the [issue tracker](https://github.com/davy1ex/smysCircuit/issues). Remove private prompts, credentials and execution data first. For vulnerabilities follow [Security](SECURITY.md).

## Project status

Developer Preview. The app stores local projects and execution evidence in SQLite. Protect the data directory and its vault key. See the [roadmap](docs/ROADMAP.md), [release review](docs/C006_5_RELEASE_REVIEW.md) and [contribution guide](CONTRIBUTING.md).

Original project code is under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for other terms.
