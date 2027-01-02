# Sourcepath

Sourcepath is a local developer inspector for Next.js and React applications. It embeds your development app beside observed handler and HTTP evidence. Next.js can also report supported Node route, function and SQLite events.

## Demo

See the embedded preview, observed execution, ranked source and SQLite evidence
in the 83-second walkthrough of the published Webpack alpha.

https://github.com/user-attachments/assets/6a935e11-ce1a-474d-b7df-5d3fd864bdb7

<details>
<summary>Video thumbnail and link</summary>

[![Sourcepath walkthrough](https://raw.githubusercontent.com/abiel13/sourcepath/main/docs/assets/sourcepath-demo.png)](https://github.com/user-attachments/assets/6a935e11-ce1a-474d-b7df-5d3fd864bdb7)

</details>

## Requirements

Install Node 22.21.1 and npm 10.9.4. Use Next.js 16.5.3 for App Router projects
under `src/app`, or Vite 7.3.8 for React projects with JSX or TSX under
`src`. Use a direct `next dev` or `vite` npm dev
script. Next.js 16 defaults to Turbopack. Use `next dev --webpack` to select
Webpack explicitly. See the [compatibility matrix](docs/compatibility.md) for
verified combinations.

## Quick start

From your application's directory, with its dependencies installed:

```bash
npm install --save-dev /path/to/sourcepath-local-0.3.0-rc.1.tgz
npx sourcepath doctor
npx sourcepath setup
npx sourcepath run --traces-only
```

Open <http://127.0.0.1:3100>, connect to <http://127.0.0.1:3000> and enter the application's absolute directory. Interact with the app inside the preview. Sourcepath reserves those two loopback ports for its session.

Vite loads your existing configuration during launch and needs no file changes.
Next.js setup creates a removable config when none exists. For an existing
Next.js config, use the [configuration wrapper](docs/architecture.md) and run
`npx sourcepath run --traces-only --existing-adapter`. Stop with Ctrl+C and run
`npx sourcepath remove` before uninstalling. If you added the wrapper yourself,
remove it from your config before uninstalling.

Next.js users who want the alpha's local source search can install Python 3.13.2
and uv 0.7.5 and omit `--traces-only`. Local retrieval listens on port 8100 and
may download Python dependencies and BGE model weights on first use.

## Using the inspector

### Explain an interaction with Codex

Install the native Codex CLI and confirm `codex login status` reports ChatGPT
sign-in. Open the inspector on loopback port 3100, select **Codex** in **Agent
settings**, and interact with the embedded app. On **Trace**, choose **Review
evidence**, review the payload, and select **Send evidence and explain with
Codex**. You can optionally include filtered snippets from **Related Context**
when local retrieval is running. Trace-only sessions can share observed
metadata without retrieving any source.

AI explanations are optional. Tracing and local retrieval work with generation
disabled. Codex uses your existing ChatGPT sign-in and account usage settings
without an API key. Live subscription verification currently covers Windows x64.
Sourcepath can detect
Claude Code on PATH. Claude subscriptions are unavailable as a Sourcepath
provider under the published third-party authentication terms. See [agent
setup, data sharing, and limitations](docs/agent-explanations.md).

Click a supported form control, then submit it. Open **Trace** to inspect observed handler and request events and nested spans. Follow a source link to its original location in VS Code. **Related Context** ranks likely relevant code independently of runtime evidence. Data changes show supported SQLite statement outcomes. A confirmed statement does not establish a later transaction commit.

For example, in Pocket Ledger, clicking **Add expense** identifies the button's
handler in `src/components/expense-workspace.tsx`. Submitting the form shows the
observed `POST` route and nested calls, including `createExpense` in
`src/server/expense-service.ts`. The data view reports the SQLite insert outcome.
The source suggestions in **Related Context** remain separate from those events.

## Limits and troubleshooting

- Trace collection runs in development. Edge and arbitrary React state tracking are outside scope.
- React with Vite reports frontend handlers and supported same-origin mutation requests. Server route and database evidence require a supported server adapter.
- Supported syntax and request shapes are bounded. Missing events can leave a trace incomplete. Grey branches are unobserved in the selected interaction.
- If a port is occupied, stop its existing listener. If the preview is blocked by framing policy, use **Open app**.
- Retrieval and caching stay local. Optional Gemini explanations send the query and source snippets to the provider when explicitly enabled. Review sensitive code before enabling generation.

## Development

See the [technical reference](docs/architecture.md), [contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md). Sourcepath is MIT licensed. Third-party terms are listed in [third-party notices](THIRD_PARTY_NOTICES.md).
