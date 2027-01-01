export function localUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error("Enter a valid local HTTP URL.");
  }
  if (
    url.protocol !== "http:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error("Use an HTTP loopback URL without credentials, query or fragment.");
  }
  return url.href;
}
export function projectPath(input: string): string {
  const path = input.trim();
  if (
    !path ||
    path.includes("\0") ||
    !/^(?:[A-Za-z]:[\\/]|\/(?!\/))/.test(path) ||
    path.split(/[\\/]+/).includes("..")
  ) {
    throw new Error("Enter an absolute local path without parent traversal.");
  }
  return path;
}
