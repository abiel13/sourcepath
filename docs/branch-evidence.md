# Branch evidence

Sourcepath instruments supported control-flow sites inside traced top-level server functions. The current subset covers if statements and try/catch bodies. A source location identifies each site within a build. A span ID identifies the invocation that encountered it.

An if condition is evaluated once and passed through unchanged. The observer records the truthiness used by the original if statement. Short-circuit behavior remains in the original condition. For try/catch, a marker at the beginning of each body records whether that body was entered. Both bodies can be observed in the same failed invocation.

The request scope carries branch metadata through async work. The response batch includes the existing request marker and at most eight sites, with a 2048-character cap. The inspector accepts the batch for the current interaction and renders entries only when the owning server span also matches the request. Separate requests never share a branch budget or parent ID.

Observed entries use mint and an explicit text label. Grey alternatives are unobserved within the selected interaction. A false fallthrough links to its conditional when there is no explicit else body. Unreached sites, callbacks outside the supported function boundary, switch statements, and transport losses can leave no evidence. The absence of a branch entry does not establish global coverage.

In the Pocket Ledger fixture, the real successful save entered `handle`'s try body. A separate malformed-JSON request entered both the try and catch bodies at the same site under a different span. Playwright reversed delivery of two real successful responses and each retained its own branch evidence.

- [Success](demo-recording/branches-success.png)
- [Failure](demo-recording/branches-failure.png)
- [Request evidence](demo-recording/branches-overlap-verification.json)
