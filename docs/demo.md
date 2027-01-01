# Automatic development trace demo

This prototype supports an explicit Next.js Webpack development build with application files in `src/`. The target app must opt in by serving `sourcepath-click-bridge.js` from its own origin, marking safe buttons or links with a static `data-sourcepath-label`, and wrapping its Next config only when `SOURCEPATH_INSTRUMENT=1`. The loader does not run on server or production builds. Unsupported build systems return a clear error.

## Start the local demo

From `C:\path\to\Sourcepath`:

```powershell
npm run dev
npm run dev:target -- ..\pocketLedger
```

The first command starts Sourcepath on loopback ports 3100 and 8100. The second runs the detector, then launches Pocket Ledger's existing `next dev --webpack` script on port 3000 with the adapter environment set. Pocket Ledger's config keeps its normal behavior when that environment is absent. Stop the target process to disable the loader; no app source or config is rewritten by the launcher. Connect `http://127.0.0.1:3000` and the absolute Pocket Ledger directory in Sourcepath.

For another opted-in Next.js app, add the same guarded adapter to its Next config, serve the bridge locally, and mark only controls whose static labels are safe to send to the local inspector. The launcher checks for `next dev --webpack` and a Next dependency; it does not install or rewrite another app automatically.

## Evidence path

`detectBuildSystem` checks the explicit dev script. `withSourcepath` registers `sourcepath-loader.cjs` for client `src/**/*.jsx` and `src/**/*.tsx`, excluding dependencies, generated/vendor paths, and production builds. The loader calls the owner's Babel AST transform with a project-relative source path and forwards its source map. The transform inserts a namespaced runtime helper and a marker at the beginning of inline arrow `onClick` handlers. An expression body retains its return value; async handlers retain async behavior. Identifier/member handlers and other shapes are skipped.

The opt-in bridge gives each safe click a UUID during capture, then correlates only actual transformed handler entries in that click with the UUID. It sends at most 12 events to the configured inspector origin. Sourcepath checks the iframe window and exact origin, validates event shape and ordering, and sends only the active interaction's events with the existing retrieval request. No DOM contents, form values, handler arguments, or request payloads are captured. A reload creates a fresh bridge state.

**Trace** shows observed handler entry. **Source** shows a returned source match when the event location overlaps a ranked chunk. **Related Context** shows retrieved code; retrieved code does not prove execution. The optional generator receives ranked snippets and observed events with instructions to distinguish evidence from inference. Its API key remains in the Python service. Leave generation disabled to avoid external API usage.

## Verified local run

The real Add expense click on `/expenses` opened its dialog and emitted one automatic `handler_entered` event at `src/components/expense-workspace.tsx:75:109`. The matching source chunk was rank #2, lines 61–80, score 0.01639344262295082. A repeated click had a different correlation ID. Clicking the marked Clear filters control, whose handler is an unsupported identifier reference, showed the no-trace state rather than stale Add expense evidence. Reloading the preview and clicking Add expense again produced a third fresh interaction ID and one new handler event.

The recording script is `scripts/record-automatic-trace-demo.mjs`; the smoke script is `scripts/smoke-automatic-trace.mjs`. Generation was left off during recording to avoid paid usage, so the video does not contain a Gemini explanation. The execution view proves handler entry only. It does not show downstream state commits, network requests, or complete call chains.
