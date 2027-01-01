# Local security boundaries

- The launcher binds services to loopback and checks its fixed ports.
  Loopback and CORS provide no authentication against other local processes.
- The packaged retrieval service accepts the project root selected by the
  launcher. Source candidates resolving outside that root are skipped.
  The standalone development API accepts an explicitly supplied local path.
- The preview accepts loopback HTTP URLs without credentials, queries or
  fragments. The iframe is sandboxed and the message bridge validates origin,
  source and payload shape. A target can refuse framing.
- Instrumentation is opt-in and limited to supported development builds.
  It records bounded identifiers, source locations and operation metadata.
  It excludes arguments, return values, bodies and database values.
- A confirmed SQLite statement does not prove an enclosing transaction
  committed. Branch alternatives are scoped to the recorded invocation.
- Generation is disabled by default. Opting in sends query text, ranked
  snippets and available handler and HTTP metadata to Gemini. Keys remain
  server-side. Local embedding caches contain source text.
- No API endpoint writes source files. Setup writes a config only when no
  existing Next configuration is present. Removal preserves edited files.

See [SECURITY.md](../SECURITY.md) for reporting and [RC3 verification](rc3-verification.md)
for the tested boundaries and limitations.
