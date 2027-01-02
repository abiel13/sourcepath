const { join, relative, sep } = require("node:path");

module.exports = function sourcepathLoader(source, inputSourceMap) {
  const callback = this.async();
  const { projectRoot = this.rootContext, server, runtimePackage } = this.getOptions();
  const fileName = relative(projectRoot, this.resourcePath).split(sep).join("/");
  const route = /^src\/app\/(?:(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_-]+\])\/)*route\.[jt]s$/.test(
    fileName,
  );
  const supported = server
    ? route || /^src\/server\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[jt]s$/.test(fileName)
    : /^src\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[jt]sx$/.test(fileName);
  if (!supported || /(?:^|\/)(?:node_modules|vendor|generated)(?:\/|$)/.test(fileName)) {
    callback(null, source, inputSourceMap);
    return;
  }
  for (const dependency of [
    "client-transform.mjs",
    "transform.mjs",
    "submit-runtime.mjs",
    "route-transform.mjs",
    "server-transform.mjs",
    "server-spans.mjs",
    "sqlite-transform.mjs",
  ]) {
    this.addDependency(join(__dirname, "instrumentation", dependency));
  }
  (server
    ? route
      ? import("./instrumentation/route-transform.mjs")
      : import("./instrumentation/server-transform.mjs")
    : import("./instrumentation/client-transform.mjs")
  )
    .then((module) => {
      const runtimePath = runtimePackage
        ? `${runtimePackage}/instrumentation/server-spans.mjs`
        : join(__dirname, "instrumentation", "server-spans.mjs");
      const result = server
        ? (route ? module.instrumentRoute : module.instrumentServerFunctions)(
            source,
            fileName,
            runtimePath,
          )
        : module.instrumentClient(source, fileName, runtimePackage);
      callback(null, result.code, result.map ?? inputSourceMap);
    })
    .catch((error) => callback(error));
};
