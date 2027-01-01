import { projectPath } from "@/lib/local";

export function editorLocation(root: string, file: string, line: number, column: number) {
  const directory = projectPath(root).replaceAll("\\", "/").replace(/\/$/, "");
  const encoded = `${directory}/${file}`
    .split("/")
    .map((part, index) =>
      index === 0 && /^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part),
    )
    .join("/");
  return `vscode://file/${encoded.replace(/^\//, "")}:${line}:${column}`;
}
