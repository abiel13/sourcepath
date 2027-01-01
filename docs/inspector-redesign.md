# Inspector redesign review

The redesign keeps the application preview beside the inspector and makes the correlated click and received handler events the main visual sequence. Mint identifies observed evidence. Retrieved source remains a separate view with a focused line and a project-relative path.

## Visual review

The local Playwright captures cover 1440 × 900 and 1920 × 1080. The comparison below uses the same Pocket Ledger interaction on both sides.

- [Before and after](demo-recording/inspector-redesign-before-after.png)
- [Redesigned flow](demo-recording/inspector-redesign-after-1440-trace.png)
- [Redesigned source viewer](demo-recording/inspector-redesign-after-1440-source.png)
- [Recorded demo](demo-recording/inspector-redesign-demo.mp4)
- [Short highlight](demo-recording/inspector-redesign-highlight.mp4)
- [Final video frame](demo-recording/inspector-redesign-final-frame.png)
- [Recording verification](demo-recording/inspector-redesign-verification.json)

The recording is a silent 1920 × 1080 Playwright capture encoded as H.264. The full WebM is also retained. The highlight removes the first 13.5 seconds of connection setup. The click-to-result interval remains intact. Recreate the full recording with `node scripts/review-inspector-redesign.mjs after` after starting the inspector, retrieval service and instrumented Pocket Ledger on ports 3100, 8100 and 3000. The script requires local Chrome and FFmpeg.

## Verification

- The real Pocket Ledger smoke test passed two Add expense interactions with distinct IDs, a visible dialog, and the handler at `src/components/expense-workspace.tsx:75:109`. Its returned chunk ranked second, lines 61–80.
- The browser suite passed four tests and skipped the opt-in manual live-project test. The separate real smoke test covered the instrumented click flow.
- Instrumentation, frontend unit and backend tests passed. The inspector TypeScript check, ESLint and production build passed.
- Repository-wide formatting and Ruff checks still report existing issues in unrelated files, including the handwritten retrieval modules. The Python typecheck reported existing missing annotations in `chunker.py` before it was interrupted.
- Gemini generation was disabled throughout the recording and live smoke checks. No external generation was verified.

The flow connects a captured click to received handler-entry evidence by interaction ID. It does not prove a committed render or a complete call chain. Only supported instrumented handlers appear.
