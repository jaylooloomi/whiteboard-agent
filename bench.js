import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { graph, local, validate } from "./graph.js";
import assert from "node:assert/strict";
const child = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, PORT: 3843, DB: ":memory:", OPENAI_API_KEY: "" },
  stdio: ["ignore", "pipe", "inherit"],
});
await once(child.stdout, "data");
try {
  let cookie = "";
  async function request(path, body) {
    const response = await fetch("http://127.0.0.1:3843/api/" + path, {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw Error(String(response.status));
    cookie = response.headers.get("set-cookie")?.split(";")[0] || cookie;
    return response.json();
  }
  await request("login", {
    register: true,
    name: "bench",
    password: "local-test",
  });
  const { id } = await request("boards", {});
  const scene = Array.from({ length: 200 }, (_, i) => ({
    type: "text",
    id: "n" + i,
    text: "節點" + i,
    x: i * 100,
    y: 100,
  }));
  for (let i = 0; i < 250; i++)
    scene.push({
      type: "arrow",
      id: "e" + i,
      startBinding: { elementId: "n" + (i % 200) },
      endBinding: { elementId: "n" + ((i + 1 + Math.floor(i / 200)) % 200) },
      endArrowhead: "arrow",
    });
  const outline = [],
    save = [];
  for (let i = 0; i < 100; i++) {
    const t = performance.now();
    scene[i].text = "新節點" + i;
    const g = graph(scene);
    outline.push(performance.now() - t);
    assert.equal(g.nodes[i].label, scene[i].text);
    assert.equal(g.edges.length, 250);
    const start = performance.now();
    const result = await request("b/" + id + "/save", {
      tab: "bench",
      rev: i,
      op: "test" + i,
      title: "bench",
      data: { scene, chat: [] },
    });
    save.push(performance.now() - start);
    assert.equal(result.rev, i + 1);
  }
  const plans = [];
  for (let i = 0; i < 50; i++) {
    const start = performance.now();
    const g = graph(scene);
    const plan = validate(local("畫出購物車 → 付款 → 完成", g, []), g, []);
    plans.push(performance.now() - start);
    assert.equal(plan.actions.length, 3);
  }
  const p95 = (arr) =>
    arr.toSorted((a, b) => a - b)[Math.ceil(arr.length * 0.95) - 1];
  const summary = {
    outlineP95ms: p95(outline),
    saveP95ms: p95(save),
    localPlanP95ms: p95(plans),
  };
  console.log(summary);
  if (process.argv[2])
    writeFileSync(
      process.argv[2],
      JSON.stringify(
        {
          conditions:
            "Node.js, synthetic 200 nodes and 250 edges, local loopback, in-memory SQLite, no DOM or model",
          summary,
          plans,
          outline,
          save,
        },
        null,
        2,
      ),
    );
  assert.ok(summary.outlineP95ms < 300 && summary.saveP95ms < 1000);
} finally {
  child.kill();
}
