const { join, relative, sep } = require("node:path");

module.exports = function sourcepathLoader(source, inputSourceMap) {
  const callback = this.async();
  const fileName = relative(this.rootContext, this.resourcePath).split(sep).join("/");
  const server = this.getOptions().server === true;
  const route = /^src\/app\/(?:(?:[A-Za-z0-9_-]+|\[[A-Za-z0-9_-]+\])\/)*route\.[jt]s$/.test(
    fileName,
  );
  const supported = server
    ? route || /^src\/server\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[jt]s$/.test(fileName)
    : /^src\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[jt]sx$/.test(fileName);
  if (!supported) {
    callback(null, source, inputSourceMap);
    return;
  }
  for (const dependency of [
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
    : import("./instrumentation/transform.mjs")
  )
    .then((module) => {
      const runtimePath = join(__dirname, "instrumentation", "server-spans.mjs");
      const result = server
        ? (route ? module.instrumentRoute : module.instrumentServerFunctions)(
            source,
            fileName,
            runtimePath,
          )
        : module.instrumentSource(source, fileName);
      const bootstrap = [
        result.instrumentedCount || result.submitCount
          ? join(__dirname, "apps", "inspector", "public", "sourcepath-click-bridge.js")
          : null,
        result.submitCount ? join(__dirname, "instrumentation", "submit-runtime.mjs") : null,
      ]
        .filter(Boolean)
        .map((file) => `\nimport ${JSON.stringify(file)};`)
        .join("");
      callback(null, result.code + bootstrap, result.map ?? inputSourceMap);
    })
    .catch((error) => callback(error));
};
