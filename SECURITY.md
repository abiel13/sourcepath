# Security policy

Sourcepath is a local development tool. Bind the inspector, target and
retrieval service to loopback. Do not expose them to a network or treat the
preview iframe as a security boundary for untrusted applications.

The packaged launcher scopes retrieval to the selected project. The inspector
validates local URLs and message origins. Instrumentation is opt-in and
development-only. Source links target project-relative locations. The API has
no source editing endpoint.

Trace capture records bounded metadata. It excludes request bodies, database
values, function arguments and return values. Supported SQLite statement
outcomes cannot establish the commit of an enclosing transaction. Local
embedding caches contain source text and should be protected and excluded
from version control.

Generation is disabled by default. Enabling Gemini sends the query, retrieved
source and available handler and HTTP metadata to the provider. Keep keys in
the server environment. Review the project before enabling external generation.

Report vulnerabilities privately through the repository host's security
advisory feature once enabled. Include the affected version, a minimal
reproduction and impact. Avoid including credentials or private source.
The repository owner must enable a private reporting channel before release.

Use GitHub's private vulnerability reporting once the repository is public and the owner has enabled it. Avoid putting private paths, credentials, trace payloads or source code in a public issue.
