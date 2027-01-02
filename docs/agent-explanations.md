# Existing agent explanations

## Codex

Install a recent native Codex CLI on PATH, sign in with ChatGPT using the
official `codex login` flow, and confirm it with `codex login status`.
Restart Sourcepath after changing PATH. On Windows the launcher must be able to
resolve `codex.exe`. An API-key login is ineligible for this provider.

Open the local inspector on port 3100, select Codex in the agent settings,
capture an interaction and review the exact evidence before sending it. The
shared excerpts option is off by default. Retrieval results must already be
available to include excerpts. If a project contains sensitive information,
review the preview carefully and omit excerpts. Filtering removes quoted
values and suspicious source lines, but patterns cannot identify every secret.

Sourcepath uses the existing account according to its Codex usage settings.
Included allowance and available account credits are governed by your plan.
Sourcepath checks the login method and never falls back to an API provider.
The optional existing Gemini workflow remains available separately.

## Claude Code

Claude Code documents `claude -p` and the Agent SDK for non-interactive work.
Anthropic restricts third-party apps from routing requests through consumer
subscription credentials. Its isolated bare mode requires API or cloud
credentials instead of the subscription login. Sourcepath detects the CLI
but offers no Claude invocation. No credentials are imported or copied.

[Claude Code authentication and product terms](https://code.claude.com/docs/en/legal-and-compliance)
· [Claude Code non-interactive modes](https://code.claude.com/docs/en/headless)

## Execution and evidence

The inspector owns the agent endpoint. It accepts same-origin requests from the
loopback inspector and has no API for reading project directories. Its input is
a bounded projection of the current preview's observed handler and HTTP events,
plus up to three explicitly selected excerpts from the existing retrieval result.
The provider contract accepts this evidence and yields plain text and evidence
IDs. Results are rendered as text and cited source links are resolved locally by
Sourcepath.

The Codex adapter runs in a temporary directory using `codex exec`, a
read-only sandbox, disabled shell and external tools, ephemeral sessions, and
an output schema. It drops inherited API credentials and custom endpoint
variables, requires ChatGPT authentication, filters unexpected output events,
and bounds the process duration and output. Cancel aborts the local request and
terminates the CLI when the disconnect reaches the server. A request already
sent to Codex may count toward usage.

Retrieved text is untrusted evidence. Observations establish instrumented events
only. Any explanation about what the source implies is labeled model inference.
Retrieval and runtime tracing continue independently of agent availability.

[Codex authentication](https://learn.chatgpt.com/docs/auth)
· [Non-interactive CLI options](https://learn.chatgpt.com/docs/developer-commands)
· [Codex usage and billing](https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan)
