# C006.1 — Workflow Library and Project Management

Choose **Workflows**, search for a saved circuit, and open its card. The existing tab is focused when that project is already open. The graph preview, description, date and short ID help distinguish projects. Use the star and the card menu to manage them. **New** immediately opens a blank circuit. **Templates** retains the example catalog. The repeated example lists and the old New dialog are gone.

## Scope and storage

The library uses the existing workspace and editor. Cards contain a bounded, allowlisted geometry projection with fixed colors and indexed connections. Node labels, configuration, prompts, outputs, resource IDs and credentials are excluded from the projection and cache. Empty and invalid graphs have distinct placeholders. Unknown components have dashed outlines. Graphs over the supported 100-node limit show an unavailable preview.

SQLite migration 10 adds local project metadata and a revision-keyed preview cache. Existing IDs, names, definitions and run references remain intact. Legacy modification dates are unknown until a content edit. Opening, searching and viewport-only saves do not change modification time. Project descriptions remain separate from portable guidance. Copies receive an available name and a new ID, omit execution history, private inline context and explicit messages, and leave provider bindings and selected Knowledge resources unbound. Ordinary authored text is copied as written, so review it before sharing a copy. The existing Knowledge examples create their fictional resources and project in one transaction.

## Manual acceptance

1. Start the production build with Node 24 and a fresh owner-only temporary `CIRCUITS_DATA_DIR`. Create three circuits and give them the same name through **Edit details**. Open **Workflows** and search for that name. Compare their previews, dates and short IDs.
2. Open one card twice through the library. Confirm one tab for its ID, unchanged canvas position, and restored search and scroll. Use the star, favorites filter and sorting. Navigate with Tab and Escape.
3. Duplicate a project, edit its graph and description, and mark it as a favorite. Confirm the original remains unchanged and the preview updates after saving. Restart and check both projects and the favorite.
4. Open the card menu and cancel deletion. Repeat and confirm deletion. Check that the corresponding tab and history disappear while other projects remain.
5. Choose **New** and confirm an empty canvas. Open **Templates** and instantiate a Knowledge example. Verify no inference starts. For failure and retry, use the automated transaction test with a forced SQLite insertion failure.
6. Repeat at 1280 × 800 and 1920 × 1080. Check long titles, empty and large graphs, focus visibility and scrolling. Human assessment of visual recognition and keyboard comfort remains open.

## Evidence

Matched production captures and measurements are recorded below.

### Production captures

The same three Hello Intelligence graphs and search were used on both versions. Two projects have distinct authored summaries. All four frames were inspected visually.

| Viewport | Before | After |
|---|---|---|
| 1280 × 800 | [Before](images/c0061/before-search-1280.png) | [After](images/c0061/after-search-1280.png) |
| 1920 × 1080 | [Before](images/c0061/before-search-1920.png) | [After](images/c0061/after-search-1920.png) |
**C006.1 реализован и проверен.** C006.2 не начат.

- Библиотека с миниатюрами, поиском, избранным и управлением проектами.
- Повторное открытие фокусирует существующую вкладку.
- New создаёт пустой холст, Templates открывает каталог.
- Создание Knowledge-ресурсов атомарно.

**Проверки:** Node 24.24.0, 136 тестов и 110 браузерных тестов прошли. Один сценарий записи пропущен. При 100 проектах объём ответа уменьшился на 71,2%.

[Отчёт, замеры и снимки до/после](/Users/davy1ex/01_projects/smysCircuit/docs/C006_1_REVIEW.md)

**Локальные коммиты:** `3310c09`, `8073eac`.

Изменения AGENTS.md сохранены. Push, релиза и live inference не было. Ручная приёмка остаётся за владельцем.
![Before at 1280 × 800](images/c0061/before-search-1280.png)

![After at 1280 × 800](images/c0061/after-search-1280.png)

### Measurement method

The baseline is `d9c9ccb`, which retains the audit baseline `135b87e` and the parallel C005.3.2 changes. The implementation is measured on the same base. Both builds use Node 24.24.0, macOS 15.8.3 arm64 and headless Chrome 159.0.8154.108. Each process uses a fresh owner-only temporary SQLite directory and a random loopback port. No user database or live provider is used.

Run `node scripts/measure-workflow-library.mjs` after building. For the baseline, copy the script into the baseline checkout and pass `--baseline`. `SMYS_AUDIT_OUTPUT` selects the capture directory. The script seeds 0, 6, 30 and 100 projects, including equal names, different summaries, Brain Gym, an empty graph and a long name. It records five browser repetitions per size at 1280 × 800. Reload-to-rail and click-to-last-row attachment are automation wall times. The response byte count is the uncompressed workflow-list body only, excluding assets and other requests. The browser has no open project after the seeded initial project is deleted. These measurements do not establish paint latency or performance for 100 maximum-size graphs.

| Projects | List bytes before / after | Median reload to rail before / after | Median click to rows before / after |
|---:|---:|---:|---:|
| 0 | 2 / 2 | 34 / 33 ms | 38 / 36 ms |
| 6 | 46,824 / 9,315 | 32 / 33 ms | 38 / 37 ms |
| 30 | 91,844 / 23,327 | 50 / 34 ms | 24 / 38 ms |
| 100 | 223,164 / 64,207 | 31 / 38 ms | 47 / 43 ms |

At 100 projects the list response was 71.2% smaller. Timing varied across repetitions and the measurements show no consistent latency improvement.

## Verification

- `npm ci --offline` passed in an isolated checkout with Node 24.24.0 and npm 11.21.3. npm warned about esbuild and fsevents install scripts.
- `npm run check` passed with 136 unit, integration and architecture tests. The final targeted integration rerun also verified preservation of a legacy history row through migration.
- `npm run build` passed with the existing Vite large-chunk warning.
- `npm run test:e2e -- --workers=1 --max-failures=10` passed 110 tests. One opt-in recording capture was skipped. The final full run used the production build and isolated local fixtures.
- Library tests cover equal names, ID-based tab reuse, favorite and description persistence, confirmed and cancelled deletion, graph changes, keyboard menu navigation, a 100-node preview, private sentinel exclusion, and transactional Knowledge failure and retry. Ten fixture runs remain attached to one project in History.

## Limits and owner review

Legacy modification dates remain unknown until an edit. Preview geometry uses default node dimensions where no size is saved, and an unavailable state for graphs beyond the supported bound or invalid coordinates. Unmarked text in authored fields is copied as written. Review it before sharing. Local Knowledge references and provider bindings must be selected again on a duplicate.

Templates retain the existing catalog. The visual template gallery and its result previews remain for C006.2. Independent human review of recognition, keyboard comfort and visual layout remains pending. No live inference, push or release was performed.

## Local checkpoint

Implementation is in `3310c09`. This review and the guide updates form the following local documentation checkpoint.
