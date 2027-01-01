# Sourcepath 0.1.0-alpha.1

Sourcepath is a local inspector for opted-in Next.js App Router applications using Webpack development mode. The verified environment is Windows x64, Node 22.21.1, npm 10.9.4, Python 3.13.2 and uv 0.7.5. The tested Next.js versions are 16.2.6 and 16.5.3.

Follow supported interactions through handler and nested call evidence, HTTP requests and outcomes, and supported SQLite statement operations. Inspect observed branches and statically identified alternatives that were unobserved in that interaction. Open source links at the recorded location. SQLite statement success does not establish a later transaction commit.

Local hybrid retrieval shows likely relevant code. Trace markers are the evidence of execution. Missing instrumentation or events can leave a trace incomplete. Turbopack, Edge, production instrumentation and arbitrary state tracking are outside the verified scope. The demo uses local evidence mode. Live Gemini explanations were left disabled.

## Contributor roadmap

| Issue                         | First contribution and acceptance                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Linux and macOS compatibility | Run a disposable packaged fixture and record supported runtimes, process cleanup and source link behavior.   |
| Turbopack investigation       | Document viable development-only extension points and build a synthetic capability test.                     |
| Other frameworks              | Document adapter requirements using one minimal non-Next fixture.                                            |
| Trace coverage                | Add a synthetic fixture for one unsupported handler or async form and establish a semantics regression test. |

Start with a reproducible fixture and a scoped issue before changing instrumentation.

## How it ships

The launcher starts the opted-in target, inspector, and optional Python retrieval service on loopback. A development-only Webpack adapter adds trace markers. The bridge and request correlation carry observed events into the inspector. Retrieval uses a local cache and a separately scoped project root. The npm tarball ships the launcher, inspector sources, instrumentation and locked Python service. It excludes model weights, workspaces and recordings.
