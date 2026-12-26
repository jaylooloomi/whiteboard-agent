import { Server } from "socket.io";
import { roomClient } from "./room.js";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
const http = createServer(),
  io = new Server(http);
io.on("connection", (s) => {
  s.on("join-room", (id) => {
    const first = !io.sockets.adapter.rooms.has(id);
    s.join(id);
    if (first) s.emit("first-in-room");
    else s.to(id).emit("new-user", s.id);
  });
  s.on("server-broadcast", (id, data, iv) =>
    s.to(id).emit("client-broadcast", data, iv),
  );
  s.emit("init-room");
});
http.listen(0, "127.0.0.1");
await once(http, "listening");
const link =
  "https://excalidraw.com/#room=" +
  randomBytes(10).toString("hex") +
  "," +
  randomBytes(16).toString("base64url");
const args = { link, serverUrl: "http://127.0.0.1:" + http.address().port };
const a = await roomClient(true),
  b = await roomClient(true);
try {
  const tools = await a.client.listTools();
  assert.ok(tools.tools.some((t) => t.name === "read_scene"));
  assert.ok(
    (await a.call("join_room", { ...args, handle: "moli-a" })).includes(
      "connected: true",
    ),
  );
  await a.call("add_raw_elements", {
    elements: [
      { type: "rectangle", id: "test", x: 5, y: 10, width: 155, height: 80 },
    ],
  });
  const read = async (client) =>
    JSON.parse(await client.call("read_scene", { format: "json" }));
  assert.equal((await read(a))[0].x, 5);
  await b.call("join_room", { ...args, handle: "moli-b" });
  assert.equal((await read(b))[0].id, "test");
  await b.call("update_elements", {
    updates: [{ id: "test", set: { x: 105 } }],
    force: true,
  });
  for (let i = 0; i < 30 && (await read(a))[0].x !== 105; i++)
    await new Promise((r) => setTimeout(r, 100));
  assert.equal((await read(a))[0].x, 105);
  console.log(
    "Two local MCP clients joined, wrote, read and synchronized an element",
  );
} finally {
  await Promise.all([a.client.close(), b.client.close()]);
  io.close();
}
