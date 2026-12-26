import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
export async function roomClient(test = false) {
  const client = new Client({ name: "moli", version: "1.0" });
  const local = (path) => fileURLToPath(new URL(path, import.meta.url));
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        ...(test ? ["--import", local("./room-storage.fixture.js")] : []),
        local("./room-worker.js"),
      ],
      stderr: "ignore",
    }),
  );
  async function call(name, args = {}) {
    const result = await client.callTool({ name, arguments: args });
    const text = result.content.map((c) => c.text).join("\n");
    if (result.isError || /^NOT PERSISTED|^not in a room/.test(text))
      throw Error("Room operation failed");
    return text;
  }
  return { call, client };
}
export function installRoom(app, limited) {
  app.post("/api/b/:id/room", async (req, res) => {
    if (process.env.ENABLE_ROOM !== "1" || req.board.user !== req.user)
      return res.sendStatus(403);
    if (limited("room:" + req.user, 6)) return res.sendStatus(429);
    const { link, action, rev } = req.body;
    if (
      !["pull", "push"].includes(action) ||
      typeof link !== "string" ||
      !/^https:\/\/excalidraw\.com\/#room=[a-f0-9]{20},[a-zA-Z0-9_-]{22}$/.test(
        link,
      )
    )
      return res.sendStatus(422);
    if (req.board.rev !== rev) return res.sendStatus(409);
    let session;
    try {
      session = await roomClient();
      const status = await session.call("join_room", { link, handle: "moli" });
      if (!status.includes("connected: true")) throw Error();
      const read = async () =>
        JSON.parse(await session.call("read_scene", { format: "json" }));
      const elements = await read();
      if (action === "pull") return res.json({ elements });
      if (elements.length) return res.status(409).send("Room must be empty");
      const { scene } = JSON.parse(req.board.data);
      if (!scene.length || scene.some((e) => e.type === "image"))
        return res.sendStatus(422);
      await session.call("add_raw_elements", { elements: scene });
      const check = await read();
      if (!scene.every((e) => check.some((x) => x.id === e.id))) throw Error();
      res.json({ count: scene.length });
    } catch {
      res.sendStatus(502);
    } finally {
      await session?.client.close();
    }
  });
}
