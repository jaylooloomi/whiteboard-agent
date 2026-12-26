import {
  convertToExcalidrawElements as convert,
  restoreElements,
} from "@excalidraw/excalidraw";
const make = (s) => convert([s], { regenerateIds: false });
export function apply(scene, actions, layout) {
  let out = structuredClone(scene);
  const find = (id) => out.find((e) => e.id === id);
  function touch(e, patch) {
    Object.assign(e, patch, {
      version: e.version + 1,
      versionNonce: Math.floor(Math.random() * 2147483647),
      updated: Date.now(),
    });
  }
  function connect(from, to) {
    const a = find(from),
      b = find(to);
    if (!a || !b) throw Error("缺少連線端點");
    const center = (e) => [e.x + e.width / 2, e.y + e.height / 2];
    function port(e, t) {
      const [x, y] = center(e),
        [u, v] = center(t),
        dx = u - x,
        dy = v - y;
      const r =
        1 /
        Math.max(
          Math.abs(dx) / (e.width / 2 + 6),
          Math.abs(dy) / (e.height / 2 + 6),
          1,
        );
      return [x + r * dx, y + r * dy];
    }
    const [x, y] = port(a, b),
      [u, v] = port(b, a);
    const [edge] = make({
      type: "arrow",
      x,
      y,
      points: [
        [0, 0],
        [u - x, v - y],
      ],
      strokeColor: "#536581",
      roughness: 0,
      endArrowhead: "arrow",
    });
    const bind = (elementId) => ({ elementId, focus: 0, gap: 6 });
    Object.assign(edge, { startBinding: bind(from), endBinding: bind(to) });
    for (let e of [a, b])
      touch(e, {
        boundElements: [
          ...(e.boundElements || []),
          { id: edge.id, type: "arrow" },
        ],
      });
    out.push(edge);
  }
  for (let { type, id, from, to, label, decision } of actions) {
    if (type === "add") {
      if (find(id)) throw Error("重複 ID");
      const parent = from && find(from);
      let x = parent?.x ?? 160,
        y = parent ? parent.y + parent.height + 85 : 100;
      const width = Math.min(
          320,
          Math.max(decision ? 224 : 168, label.length * 20 + 44),
        ),
        height = (decision ? 120 : 68) + Math.floor(label.length / 14) * 25;
      if (layout === "radial" && parent) {
        const left = out.some(
          (e) => e.type === "arrow" && e.startBinding?.elementId === from,
        );
        x = left ? parent.x - width - 100 : parent.x + parent.width + 100;
        y = parent.y;
      }
      while (
        out.some(
          (e) =>
            !["arrow", "line"].includes(e.type) &&
            x < e.x + e.width + 32 &&
            x + width + 32 > e.x &&
            y < e.y + e.height + 32 &&
            y + height + 32 > e.y,
        )
      )
        x += width + 56;
      out.push(
        ...make({
          type: decision ? "diamond" : "rectangle",
          id,
          x,
          y,
          width,
          height,
          roughness: 0,
          roundness: { type: 3 },
          strokeColor: "#315d60",
          backgroundColor: parent ? "#e3f6ef" : "#cce5ff",
          label: { text: label, fontSize: 18, fontFamily: 2 },
        }),
      );
      if (from) connect(from, id);
    } else if (type === "link") connect(from, to);
    else if (type === "rename") {
      const t = out.find(
        (e) => e.type === "text" && (e.containerId === id || e.id === id),
      );
      if (!t) throw Error("請先替圖形加上文字");
      touch(t, { text: label, originalText: label });
    } else {
      const removed = new Set([id]);
      for (let e of out)
        if ([e.startBinding?.elementId, e.endBinding?.elementId].includes(id))
          removed.add(e.id);
      out = out.filter(
        (e) => !removed.has(e.id) && !removed.has(e.containerId),
      );
      for (let e of out)
        if (e.boundElements?.some((t) => removed.has(t.id)))
          touch(e, {
            boundElements: e.boundElements.filter((t) => !removed.has(t.id)),
          });
    }
  }
  return restoreElements(out, null, {
    repairBindings: true,
    refreshDimensions: true,
  });
}
