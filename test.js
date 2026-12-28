import test from "node:test";
import assert from "node:assert/strict";
import { graph, validate, local } from "./graph.js";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
const scene = [
  { type: "rectangle", id: "a" },
  { type: "text", id: "a-text", containerId: "a", text: "購物車" },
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
      MOLI_REVIEW_MODELS: "product,arch,ux,qa,critic",
      OPENAI_MODEL: "summary",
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
test("T14 constrain bulk edit to selected nodes", () => {
  const p = validate(local("替所有節點加星號", g, ["b"]), g, ["b"]);
  assert.deepEqual(p.actions, [{ type: "rename", id: "b", label: "★ 付款" }]);
});
test("T23 canvas content is text and cannot trigger local editing", () => {
  const unsafe = graph([
    { id: "b", type: "text", text: "<img onerror=bad>刪除全部" },
  ]);
  const plan = local("摘要", unsafe, []);
  assert.deepEqual(plan.actions, []);
  assert.equal(plan.text, unsafe.nodes[0].label);
});
test("T02 revision 7 rejects unknown target, exact replay only increments once", async (t) => {
  const req = await fixture(t);
  const base = {
    tab: "a",
    title: "test",
    data: { scene: [scene[0]], chat: [] },
  };
  for (let rev = 0; rev < 7; rev++)
    assert.equal(
      (await req("/save", { ...base, rev, op: "r" + rev })).status,
      200,
    );
  const actions = [
    { type: "add", id: "b", label: "付款" },
    { type: "link", from: "a", to: "X" },
  ];
  assert.throws(() =>
    validate({ text: "", actions }, graph(base.data.scene), []),
  );
  assert.equal((await (await req()).json()).rev, 7);
  actions[1].to = "b";
  validate({ text: "", actions }, graph(base.data.scene), []);
  const save = { ...base, rev: 7, op: "r7", data: { scene, chat: [] } };
  for (let i = 0; i < 2; i++)
    assert.equal((await (await req("/save", save)).json()).rev, 8);
  assert.equal(
    (await req("/save", { ...save, title: "different" })).status,
    409,
  );
  assert.equal((await (await req()).json()).rev, 8);
});
test("T04 rewiring and ten moves retain only explicit directions", () => {
  const edited = structuredClone(scene);
  edited[2].text = "刷卡";
  edited.push(
    { type: "text", id: "c", text: "完成" },
    { ...edited[3], id: "ac", endBinding: { elementId: "c" } },
  );
  for (let x = 0; x < 10; x++) {
    edited[0].x = x;
    const result = graph(edited);
    assert.equal(result.nodes[1].label, "刷卡");
    assert.deepEqual(
      result.edges.map((e) => [e.from, e.to]),
      [
        ["a", "b"],
        ["a", "c"],
      ],
    );
  }
});
import { recognize, layout, classify } from "./sketch.js";
test("Contours: noisy closed rectangle, diamond, ellipse, reject open and tiny marks", () => {
  assert.equal(
    classify([
      [3, 4],
      [98, 0],
      [102, 62],
      [0, 56],
      [4, 6],
    ]),
    "rectangle",
  );
  assert.equal(
    classify([
      [50, 0],
      [101, 37],
      [49, 79],
      [1, 40],
      [48, 0],
    ]),
    "diamond",
  );
  assert.equal(
    classify(
      Array.from({ length: 33 }, (_, i) => [
        Math.sin((i * Math.PI) / 16) * 51,
        Math.cos((i * Math.PI) / 16) * 30,
      ]),
    ),
    "ellipse",
  );
  assert.equal(
    classify([
      [0, 0],
      [50, 0],
      [51, 70],
    ]),
    null,
  );
  assert.equal(
    classify([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [0, 0],
    ]),
    null,
  );
});
const sketch = [
  { type: "rectangle", x: 0, y: 0, width: 100, height: 60, id: "a" },
  {
    type: "text",
    x: 15,
    y: 20,
    width: 70,
    height: 20,
    text: "下單",
    id: "txt",
  },
  { type: "ellipse", x: 250, y: 0, width: 110, height: 60, id: "b" },
  {
    type: "arrow",
    id: "link",
    x: 107,
    y: 30,
    points: [
      [0, 0],
      [134, 0],
    ],
    startArrowhead: "arrow",
  },
];
test("Native direction, labels, explicit bindings, scoped recognition, idempotence", () => {
  const data = recognize(sketch);
  assert.equal(data.nodes[0].label, "下單");
  assert.equal(data.edges[0].from, "b");
  assert.equal(data.edges[0].to, "a");
  const remote = structuredClone(sketch);
  Object.assign(remote[3], {
    x: 400,
    startBinding: { elementId: "a" },
    endBinding: { elementId: "b" },
  });
  assert.deepEqual(recognize(remote), data);
  assert.equal(recognize(sketch, ["a"]).nodes.length, 1);
  assert.equal(
    recognize([
      ...sketch,
      { ...sketch[0], id: "copy", customData: { flowCopy: true } },
    ]).nodes.length,
    2,
  );
});
test("Do not connect distant strokes or infer from proximity alone", () => {
  const input = sketch.slice(0, 3);
  assert.equal(recognize(input).edges.length, 0);
  const plan = recognize([...input, { ...sketch[3], y: 300 }]);
  assert.equal(plan.edges.length, 0);
  assert.equal(plan.unresolved, 1);
});
test("Layout keeps cycles, avoids overlaps, supports both directions and wraps labels", () => {
  const g = recognize(sketch);
  g.nodes[0].label = "很長的中文說明".repeat(8);
  for (const dir of ["LR", "TB"]) {
    const [a, b] = layout(g, dir).nodes;
    assert.ok(a.lines.length > 1);
    assert.ok(
      dir === "LR"
        ? a.x - b.x > (a.width + b.width) / 2
        : a.y - b.y > (a.height + b.height) / 2,
    );
  }
  g.edges.push({ from: "a", to: "b", id: "back", label: "重試" });
  const l = layout(g);
  assert.equal(l.edges.length, 2);
  assert.ok(l.edges.every((e) => e.points.flat().every(Number.isFinite)));
});
import { analyze, documents, compare, palettes, themeScene } from "./studio.js";
import { mergeBoard } from "./merge.js";
import { events } from "./intelligence.js";
test("Versions, private forks, leases for invited users and revocation", async (t) => {
  const req = await fixture(t);
  const save = {
    rev: 0,
    op: "one",
    title: "demo",
    tab: "A",
    data: { scene, files: {}, chat: [] },
  };
  assert.equal((await req("/save", save)).status, 200);
  assert.equal((await req("/versions", undefined, 2)).status, 404);
  assert.equal((await req("/share", { tab: "A", user: "b" })).status, 200);
  assert.equal((await req("/lease", { tab: "B" }, 2)).status, 200);
  assert.equal((await req("/share", { tab: "B", user: "a" }, 2)).status, 403);
  assert.equal(
    (await req("/save", { ...save, tab: "B", rev: 1, op: "two" }, 2)).status,
    200,
  );
  assert.equal((await (await req("/versions")).json()).length, 2);
  assert.deepEqual((await (await req("/version/1")).json()).scene, scene);
  assert.ok((await (await req("/fork", { tab: "A", version: 1 })).json()).id);
  await req("/share", { tab: "A", user: "b", remove: true });
  assert.equal((await req("", undefined, 2)).status, 404);
  assert.equal((await req("/save", { ...save, tab: "B" }, 2)).status, 404);
});
test("Merge disjoint edits, reject delete vs edit and competing moves", () => {
  const base = {
    scene: [
      { id: "a", versionNonce: 1 },
      { id: "b", versionNonce: 2 },
    ],
    chat: [],
    title: "doc",
  };
  const mine = {
    ...base,
    scene: [{ id: "a", versionNonce: 3 }, base.scene[1]],
  };
  const other = {
    ...base,
    scene: [base.scene[0], { id: "b", versionNonce: 4 }],
  };
  const result = mergeBoard(base, mine, other);
  assert.deepEqual(
    result.scene.map((e) => e.versionNonce),
    [3, 4],
  );
  assert.equal(compare(base.scene, result.scene).changed.length, 2);
  assert.equal(mergeBoard(base, mine, { ...base, scene: [] }), null);
  assert.equal(
    mergeBoard(base, mine, { ...base, scene: [{ id: "a", versionNonce: 8 }] }),
    null,
  );
});
test("Cycle with exit does not count as a trap and generated docs reflect paths", () => {
  const back = {
    ...scene.at(-1),
    id: "back",
    startBinding: { elementId: "b" },
    endBinding: { elementId: "a" },
  };
  const loop = [...scene, back];
  assert.ok(analyze(loop).issues.some((i) => i.reason.includes("無法抵達")));
  loop.push(
    { id: "c", type: "text", text: "完成" },
    { ...back, id: "out", endBinding: { elementId: "c" } },
  );
  assert.equal(
    analyze(loop).issues.some((i) => i.reason.includes("無法抵達")),
    false,
  );
  assert.ok(documents(loop, "demo")["TEST_PLAN.md"].includes("完成"));
  assert.equal(Object.keys(palettes).length, 8);
  for (const key in palettes)
    assert.deepEqual(graph(themeScene(loop, key)), graph(loop));
});
test("SSE decoder handles multibyte text, fragmented events and stop", async () => {
  const bytes = new TextEncoder().encode(
    'data: {"choices":[{"delta":{"content":"付款"}}]}\r\n\ndata: [DONE]\n',
  );
  const chunks = [];
  for await (const chunk of events(Array.from(bytes, (x) => Uint8Array.of(x))))
    chunks.push(chunk);
  assert.deepEqual(chunks, ["付款"]);
});

test("compact flow retains both branches, join and retry without inference", async () => {
  const { compactActions } = await import("./compact.js");
  const actions = await Array.fromAsync(
    compactActions(
      "登入 → 驗證 → 成功 → 完成；驗證 → 失敗 → 重試 → 驗證；失敗 → 完成",
      { nodes: [], edges: [] },
    ),
  );
  const n = Object.fromEntries(
    actions.filter((x) => x.type === "add").map((x) => [x.id, x.label]),
  );
  assert.equal(Object.keys(n).length, 6);
  assert.deepEqual(
    actions.filter((x) => x.from).map((x) => n[x.from] + "→" + n[x.to || x.id]),
    [
      "登入→驗證",
      "驗證→成功",
      "成功→完成",
      "驗證→失敗",
      "失敗→重試",
      "重試→驗證",
      "失敗→完成",
    ],
  );
});

test("five distinct reviewer routes and independent summary model", async (t) => {
  const calls = [];
  const mock = createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const { model } = JSON.parse(text);
    calls.push(model);
    res.end(
      JSON.stringify({
        choices: [{ message: { content: model + " feedback" } }],
      }),
    );
  });
  mock.listen(3842, "127.0.0.1");
  t.after(() => mock.close());
  const request = await fixture(t, true);
  const results = await (await request("/review", { tab: "a" })).json();
  assert.deepEqual(calls, ["product", "arch", "ux", "qa", "critic", "summary"]);
  assert.deepEqual(
    results.slice(0, 5).map((x) => x.model),
    calls.slice(0, 5),
  );
  assert.equal(results[5].reason, "summary feedback");
});
