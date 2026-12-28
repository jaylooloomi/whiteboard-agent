import { recordFlow } from "./playback";
import React, { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  exportToBlob,
  restoreElements,
  convertToExcalidrawElements,
} from "@excalidraw/excalidraw";
import { layout } from "./sketch";
import { Preview, materialize } from "./Draft";
import {
  offlineReview,
  analyze,
  suggest,
  compare,
  palettes,
  themeScene,
  documents,
} from "./studio";
import { deliver } from "./export";
import { apply } from "./scene";
import "./studio.css";

const uid = () => crypto.randomUUID();
const tabs = [
  "導航",
  "補完",
  "檢查",
  "推演",
  "外觀",
  "版本",
  "辨識",
  "協作",
  "交付",
  "專注",
];
function mapFlow(a) {
  return {
    nodes: a.nodes.map((n) => ({
      ...n,
      type: ["ellipse", "diamond"].includes(n.type) ? n.type : "rectangle",
    })),
    edges: a.edges.map((e, i) => ({ ...e, id: "l" + i, label: e.label || "" })),
  };
}
function Mini({ nodes, edges, focus, active, trail = [] }) {
  if (!nodes.length) return <p>先建立節點或整理草稿。</p>;
  const x = Math.min(...nodes.map((n) => n.x)) - 20,
    y = Math.min(...nodes.map((n) => n.y)) - 20;
  const w = Math.max(...nodes.map((n) => n.x + n.width)) - x + 20,
    h = Math.max(...nodes.map((n) => n.y + n.height)) - y + 20;
  const points = new Map(
    nodes.map((n) => [n.id, [n.x + n.width / 2, n.y + n.height / 2]]),
  );
  return (
    <svg
      className="minimap"
      aria-label="白板縮圖"
      viewBox={[x, y, w, h].join(" ")}
    >
      {edges.map((e, i) => {
        const a = points.get(e.from),
          b = points.get(e.to);
        return (
          a &&
          b && (
            <line
              key={i}
              x1={a[0]}
              y1={a[1]}
              x2={b[0]}
              y2={b[1]}
              stroke={
                trail.includes(e.from) && trail.includes(e.to)
                  ? "#cb7130"
                  : "#86a7a3"
              }
              strokeWidth="5"
            />
          )
        );
      })}
      {nodes.map((n) => (
        <rect
          key={n.id}
          x={n.x}
          y={n.y}
          width={Math.max(n.width, 14)}
          height={Math.max(n.height, 14)}
          rx="8"
          fill={
            active === n.id
              ? "#e28c36"
              : trail.includes(n.id)
                ? "#23957b"
                : "#a3d8cd"
          }
          stroke="#23695e"
          strokeWidth="2"
          onClick={() => focus(n.id)}
        />
      ))}
    </svg>
  );
}
function Ghost({ api, source, items }) {
  const [view, V] = useState(null);
  useEffect(() => {
    if (!api || !source) return;
    const paint = () => {
      const a = api.getAppState();
      V([a.scrollX, a.scrollY, a.zoom.value]);
    };
    api.scrollToContent([source, ...items], { fitToContent: true, maxZoom: 1 });
    paint();
    return api.onScrollChange(paint);
  }, [api, source, items]);
  if (!view || !source) return null;
  const [x, y, z] = view;
  return createPortal(
    <div className="ghostLayer">
      <svg width="100%" height="100%">
        <g transform={"scale(" + z + ") translate(" + x + " " + y + ")"}>
          {items.map((e) => {
            const common = {
              fill: "#c8f7ea",
              stroke: "#117762",
              strokeDasharray: "8 4",
              strokeWidth: 2,
              fillOpacity: 0.8,
            };
            if (e.type === "text")
              return (
                <text
                  key={e.id}
                  x={e.x}
                  y={e.y + 17}
                  fill="#105f50"
                  fontSize="18"
                >
                  {e.text}
                </text>
              );
            if (e.type === "arrow")
              return (
                <polyline
                  key={e.id}
                  points={e.points
                    .map(([u, v]) => [u + e.x, v + e.y])
                    .join(" ")}
                  stroke="#12a684"
                  strokeWidth="3"
                  strokeDasharray="7 4"
                  fill="none"
                />
              );
            if (e.type === "diamond")
              return (
                <polygon
                  {...common}
                  key={e.id}
                  points={[
                    [e.x + e.width / 2, e.y],
                    [e.x + e.width, e.y + e.height / 2],
                    [e.x + e.width / 2, e.y + e.height],
                    [e.x, e.y + e.height / 2],
                  ].join(" ")}
                />
              );
            return (
              <rect
                {...common}
                key={e.id}
                x={e.x}
                y={e.y}
                width={e.width}
                height={e.height}
                rx="14"
              />
            );
          })}
        </g>
      </svg>
    </div>,
    document.querySelector(".canvas"),
  );
}
export default function Studio({
  r,
  scene,
  selected,
  locked,
  api,
  post,
  url,
  flush,
  commit,
  model,
  ask,
  close,
  focusMode,
  initial = "導航",
}) {
  const [tab, T] = useState(initial),
    [msg, M] = useState(""),
    [search, S] = useState(""),
    [picked, P] = useState(""),
    [alt, A] = useState(0),
    [count, N] = useState(3);
  const [skin, H] = useState("Zen"),
    [opts, F] = useState({ round: true }),
    [dir, D] = useState("TB"),
    [spacing, W] = useState(56);
  const [path, L] = useState([]),
    [play, B] = useState(false),
    [speed, Z] = useState(1),
    [folded, J] = useState([]),
    [local, Y] = useState(false);
  const [room, setRoom] = useState("");
  const [versions, V] = useState([]),
    [snap, I] = useState(null),
    [replay, R] = useState(false),
    [user, U] = useState(""),
    [members, G] = useState([]);
  const [memory, Q] = useState(r.memory || ""),
    [marks, K] = useState(r.marks || []),
    [remote, X] = useState(false),
    [photo, O] = useState(null),
    [ocr, C] = useState(""),
    [alternatives, alts] = useState([]),
    [reviews, E] = useState([]);
  const a = useMemo(() => analyze(scene), [scene]);
  const nodes = scene.filter((e) => a.nodes.some((n) => n.id === e.id));
  const target =
    a.nodes.find((n) => selected.includes(n.id)) ||
    a.nodes.find((n) => n.id === picked) ||
    a.exits[0] ||
    a.nodes[0];
  const root = target?.id,
    cur = path.at(-1) || a.starts[0]?.id || root;
  const [modelPlan, setPlan] = useState(null);
  const options = suggest(target);
  if (modelPlan?.id === root && modelPlan?.scene === scene)
    options.push(modelPlan.labels);
  const index = alt % Math.max(options.length, 1);
  const choices = options[index]?.slice(0, count) || [];
  function focus(id) {
    const el = scene.find((n) => n.id === id);
    if (!el) return;
    P(id);
    r.api.scrollToContent(el, { animate: true, duration: 250 });
    r.api.updateScene({ appState: { selectedElementIds: { [id]: true } } });
  }
  function execute(fn) {
    M("");
    Promise.resolve()
      .then(fn)
      .catch((e) => M(e.message || "無法完成操作"));
  }
  const proposal = useMemo(() => {
    if (tab !== "補完" || !choices.length) return null;
    let from = root,
      first;
    const actions = choices.map((label, i) => {
      const id = uid(),
        parent = i === 2 && index === 0 ? first : from;
      if (!i) first = id;
      from = id;
      return {
        type: "add",
        id,
        label,
        from: parent,
        decision: index === 0 && i === 0,
      };
    });
    const after = apply(scene, actions);
    return { after, from, items: after.slice(scene.length) };
  }, [scene, root, count, index, modelPlan, tab]);
  function accept() {
    if (!proposal || locked || r.scene !== scene) return;
    commit(proposal.after, "已接受補完");
    P(proposal.from);
    T("導航");
    r.api.scrollToContent(proposal.after, { fitToContent: true, maxZoom: 1 });
  }
  useEffect(() => {
    if (tab !== "補完") return;
    function key(e) {
      if (
        e.target.closest("input,select,textarea,[contenteditable=true]") ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      )
        return;
      if (
        !["Tab", "Escape", "ArrowLeft", "ArrowRight"].includes(e.key) ||
        e.shiftKey
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") close();
      else if (e.key === "Tab") execute(accept);
      else
        A(
          (index + (e.key === "ArrowLeft" ? options.length - 1 : 1)) %
            Math.max(1, options.length),
        );
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  function step(id) {
    const p = path.length ? path : [cur];
    L([...p, id]);
    focus(id);
    if (p.includes(id) || p.length >= 99) B(false);
  }
  useEffect(() => {
    if (!play || tab !== "推演") return;
    if (a.next(cur).length !== 1) {
      B(false);
      return;
    }
    const timer = setTimeout(() => step(a.next(cur)[0].to), 1200 / speed);
    return () => clearTimeout(timer);
  }, [play, tab, cur, speed, path, scene]);
  const version = async (v) => {
    const s = await api(url + "/version/" + v);
    I(s);
  };
  async function reload() {
    await flush();
    const list = await api(url + "/versions");
    V(list);
    if (list.length) await version(list[0].rev);
  }
  useEffect(() => {
    if (tab === "版本") execute(reload);
    if (tab === "協作" && r.owner)
      execute(async () => G(await api(url + "/members")));
    if (tab !== "推演") B(false);
    if (tab !== "版本") R(false);
    M("");
  }, [tab]);
  useEffect(() => {
    if (!replay) return;
    const index = versions.findIndex((v) => v.rev === snap?.rev);
    if (index <= 0) {
      R(false);
      return;
    }
    const t = setTimeout(
      () => execute(() => version(versions[index - 1].rev)),
      900,
    );
    return () => clearTimeout(t);
  }, [replay, snap]);
  const diff = snap && compare(snap.scene, scene);
  const bounds =
    local && root
      ? new Set([...a.reachable([root]), ...a.reachable([root], true)])
      : null;
  const hidden = new Set(
    folded.flatMap((id) => [...a.reachable([id])].filter((x) => x !== id)),
  );
  const visible = a.nodes.filter(
    (n) => !hidden.has(n.id) && (!bounds || bounds.has(n.id)),
  );
  const pin = (id) => {
    const next = marks.includes(id)
      ? marks.filter((x) => x !== id)
      : [...marks, id];
    K(next);
    r.marks = next;
    r.persist();
  };
  const preview = useMemo(() => {
    if (tab !== "外觀" || !a.nodes.length || a.nodes.length > 100) return;
    const data = layout(mapFlow(a), dir, spacing);
    const [ink, fill] = palettes[skin];
    return { ...data, nodes: data.nodes.map((n) => ({ ...n, ink, fill })) };
  }, [tab, a, dir, spacing, skin]);
  function notes(list) {
    const palette = ["#fce6aa", "#cde9ff", "#d4f4d8", "#ffe3ed", "#e7dcff"];
    let x = Math.max(0, ...scene.map((e) => e.x + e.width)) + 90;
    const patches = list.slice(0, 12).flatMap(({ reason, role }, i) =>
      convertToExcalidrawElements([
        {
          type: "rectangle",
          x: x + Math.floor(i / 4) * 340,
          y: (i % 4) * 245,
          width: 300,
          height: 210,
          backgroundColor: palette[i % 5],
          roughness: 0,
          label: {
            text: role + "\n" + reason.slice(0, 110),
            fontSize: 16,
            fontFamily: 2,
          },
        },
      ]),
    );
    commit([...scene, ...patches], "已加入審查便利貼");
    r.api.scrollToContent(patches, { fitToContent: true });
  }
  async function recognize(file, textOnly) {
    M("辨識中…");
    let blob = file;
    if (!file)
      blob = await exportToBlob({
        elements: scene.filter(
          (e) => !selected.length || selected.includes(e.id),
        ),
        files: r.files,
        mimeType: "image/png",
        appState: { exportBackground: true, viewBackgroundColor: "#fff" },
      });
    const img = await createImageBitmap(blob);
    const scale = Math.min(1.5, 1800 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = img.width * scale;
    canvas.height = img.height * scale;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const data = await post("vision", {
      mode: textOnly ? "text" : "diagram",
      remote,
      png: canvas.toDataURL(),
    });
    if (textOnly) {
      C(data.text);
      alts(data.alternatives || []);
      M(data.text ? "請校對文字" : "未辨識到文字");
      return;
    }
    if (!data.nodes?.length || data.nodes.length > 100)
      throw Error("未找到清楚的框線，請調整照片");
    const nodes = data.nodes.map((n, i) => ({
      id: String(n.id),
      label: String(n.label || "步驟 " + (i + 1)).slice(0, 100),
      type: ["ellipse", "diamond"].includes(n.type) ? n.type : "rectangle",
    }));
    const ids = new Set(nodes.map((n) => n.id));
    if (ids.size !== nodes.length) throw Error("節點識別碼重複");
    const edges = (data.edges || [])
      .slice(0, 200)
      .map((e, i) => ({
        id: "photo" + i,
        from: String(e.from),
        to: String(e.to),
        label: String(e.label || ""),
      }))
      .filter((e) => ids.has(e.from) && ids.has(e.to));
    O({ nodes, edges });
    M("請核對文字和方向後建立副本");
  }
  function copy(flow) {
    const els = materialize(flow, scene);
    commit([...scene, ...els], "已建立整理副本");
    r.api.scrollToContent(els, { fitToContent: true, maxZoom: 1 });
  }
  async function syncRoom(action) {
    if (
      !confirm(
        action === "push"
          ? "將白板圖形傳至指定的外部空房間，持有連結者能存取。繼續？"
          : "加入外部房間並讀取場景？只會建立副本。",
      )
    )
      return;
    await flush();
    const result = await post("room", { action, link: room, rev: r.rev });
    if (action === "push") {
      M("已寫入 " + result.count + " 個元素");
      return;
    }
    const items = result.elements.filter(
      (e) =>
        [
          "rectangle",
          "diamond",
          "ellipse",
          "arrow",
          "line",
          "text",
          "freedraw",
        ].includes(e.type) && !e.isDeleted,
    );
    if (!items.length || items.length > 1500)
      throw Error("沒有可匯入的圖形，或範圍太大");
    if (r.scene !== scene) throw Error("白板有變更，請重新讀取");
    const ids = new Map(items.map((e) => [e.id, uid()]));
    const dx =
      Math.max(0, ...scene.map((e) => e.x + e.width)) +
      250 -
      Math.min(...items.map((e) => e.x));
    const bind = (b) =>
      b && ids.has(b.elementId)
        ? { ...b, elementId: ids.get(b.elementId) }
        : null;
    const imported = restoreElements(
      items.map((e) => ({
        ...e,
        id: ids.get(e.id),
        x: e.x + dx,
        index: null,
        groupIds: [],
        link: null,
        frameId: null,
        containerId: ids.get(e.containerId) || null,
        startBinding: bind(e.startBinding),
        endBinding: bind(e.endBinding),
        boundElements:
          e.boundElements
            ?.filter((x) => ids.has(x.id))
            .map((x) => ({ ...x, id: ids.get(x.id) })) || null,
      })),
      null,
      { repairBindings: true },
    );
    commit([...scene, ...imported], "已匯入外部房間副本");
    r.api.scrollToContent(imported, { fitToContent: true });
    M("已匯入 " + imported.length + " 個元素");
  }
  async function share(user, remove) {
    if (
      !confirm(
        (remove ? "撤銷 " : "開放完整白板、歷史與對話讀寫給 ") + user + "？",
      )
    )
      return;
    await post("share", { user, remove });
    G(await api(url + "/members"));
    U("");
  }
  const select = (
    <select
      aria-label="選擇節點"
      value={root || ""}
      onChange={(e) => focus(e.target.value)}
    >
      {a.nodes.map((n) => (
        <option key={n.id} value={n.id}>
          {n.label}
        </option>
      ))}
    </select>
  );
  const [offline, setOffline] = useState(false);
  const review = offline
    ? offlineReview(a)
    : reviews.length
      ? reviews
      : a.issues;
  return (
    <aside className="studio" onKeyDown={(e) => e.stopPropagation()}>
      <div className="stitle">
        <strong>墨流工作室</strong>
        <button onClick={close}>返回對話</button>
      </div>
      <div className="stabs">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => T(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="spanel" key={tab}>
        {msg && <p role="status">{msg}</p>}
        {tab === "導航" && (
          <>
            <input
              aria-label="搜尋節點"
              placeholder="搜尋節點…"
              value={search}
              onChange={(e) => S(e.target.value)}
            />
            <Mini
              nodes={nodes.filter((n) => visible.some((v) => v.id === n.id))}
              edges={a.edges}
              focus={focus}
              active={root}
            />
            <button onClick={() => Y(!local)}>
              {local ? "全部區域" : "只看上下游"}
            </button>
            {marks.map((id) => (
              <button key={id} onClick={() => focus(id)}>
                ★ {a.name(id)}
              </button>
            ))}
            {visible
              .filter((n) =>
                n.label.toLowerCase().includes(search.toLowerCase()),
              )
              .map((n) => (
                <div className="srow" key={n.id}>
                  <button onClick={() => focus(n.id)}>{n.label}</button>
                  <button disabled={locked} onClick={() => pin(n.id)}>
                    {marks.includes(n.id) ? "★" : "☆"}
                  </button>
                  {a.next(n.id).length > 0 && (
                    <button
                      onClick={() =>
                        J(
                          folded.includes(n.id)
                            ? folded.filter((x) => x !== n.id)
                            : [...folded, n.id],
                        )
                      }
                    >
                      {folded.includes(n.id) ? "展開" : "收合"}
                    </button>
                  )}
                </div>
              ))}
          </>
        )}
        {tab === "補完" && (
          <>
            <h3>下一步建議</h3>
            {select}
            {proposal && (
              <Ghost
                api={r.api}
                source={nodes.find((n) => n.id === root)}
                items={proposal.items}
              />
            )}
            <p>本機依節點名稱提出建議。左右鍵切換，Tab 套用，Esc 關閉。</p>
            <button
              onClick={() => A((index + 1) % Math.max(1, options.length))}
            >
              切換方案 {index + 1}/{options.length}
            </button>
            <input
              aria-label="接受步驟數"
              type="range"
              min="1"
              max={options[index]?.length || 1}
              value={count}
              onChange={(e) => N(+e.target.value)}
            />
            {choices.map((c, i) => (
              <p key={c}>
                {i + 1}　{c}
              </p>
            ))}
            <button
              className="primary"
              disabled={locked || !root}
              onClick={() => execute(accept)}
            >
              接受建議
            </button>
            {model && (
              <button
                disabled={locked || !target}
                onClick={() =>
                  execute(async () => {
                    await flush();
                    M("產生建議中…");
                    const { labels } = await post("suggest", {
                      root,
                      rev: r.rev,
                    });
                    if (scene !== r.scene)
                      throw Error("畫布已變更，請重新產生");
                    setPlan({ id: root, scene, labels });
                    A(3);
                    N(3);
                    M("模型建議，確認後才會套用");
                  })
                }
              >
                AI 補完
              </button>
            )}
          </>
        )}
        {tab === "檢查" && (
          <>
            <h3>流程檢查 · {a.issues.length} 項提醒</h3>
            <p>
              {a.starts.length} 個入口 · {a.exits.length} 個終點 ·{" "}
              {a.cases.length} 條可檢查路徑
            </p>
            <button
              disabled={!a.nodes.length}
              onClick={() => {
                E([]);
                setOffline(!offline);
              }}
            >
              {offline ? "返回流程檢查" : "離線五角色檢查"}
            </button>
            {model && (
              <button
                disabled={locked}
                onClick={() =>
                  execute(async () => {
                    await flush();
                    setOffline(false);
                    M("五個角色審查中…");
                    E(await post("review"));
                    M("已整合角色意見");
                  })
                }
              >
                模型共同審查（6 次請求）
              </button>
            )}
            {review.length > 0 && (
              <button
                disabled={locked}
                onClick={() => execute(() => notes(review))}
              >
                加入審查便利貼
              </button>
            )}
            {review.map((item, i) => (
              <article key={i}>
                <b>
                  {item.role}
                  {item.model && " · " + item.model}　
                  {item.id && a.name(item.id)}
                </b>
                <p>{item.reason}</p>
                {item.id && (
                  <>
                    <button onClick={() => focus(item.id)}>定位</button>
                    <button
                      onClick={() => {
                        focus(item.id);
                        T("補完");
                      }}
                    >
                      預覽補完
                    </button>
                  </>
                )}
              </article>
            ))}
          </>
        )}
        {tab === "推演" && (
          <>
            <h3>流程推演 · {a.name(cur)}</h3>
            <Mini
              nodes={nodes}
              edges={a.edges}
              focus={(id) => {
                focus(id);
                L([id]);
              }}
              active={cur}
              trail={path}
            />
            <button
              onClick={() => {
                L([]);
                B(false);
              }}
            >
              重置
            </button>
            <button
              onClick={() => {
                B(false);
                L(path.slice(0, -1));
              }}
            >
              上一步
            </button>
            <button onClick={() => B(!play)}>
              {play ? "暫停" : "播放流程"}
            </button>
            <select
              aria-label="速度"
              value={speed}
              onChange={(e) => Z(+e.target.value)}
            >
              {[0.5, 1, 2, 4].map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
            <p>{(path.length ? path : [cur]).map(a.name).join(" → ")}</p>
            {path.slice(0, -1).includes(cur) && (
              <p>已重訪節點，請確認退出條件。</p>
            )}
            {a.next(cur).length > 1 && <p>請選擇分支</p>}
            {!a.next(cur).length && <p>抵達終點</p>}
            {a.next(cur).map((e, i) => (
              <button key={i} onClick={() => step(e.to)}>
                {e.label || "下一步"} → {a.name(e.to)}
              </button>
            ))}
            <button
              disabled={!path.length}
              onClick={() =>
                execute(async () => {
                  M("錄製中，請保持頁面可見");
                  await recordFlow(nodes, path, a.edges, a.name, speed);
                  M("已匯出流程動畫");
                })
              }
            >
              匯出路徑動畫
            </button>
            <h4>測試路徑</h4>
            {a.cases.map((c, i) => (
              <button
                key={i}
                onClick={() => {
                  L(c.path);
                  focus(c.path.at(-1));
                  B(false);
                }}
              >
                {c.path.map(a.name).join(" → ")} · {c.result}
              </button>
            ))}
          </>
        )}
        {tab === "外觀" && (
          <>
            <p>預覽配色與自動排列。套用風格保留位置，建立副本會重新排列。</p>
            <div className="swatches">
              {Object.keys(palettes).map((k) => (
                <button
                  key={k}
                  style={{ color: palettes[k][0], background: palettes[k][1] }}
                  aria-pressed={k === skin}
                  onClick={() => H(k)}
                >
                  {k}
                </button>
              ))}
            </div>
            {preview && (
              <div className="sview" style={{ background: palettes[skin][2] }}>
                <Preview flow={preview} />
              </div>
            )}
            <select
              aria-label="布局方向"
              onChange={(e) => D(e.target.value)}
              value={dir}
            >
              <option value="TB">由上到下</option>
              <option value="LR">由左到右</option>
            </select>
            <label>
              間距
              <input
                type="range"
                min="24"
                max="160"
                value={spacing}
                onChange={(e) => W(+e.target.value)}
              />
            </label>
            <label>
              圓角
              <input
                type="checkbox"
                checked={opts.round}
                onChange={(e) => F({ ...opts, round: e.target.checked })}
              />
            </label>
            {Object.entries({
              font: ["字體", "手繪", "一般", "等寬"],
              width: ["線寬", "細", "中", "粗"],
              dash: ["線條", "solid", "dashed", "dotted"],
              tip: ["箭頭", "arrow", "triangle", "dot"],
            }).map(([k, arr]) => (
              <select
                key={k}
                aria-label={arr[0]}
                value={opts[k] || ""}
                onChange={(e) =>
                  F({
                    ...opts,
                    [k]: ["font", "width"].includes(k)
                      ? +e.target.value
                      : e.target.value,
                  })
                }
              >
                {arr.map((s, i) => (
                  <option
                    key={i}
                    value={!i ? "" : ["font", "width"].includes(k) ? i : s}
                  >
                    {s}
                  </option>
                ))}
              </select>
            ))}
            <button
              disabled={locked}
              onClick={() =>
                execute(() =>
                  commit(
                    restoreElements(themeScene(scene, skin, opts), null, {
                      refreshDimensions: true,
                    }),
                    "已套用 " + skin,
                    palettes[skin][2],
                  ),
                )
              }
            >
              套用風格
            </button>
            <button
              disabled={locked || !preview}
              onClick={() => execute(() => copy(preview))}
            >
              建立自動布局副本
            </button>
          </>
        )}
        {tab === "版本" && (
          <>
            <button onClick={() => execute(reload)}>重新整理</button>
            <button
              disabled={!versions.length}
              onClick={() =>
                execute(async () => {
                  if (!replay) await version(versions.at(-1).rev);
                  R(!replay);
                })
              }
            >
              {replay ? "停止回放" : "回放快照"}
            </button>
            {snap && (
              <>
                <h3>
                  {snap.title} · v{snap.rev}
                </h3>
                <Mini
                  nodes={snap.scene.filter((e) => !e.containerId)}
                  edges={analyze(snap.scene).edges}
                  focus={() => {}}
                />
                <p>
                  與目前相比　新增 {diff.added.length} · 移除{" "}
                  {diff.removed.length} · 修改 {diff.changed.length}
                </p>
                <button
                  disabled={locked}
                  onClick={() => {
                    if (confirm("還原此版本的圖形與背景？"))
                      commit(
                        snap.scene,
                        "還原 v" + snap.rev,
                        snap.bg || "#ffffff",
                        snap.files,
                      );
                  }}
                >
                  還原畫布
                </button>
                <button
                  disabled={locked}
                  onClick={() =>
                    execute(async () => {
                      await post("fork", { version: snap.rev });
                      M("已建立分支，返回我的白板即可開啟");
                    })
                  }
                >
                  建立分支
                </button>
              </>
            )}
            {!versions.length && <p>每次成功儲存後保留上一版，最多 100 版。</p>}
            {versions.map((v) => (
              <button key={v.rev} onClick={() => execute(() => version(v.rev))}>
                v{v.rev} · {new Date(v.stamp).toLocaleString()}
              </button>
            ))}
          </>
        )}
        {tab === "辨識" && (
          <>
            <p>
              上傳清晰的流程圖或辨識選區中的文字。本機模式使用 OpenCV 與
              Tesseract，手寫辨識需校對。
            </p>
            {model && (
              <label>
                <input
                  type="checkbox"
                  checked={remote}
                  onChange={(e) => X(e.target.checked)}
                />
                將圖片送至已設定的視覺模型
              </label>
            )}
            <label>
              照片轉流程
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) execute(() => recognize(file, false));
                }}
              />
            </label>
            <button
              disabled={locked}
              onClick={() => execute(() => recognize(null, true))}
            >
              辨識選區或全圖文字
            </button>
            <textarea
              placeholder="校對文字"
              value={ocr}
              onChange={(e) => C(e.target.value)}
            />
            {alternatives.map((t) => (
              <button key={t} onClick={() => C(t)}>
                候選 · {t}
              </button>
            ))}
            <button disabled={!ocr} onClick={() => ask(ocr)}>
              帶到輸入框
            </button>
            {photo && (
              <>
                <div className="sview">
                  <Preview flow={layout(photo)} />
                </div>
                {photo.nodes.map((n) => (
                  <input
                    key={n.id}
                    value={n.label}
                    onChange={(e) =>
                      O({
                        ...photo,
                        nodes: photo.nodes.map((t) =>
                          t === n ? { ...t, label: e.target.value } : t,
                        ),
                      })
                    }
                  />
                ))}
                {photo.edges.map((e) => (
                  <button
                    key={e.id}
                    onClick={() =>
                      O({
                        ...photo,
                        edges: photo.edges.map((t) =>
                          t === e ? { ...e, from: e.to, to: e.from } : t,
                        ),
                      })
                    }
                  >
                    反轉 {photo.nodes.find((n) => n.id === e.from).label} →{" "}
                    {photo.nodes.find((n) => n.id === e.to).label}
                  </button>
                ))}
                <button
                  disabled={locked}
                  onClick={() => execute(() => copy(layout(photo)))}
                >
                  建立照片副本
                </button>
              </>
            )}
          </>
        )}
        {tab === "協作" && (
          <>
            {r.owner && r.roomEnabled && (
              <>
                <h3>Excalidraw Room MCP</h3>
                <input
                  type="password"
                  autoComplete="off"
                  placeholder="房間連結（含私密金鑰）"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                />
                <button
                  disabled={locked || !room}
                  onClick={() => execute(() => syncRoom("pull"))}
                >
                  匯入房間副本
                </button>
                <button
                  disabled={locked || !room}
                  onClick={() => execute(() => syncRoom("push"))}
                >
                  傳送至空房間
                </button>
              </>
            )}
            <h3>專案記憶</h3>
            <textarea
              maxLength={3500}
              placeholder="目標、限制、團隊共識"
              value={memory}
              onChange={(e) => Q(e.target.value)}
            />
            <button
              disabled={locked}
              onClick={() => {
                r.memory = memory;
                r.persist();
                M("記憶已加入儲存佇列");
              }}
            >
              保存記憶
            </button>
            {r.owner ? (
              <>
                <h3>共同編輯</h3>
                <p>對方可查看全部歷史、對話及白板，並建立私人分支。</p>
                <input
                  placeholder="已註冊的帳號"
                  value={user}
                  onChange={(e) => U(e.target.value)}
                />
                <button
                  disabled={locked || !user}
                  onClick={() => execute(() => share(user, false))}
                >
                  加入協作者
                </button>
                {members.map((m) => (
                  <button
                    key={m.user}
                    disabled={locked}
                    onClick={() => execute(() => share(m.user, true))}
                  >
                    撤銷 {m.user}
                  </button>
                ))}
              </>
            ) : (
              <p>你是此白板的協作者。</p>
            )}
          </>
        )}
        {tab === "交付" && (
          <>
            <h3>匯出與開發交付</h3>
            {["SVG", "PNG", "PDF", "SPEC", "ZIP"].map((f) => (
              <button
                key={f}
                onClick={() =>
                  execute(async () => {
                    await deliver(f, r);
                    M("已產生 " + f);
                  })
                }
              >
                {f === "ZIP" ? "下載開發套件 ZIP" : f}
              </button>
            ))}
            <p>
              ZIP 內含 PRD、SPEC、API、資料設計、測試、任務、圖表及需手動確認的
              GitHub 發布工具。
            </p>
            <pre>{documents(scene, r.title, r.memory)["SPEC.md"]}</pre>
          </>
        )}
        {tab === "專注" && <Focus activate={focusMode} />}
      </div>
    </aside>
  );
}
function Focus({ activate }) {
  const [min, set] = useState(25),
    [rest, pause] = useState(5);
  return (
    <>
      <h3>專注工作</h3>
      <label>
        工作分鐘
        <input
          type="number"
          min={1}
          max={120}
          value={min}
          onChange={(e) => set(+e.target.value)}
        />
      </label>
      <label>
        休息分鐘
        <input
          type="number"
          min={1}
          max={60}
          value={rest}
          onChange={(e) => pause(+e.target.value)}
        />
      </label>
      <button
        disabled={min < 1 || rest < 1 || min > 120 || rest > 60}
        onClick={() => activate(min, rest)}
      >
        開始番茄鐘
      </button>
    </>
  );
}
