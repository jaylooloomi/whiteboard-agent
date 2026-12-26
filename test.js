import test from "node:test";
import assert from "node:assert/strict";
import { graph, validate, local } from "./graph.js";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
const scene = [
  { type: "rectangle", id: "a" },
  { type: "text", containerId: "a", text: "購物車" },
  { type: "text", id: "b", text: "付款" },
  {
    type: "arrow",
    id: "e",
    endArrowhead: "arrow",
    startBinding: { elementId: "a" },
    endBinding: { elementId: "b" },
  },
];
const g = graph(scene);
test("T03-05 bound text, direction, disconnected endpoints", () => {
  assert.equal(g.nodes.length, 2);
  assert.equal(g.edges[0].from, "a");
  assert.equal(graph(scene.filter((x) => x.id !== "b")).edges[0].to, null);
  assert.equal(
    graph([
      ...scene.slice(0, 3),
      { ...scene[3], startArrowhead: "arrow", endArrowhead: null },
    ]).edges[0].to,
    "a",
  );
});
for (const [q, n] of [
  ["A → B → C", 3],
  ["旅行", 4],
  ["前端架構", 4],
])
  test(q, () => {
    const p = validate(local(q, g, []), g, []);
    assert.equal(p.actions.length, n);
    assert.equal(p.actions.filter((a) => a.from).length, n - 1);
  });
test("T10-12 ambiguity, questions and talk mode", () => {
  assert.equal(
    local(
      "付款改為現金",
      { nodes: [...g.nodes, { id: "c", label: "付款" }], edges: [] },
      [],
    ).actions.length,
    0,
  );
  assert.equal(local("購物車下一步是什麼？", g, []).text, "付款");
  assert.deepEqual(
    validate(local("刪除付款", g, []), g, [], "talk").actions,
    [],
  );
});
test("T14-16 selection, atomic validation and deletion preview", () => {
  assert.throws(() =>
    validate(
      {
        text: "",
        actions: [
          { type: "add", id: "z", label: "ok" },
          { type: "link", from: "a", to: "missing" },
        ],
      },
      g,
      [],
    ),
  );
  assert.throws(() => validate(local("刪除付款", g, []), g, ["a"]));
  assert.match(
    validate(local("刪除付款", g, []), g, []).confirm[0],
    /付款 及 1/,
  );
});
async function fixture(t, model = false) {
  const port = model ? 3841 : 3840;
  const child = spawn(process.execPath, ["server.js"], {
    env: {
      ...process.env,
      DB: ":memory:",
      PORT: port,
      OPENAI_API_KEY: model ? "fake" : "",
      OPENAI_BASE_URL: "http://127.0.0.1:3842",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => child.kill());
  await once(child.stdout, "data");
  const request = (path, body, cookie = "") =>
    fetch("http://127.0.0.1:" + port + "/api/" + path, {
      headers: { cookie, "content-type": "application/json" },
      method: body ? "POST" : "GET",
      body: JSON.stringify(body),
    });
  async function login(name) {
    return (
      await request("login", { name, password: "12345678", register: true })
    ).headers
      .get("set-cookie")
      .split(";")[0];
  }
  const a = await login("a"),
    b = await login("b"),
    { id } = await (await request("boards", {}, a)).json();
  return (path = "", body, who = a) =>
    request("b/" + id + path, body, who === 2 ? b : who);
}
test("T02 T15 T22 account isolation, lease, revision and replay", async (t) => {
  const req = await fixture(t);
  assert.equal((await req("", undefined, "")).status, 401);
  assert.equal((await req("", undefined, 2)).status, 404);
  const save = {
    tab: "a",
    op: "op",
    rev: 0,
    data: { scene, chat: [] },
    title: "test",
  };
  assert.equal((await req("/save", save, 2)).status, 404);
  for (let i = 0; i < 2; i++)
    assert.equal((await (await req("/save", save)).json()).rev, 1);
  assert.equal((await req("/save", { ...save, op: "new" })).status, 409);
  assert.equal((await req("/lease", { tab: "b" })).status, 423);
  assert.deepEqual((await (await req()).json()).scene, scene);
});
test("mock model contract, talk guard, malformed response and rate limit", async (t) => {
  let reply = {
      text: "ok",
      actions: [{ type: "add", id: "one", label: "test" }],
    },
    status = 200;
  const mock = createServer((req, res) => {
    res.writeHead(status);
    res.end(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(reply) } }],
      }),
    );
  });
  mock.listen(3842, "127.0.0.1");
  t.after(() => mock.close());
  const req = await fixture(t, true);
  const plan = (mode) =>
    req("/plan", { tab: "a", rev: 0, selection: [], mode, q: "hello" });
  assert.equal((await (await plan("edit")).json()).actions.length, 1);
  assert.equal((await (await plan("talk")).json()).actions.length, 0);
  reply.actions = [{ type: "bad" }];
  assert.equal((await plan("auto")).status, 422);
  status = 429;
  assert.equal((await plan("auto")).status, 429);
});
