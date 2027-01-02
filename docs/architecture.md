# Technical reference

## Process and setup

The CLI reads the target package's development script and installed framework version. It dispatches directly to the selected development server with fixed loopback ports. Next.js setup creates a removable config when no Next config exists. Existing configs can import `withSourcepath` from the path supplied in `SOURCEPATH_ADAPTER_PATH` when `SOURCEPATH_INSTRUMENT=1`. The adapter accepts the Next config and absolute project root. Pass `--existing-adapter` to the launcher after integrating it.

For an existing ESM config, preserve the current configuration and wrap it only
when the launcher opts in.

```js
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const config = {}; // Keep your existing Next.js configuration here.

export default process.env.SOURCEPATH_INSTRUMENT === "1" && process.env.SOURCEPATH_ADAPTER_PATH
  ? require(process.env.SOURCEPATH_ADAPTER_PATH).withSourcepath(config, process.cwd())
  : config;
```

Run `npx sourcepath run --traces-only --existing-adapter` after applying the wrapper. Review
the target's Next.js configuration requirements before enabling the adapter.

The launcher starts the target on 3000, the inspector on 3100 and FastAPI on 8100, bound to loopback. `run --traces-only` skips Python initialization. The inspector connects to the target in an iframe. Browser framing policies can prevent embedding.

The Vite launcher uses `createServer` with an inline, serve-only plugin. Vite loads
the app's config and React plugin through its normal config pipeline. Sourcepath
uses a pre-transform hook for project JSX and TSX under `src` and leaves SSR
modules alone. The plugin returns the shared client transform's source map.

## Instrumentation and evidence

Webpack registers the shared loader with its development compiler. Turbopack
registers the same loader with public `turbopack.rules` for browser JSX/TSX and
Node route and server modules. The transforms add markers at supported handler,
function, await, branch and SQLite statement sites. Source locations refer to
the original files. Production and Edge are excluded from the loader rules.

The preview bridge checks the message origin and source. Supported form submissions receive an interaction ID. Mutation requests carry a request ID and correlation header. Server spans use AsyncLocalStorage to retain parent relationships across supported asynchronous work. The response carries bounded metadata back to the inspector. Client await sites retain explicit submission context. The inspector matches events by interaction and request ID and displays incomplete evidence when events are missing.

Branch sites identify supported if and try/catch alternatives. An unobserved alternative is scoped to the selected interaction. SQLite statement outcomes describe the direct operation. An explicit transaction may later roll back, so statement success does not establish a commit.

## Retrieval and privacy

The Python service accepts inspection requests for the project authorized by the launcher. It enumerates TypeScript source, chunks it, embeds text with BGE Small and combines semantic and keyword rankings using reciprocal rank fusion. The local cache contains source and query text with embeddings. It has no eviction and is intended for a single service worker.

Trace payloads contain bounded metadata and source locations. They omit request bodies, arguments, return values and database values. Optional Gemini generation sends the query, ranked snippets and available handler and HTTP evidence to the configured provider. It starts disabled. Keep the cache local and review code for sensitive content before enabling generation.

## Extension points and limits

The Webpack adapter and loader own transform registration. The instrumentation modules own supported syntax and runtime helpers. Add a synthetic fixture and a production-isolation test when extending a transform. The typed API contracts define the inspector and retrieval boundary.

Vite does not add server route or database instrumentation. Edge, production
tracing, arbitrary React state and unsupported callback or request shapes are
outside scope. Missing events can leave traces incomplete. Local source links
target VS Code.
