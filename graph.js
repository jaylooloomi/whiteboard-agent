export function graph(scene) {
  const labels = new Map(
    scene
      .filter((e) => e.containerId && !e.isDeleted && e.type === "text")
      .map((e) => [e.containerId, e.text]),
  );
  const nodes = scene
    .filter(
      (x) =>
        !x.isDeleted && !x.containerId && !["line", "arrow"].includes(x.type),
    )
    .map((x) => ({
      id: x.id,
      label: labels.get(x.id) || x.text || x.name || "未命名 " + x.type,
      groups: x.groupIds,
    }));
  const ids = new Set(nodes.map((n) => n.id));
  const edges = scene
    .filter((x) => !x.isDeleted && ["arrow", "line"].includes(x.type))
    .map((x) => {
      let a = x.startBinding?.elementId,
        b = x.endBinding?.elementId;
      if (x.startArrowhead && !x.endArrowhead) [a, b] = [b, a];
      return {
        id: x.id,
        from: ids.has(a) ? a : null,
        to: ids.has(b) ? b : null,
        label: labels.get(x.id),
        direction:
          x.startArrowhead && x.endArrowhead
            ? "↔"
            : x.endArrowhead || x.startArrowhead
              ? "→"
              : "—",
      };
    });
  return { nodes, edges };
}
export function local(q, { nodes, edges }, selection, mode) {
  let candidates = nodes.filter(
    (n) => !selection.length || selection.includes(n.id),
  );
  const match = candidates
    .filter((n) => q.includes(n.label))
    .sort((a, b) => b.label.length - a.label.length);
  const target = match[0] || candidates[0];
  const next = edges.filter(
    (e) => e.from === target?.id && e.to && e.direction !== "—",
  );
  const name = (id) => nodes.find((n) => n.id === id)?.label;
  const answer = (text) => ({ text, actions: [] });
  if (mode === "talk" || /下一步是|為什麼|有哪些|解釋|摘要|[?？]$/.test(q))
    return answer(
      /下一步/.test(q)
        ? next.map((e) => name(e.to)).join("、") || "沒有後續節點"
        : edges
            .map(
              (e) => (name(e.from) || "?") + e.direction + (name(e.to) || "?"),
            )
            .join("；") ||
            nodes.map((n) => n.label).join("、") ||
            "畫布目前是空的。",
    );
  let actions = [];
  function node(label, parent) {
    let id = crypto.randomUUID();
    actions.push({ type: "add", id, label, from: parent });
    return id;
  }
  if (/加星號/.test(q)) {
    for (const n of candidates)
      actions.push({ type: "rename", id: n.id, label: "★ " + n.label });
  } else if (target && /刪除|改為|改成|改名/.test(q)) {
    if (
      match.filter((n) => n.label === target.label).length > 1 ||
      (!match.length && candidates.length > 1)
    )
      return answer("請在畫布選取要修改的節點，切換至「選取」後再送出。");
    actions.push(
      /刪除/.test(q)
        ? { type: "delete", id: target.id }
        : {
            type: "rename",
            id: target.id,
            label: q.split(/改為|改成|改名為?/).pop(),
          },
    );
  } else if (/→|->/.test(q)) {
    const labels = new Map(),
      links = new Set();
    const source = q
      .split(/[：:]/)
      .pop()
      .replace(/^.*?畫出?/, "");
    for (const chain of source.split(/[，,；;\n]/)) {
      let prev;
      for (const segment of chain.split(/→|->/)) {
        const label = segment.trim();
        if (!label) continue;
        let current = labels.get(label);
        if (!current) {
          current = node(label, prev);
          labels.set(label, current);
        } else if (prev && prev !== current && !links.has(prev + current)) {
          actions.push({ type: "link", from: prev, to: current });
        }
        if (prev) links.add(prev + current);
        prev = current;
      }
    }
  } else if (/旅行/.test(q)) {
    let root = node("旅行");
    node("高鐵", node("交通", root));
    node("住宿", root);
  } else if (/前端|架構/.test(q)) {
    let api = node("API", node("前端"));
    node("資料庫", api);
    node("快取", api);
  } else if (target && /重試|失敗/.test(q)) node("重試", target.id);
  else if (target && /插入|驗證/.test(q)) {
    const id = node(
      q
        .split(/插入|加入/)
        .pop()
        .replace(/流程$/, "") || "驗證",
      target.id,
    );
    if (next.length) {
      actions.push(
        { type: "unlink", id: next[0].id },
        { type: "link", from: id, to: next[0].to },
      );
    }
  } else if (/購物|電商/.test(q)) node("完成", node("付款", node("購物車")));
  else if (/新增|加入/.test(q)) node(q.split(/新增|加入/).pop(), target?.id);
  else
    return answer(
      "本機模式支援 A → B → C、旅行心智圖、前端架構及「新增」「改為」「刪除」。自由對話需設定模型。",
    );
  return {
    text: "已依指示更新畫布。",
    actions,
    layout: /心智圖|旅行/.test(q) ? "radial" : "vertical",
  };
}
export function validate(plan, g, selection, mode) {
  const ids = new Set(g.nodes.map((n) => n.id)),
    allowed = new Set(selection.length ? selection : ids);
  const edges = new Map(g.edges.map((e) => [e.id, e]));
  const requireOk = (x) => {
    if (!x) throw Error("操作不符合範圍或格式");
  };
  requireOk(
    typeof plan.text === "string" &&
      Array.isArray(plan.actions) &&
      plan.actions.length <= 60,
  );
  if (mode === "talk") plan.actions = [];
  let confirm = [];
  for (let a of plan.actions) {
    const { id, label, from, to, type } = a;
    if (["add", "rename"].includes(type))
      requireOk(
        typeof label === "string" && label.trim() && label.length <= 180,
      );
    if (type === "add") {
      requireOk(
        typeof id === "string" &&
          /^[\w-]{1,80}$/.test(id) &&
          !ids.has(id) &&
          !edges.has(id) &&
          !(id in Object.prototype) &&
          (!from || (ids.has(from) && allowed.has(from))),
      );
      ids.add(id);
      allowed.add(id);
    } else if (type === "link") {
      requireOk(
        [from, to].every((i) => ids.has(i) && allowed.has(i)) && from !== to,
      );
    } else if (type === "unlink") {
      const e = edges.get(id);
      requireOk(e && allowed.has(e.from) && allowed.has(e.to));
      edges.delete(id);
    } else {
      requireOk(
        ["delete", "rename"].includes(type) && ids.has(id) && allowed.has(id),
      );
      if (type === "delete") {
        let related = [...edges.values()].filter((e) =>
          [e.from, e.to].includes(id),
        );
        confirm.push(
          g.nodes.find((n) => n.id === id)?.label +
            " 及 " +
            related.length +
            " 條連線",
        );
        ids.delete(id);
      }
    }
  }
  return { ...plan, confirm };
}
