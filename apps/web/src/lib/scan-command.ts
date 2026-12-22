/** dt scan fills Personal unless told otherwise. A name a shell could misread is replaced by the id, which dt takes too. */
export function scanCommand(ws: { id: string; name: string; kind: string }) {
  if (ws.kind === "PERSONAL") return "dt scan ~/code";
  return `dt scan ~/code --workspace ${/^[\w][\w .-]*$/.test(ws.name) ? `"${ws.name}"` : ws.id}`;
}
