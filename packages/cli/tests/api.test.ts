import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { call } from "../src/api.js";

let server: Server;
let api: string;
beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === "/half") res.writeHead(200, { "content-type": "application/json" }).write('{"ok":');
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

it.each(["/silent", "/half"])("says Dev Tower timed out: %s", async (path) => {
  await expect(call(path, { auth: false, api, timeoutMs: 200 })).rejects.toThrow(/timed out: no answer in 0.2 seconds/);
});
