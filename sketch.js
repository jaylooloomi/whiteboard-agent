import dagre from "@dagrejs/dagre";

const dist = ([x, y], [u, v]) => Math.hypot(x - u, y - v);
function bounds(p) {
  let l = Infinity,
    t = Infinity,
    r = -Infinity,
    b = -Infinity;
  for (const [x, y] of p) {
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
  }
  return { x: l, y: t, width: r - l, height: b - t };
}
function points(e) {
  const p = e.points.map(([x, y]) => [x + e.x, y + e.y]);
  if (!e.angle) return p;
  const b = bounds(p),
    cx = b.x + b.width / 2,
    cy = b.y + b.height / 2,
    c = Math.cos(e.angle),
    s = Math.sin(e.angle);
  return p.map(([x, y]) => [
    cx + c * (x - cx) - s * (y - cy),
    cy + s * (x - cx) + c * (y - cy),
  ]);
}
// Equal arc-length samples avoid bias from a pause at a corner.
// Compare the contour to generated training examples using symmetric Chamfer distance.
function sample(path) {
  const { x, y, width: w, height: h } = bounds(path);
  const p = path.map(([a, b]) => [(a - x) / w, (b - y) / h]);
  const length = [0];
  for (let i = 1; i < p.length; i++)
    length.push(length.at(-1) + dist(p[i - 1], p[i]));
  let j = 1;
  return Array.from({ length: 32 }, (_, i) => {
    const pos = (i * length.at(-1)) / 32;
    while (j < p.length - 1 && length[j] <= pos) j++;
    const f = (pos - length[j - 1]) / (length[j] - length[j - 1] || 1);
    return p[j - 1].map((a, k) => a + (p[j][k] - a) * f);
  });
}
const examples = [];
for (const [type, corners] of Object.entries({
  rectangle: [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  diamond: [
    [0.5, 0],
    [1, 0.5],
    [0.5, 1],
    [0, 0.5],
  ],
  ellipse: Array.from({ length: 32 }, (_, i) => [
    Math.sin((i * Math.PI) / 16) / 2 + 0.5,
    Math.cos((i * Math.PI) / 16) / 2 + 0.5,
  ]),
})) {
  for (let k = 0; k < 7; k++) {
    const p = corners.map(([x, y], i) => [
      x + 0.008 * k * Math.cos(5 * i + k),
      y + 0.008 * k * Math.sin(7 * i + k),
    ]);
    examples.push({ type, p: sample([...p, p[0]]) });
  }
}
function loss(a, b) {
  let sum = 0;
  for (const [x, y] of a) {
    let best = Infinity;
    for (const [u, v] of b) best = Math.min(best, (x - u) ** 2 + (y - v) ** 2);
    sum += best;
  }
  return sum / a.length;
}
export function classify(p) {
  const b = bounds(p);
  if (
    Math.min(b.width, b.height) < 24 ||
    dist(p[0], p.at(-1)) > Math.min(b.width, b.height) * 0.48
  )
    return null;
  const s = sample([...p, p[0]]);
  const nearest = examples
    .map((e) => ({ type: e.type, d: loss(s, e.p) + loss(e.p, s) }))
    .sort((a, b) => a.d - b.d);
  if (nearest[0].d > 0.024) return null;
  const votes = nearest.slice(0, 3).map((e) => e.type);
  return votes[1] === votes[2] ? votes[1] : votes[0];
}
function gap([x, y], b) {
  return Math.hypot(
    Math.max(0, b.x - x, x - b.x - b.width),
    Math.max(0, b.y - y, y - b.y - b.height),
  );
}
export function recognize(scene, selection = []) {
  const src = scene.filter((e) => !e.isDeleted && !e.customData?.flowCopy);
  const nodes = [],
    lines = [],
    edges = [];
  for (const e of src) {
    if (selection.length && !selection.includes(e.id)) continue;
    let type = e.type,
      b = e;
    if (type === "freedraw" || type === "arrow" || type === "line") {
      if (e.points.length < 2) continue;
      const p = points(e);
      type = type === "freedraw" && classify(p);
      if (!type) {
        lines.push({ e, p });
        continue;
      }
      b = bounds(p);
    }
    if (["rectangle", "diamond", "ellipse"].includes(type))
      nodes.push({
        id: e.id,
        type,
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        label: "",
      });
  }
  for (const t of src.filter((e) => e.type === "text")) {
    const n = t.containerId
      ? nodes.find((n) => n.id === t.containerId)
      : nodes.find(
          (n) => gap([t.x + t.width / 2, t.y + t.height / 2], n) === 0,
        );
    if (n) n.label = [n.label, t.text].filter(Boolean).join(" ");
  }
  let unresolved = 0;
  function nearest(pt, binding) {
    if (binding) return nodes.find((n) => n.id === binding.elementId);
    const ranked = nodes
      .map((n) => ({ n, d: gap(pt, n) }))
      .sort((a, b) => a.d - b.d);
    if (!ranked.length || ranked[0].d > 38 || ranked[1]?.d - ranked[0].d < 5)
      return null;
    return ranked[0].n;
  }
  for (const { e, p } of lines) {
    const start = p[0];
    // A single-stroke arrow often ends on the wing, not at the tip.
    const end =
      e.type === "freedraw"
        ? p.reduce(
            (best, q) => (dist(q, start) > dist(best, start) ? q : best),
            start,
          )
        : p.at(-1);
    if (e.type === "freedraw" && dist(start, end) < 28) continue;
    let a = nearest(start, e.startBinding),
      b = nearest(end, e.endBinding);
    if (!a || !b || a === b) {
      unresolved++;
      continue;
    }
    if (e.startArrowhead && !e.endArrowhead) [a, b] = [b, a];
    const add = (from, to) => {
      if (!edges.some((x) => x.from === from.id && x.to === to.id))
        edges.push({
          id: e.id + ":" + from.id,
          from: from.id,
          to: to.id,
          label: src.find((t) => t.containerId === e.id)?.text || "",
          inferred: !e.startArrowhead && !e.endArrowhead,
        });
    };
    add(a, b);
    if (e.startArrowhead && e.endArrowhead) add(b, a);
  }
  nodes.sort((a, b) => a.y - b.y);
  // Group roughly aligned siblings into rows before sorting each row left to right.
  for (let i = 0; i < nodes.length;) {
    let j = i + 1;
    while (j < nodes.length && nodes[j].y - nodes[i].y < nodes[i].height * 0.5)
      j++;
    nodes.splice(i, j - i, ...nodes.slice(i, j).sort((a, b) => a.x - b.x));
    i = j;
  }
  nodes.forEach((n, i) => {
    if (!n.label) n.label = n.type === "diamond" ? "條件？" : "步驟 " + (i + 1);
  });
  return { nodes, edges, unresolved };
}
export function layout({ nodes, edges }, direction = "TB", spacing = 56) {
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({
    rankdir: direction,
    nodesep: spacing,
    ranksep: spacing + 30,
    marginx: 24,
    marginy: 24,
  });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of nodes) {
    const chars = Array.from(n.label);
    const width = Math.min(340, Math.max(176, chars.length * 19 + 62));
    const count = Math.max(4, Math.floor((width - 35) / 19));
    const lines = [];
    for (let i = 0; i < chars.length; i += count)
      lines.push(chars.slice(i, i + count).join(""));
    const height = 52 + Math.max(lines.length, 1) * 24;
    const scale = n.type === "diamond" ? 1.8 : n.type === "ellipse" ? 1.35 : 1;
    g.setNode(n.id, {
      ...n,
      lines,
      width: width * scale,
      height: height * scale,
    });
  }
  for (const e of edges)
    g.setEdge(
      e.from,
      e.to,
      { ...e, width: e.label.length * 17, height: e.label ? 22 : 0 },
      e.id,
    );
  dagre.layout(g);
  const result = nodes.map((n) => {
    const b = g.node(n.id);
    const terminal =
      !edges.some((e) => e.from === n.id) || !edges.some((e) => e.to === n.id);
    const [ink, fill] =
      n.type === "diamond"
        ? ["#a15c0c", "#fff0cf"]
        : terminal
          ? ["#116758", "#d6f5e9"]
          : ["#3452a4", "#e5edff"];
    return { ...b, ink, fill };
  });
  const routes = edges.map((e) => {
    const route = g.edge(e.from, e.to, e.id);
    const points = route.points.map((p) => [p.x, p.y]);
    for (const i of [0, points.length - 1]) {
      const n = g.node(i ? e.to : e.from),
        [x, y] = points[i],
        dx = x - n.x,
        dy = y - n.y;
      const u = (2 * Math.abs(dx)) / n.width,
        v = (2 * Math.abs(dy)) / n.height;
      const k =
        1 /
          (n.type === "diamond"
            ? u + v
            : n.type === "ellipse"
              ? Math.hypot(u, v)
              : 1) +
        7 / (Math.hypot(dx, dy) || 1);
      points[i] = [n.x + k * dx, n.y + k * dy];
    }
    return { ...route, points };
  });
  return {
    nodes: result,
    edges: routes,
    width: g.graph().width,
    height: g.graph().height,
  };
}
