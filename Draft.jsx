import React, { useEffect, useMemo, useState } from "react";
import {
  convertToExcalidrawElements,
  restoreElements,
} from "@excalidraw/excalidraw";
import { recognize, layout } from "./sketch";
export function materialize(flow, scene) {
  const dx = scene.reduce((m, e) => Math.max(m, e.x + e.width), 0) + 560;
  const dy = scene.reduce((m, e) => Math.min(m, e.y), 0);
  const ids = new Map(flow.nodes.map((n) => [n.id, crypto.randomUUID()]));
  const nodes = flow.nodes.map((n) => ({
    type: n.type,
    id: ids.get(n.id),
    x: n.x - n.width / 2 + dx,
    y: n.y - n.height / 2 + dy,
    width: n.width,
    height: n.height,
    backgroundColor: n.fill,
    strokeColor: n.ink,
    strokeWidth: 2,
    roughness: 0,
    roundness: n.type === "rectangle" ? { type: 3 } : null,
    label: {
      text: n.lines.join("\n"),
      fontFamily: 2,
      fontSize: 18,
      strokeColor: n.ink,
    },
  }));
  const arrows = flow.edges.map((e) => {
    const [x, y] = e.points[0];
    return {
      type: "arrow",
      x: x + dx,
      y: y + dy,
      points: e.points.map(([u, v]) => [u - x, v - y]),
      start: { id: ids.get(e.from) },
      end: { id: ids.get(e.to) },
      endArrowhead: "arrow",
      strokeColor: "#506580",
      roughness: 0,
      strokeWidth: 2,
      ...(e.label
        ? { label: { text: e.label, fontSize: 16, fontFamily: 2 } }
        : {}),
    };
  });
  const copy = convertToExcalidrawElements([...nodes, ...arrows], {
    regenerateIds: false,
  });
  return restoreElements(copy, null, {
    repairBindings: true,
    refreshDimensions: true,
  }).map((e) => ({ ...e, customData: { flowCopy: true } }));
}
export function Preview({ flow }) {
  return (
    <svg
      aria-label="流程圖預覽"
      role="img"
      viewBox={"0 0 " + flow.width + " " + flow.height}
    >
      <defs>
        <marker
          id="tip"
          markerWidth="8"
          markerHeight="8"
          refX="7"
          refY="4"
          orient="auto"
        >
          <path d="M0 0 L8 4 L0 8Z" fill="#506580" />
        </marker>
      </defs>
      {flow.edges.map((e) => (
        <g key={e.id}>
          <polyline
            points={e.points.join(" ")}
            fill="none"
            stroke="#506580"
            strokeWidth="2.5"
            markerEnd="url(#tip)"
          />
          <text
            x={e.x}
            y={e.y}
            fontSize="16"
            textAnchor="middle"
            fill="#405367"
          >
            {e.label}
          </text>
        </g>
      ))}
      {flow.nodes.map(
        ({ x, y, width: w, height: h, lines, type, ink, fill, id }) => (
          <g
            key={id}
            transform={"translate(" + x + "," + y + ")"}
            fill={fill}
            stroke={ink}
            strokeWidth="2"
          >
            {type === "ellipse" ? (
              <ellipse rx={w / 2} ry={h / 2} />
            ) : type === "diamond" ? (
              <polygon
                points={[
                  [0, -h / 2],
                  [w / 2, 0],
                  [0, h / 2],
                  [-w / 2, 0],
                ].join(" ")}
              />
            ) : (
              <rect x={-w / 2} y={-h / 2} width={w} height={h} rx="16" />
            )}
            {lines.map((line, i) => (
              <text
                key={i}
                fill={ink}
                stroke="none"
                fontSize="19"
                fontWeight="600"
                textAnchor="middle"
                y={7 + (i - (lines.length - 1) / 2) * 24}
              >
                {line}
              </text>
            ))}
          </g>
        ),
      )}
    </svg>
  );
}
export default function Draft({ scene, selected, commit, disabled }) {
  const [source, setSource] = useState(null),
    [dir, direction] = useState("TB"),
    [only, limit] = useState(false),
    [names, rename] = useState({}),
    [flags, flag] = useState({}),
    [edgeNames, setEdgeNames] = useState({}),
    [types, shape] = useState({});
  const key = only ? selected.join("|") : "";
  useEffect(() => {
    const id = setTimeout(
      () =>
        setSource({
          scene,
          key,
          graph: recognize(scene, only ? selected : []),
        }),
      420,
    );
    return () => clearTimeout(id);
  }, [scene, key, only]);
  const g = source?.graph;
  const edited = useMemo(
    () =>
      g && {
        nodes: g.nodes.map((n) => ({
          ...n,
          label: names[n.id] ?? n.label,
          type: types[n.id] || n.type,
        })),
        edges: g.edges
          .map((e) => ({ ...e, label: edgeNames[e.id] ?? e.label }))
          .filter((e) => flags[e.id] !== "skip")
          .map((e) =>
            flags[e.id] === "reverse" ? { ...e, from: e.to, to: e.from } : e,
          ),
      },
    [g, names, flags, types, edgeNames],
  );
  const ready =
    edited?.nodes.length > 0 &&
    edited.nodes.length <= 100 &&
    (!only || selected.length);
  const flow = useMemo(
    () => (ready ? layout(edited, dir) : null),
    [edited, dir, ready],
  );
  const stale = source?.scene !== scene || source?.key !== key;
  const title = (id) => edited.nodes.find((n) => n.id === id)?.label;
  return (
    <div className="draft">
      <h3>
        草稿整理 <small>本機辨識</small>
      </h3>
      <p>
        用畫筆一筆圈出每個框，再從來源畫線到目的地。框內可用文字工具命名。停筆後自動預覽。
      </p>
      <div className="row">
        <select
          aria-label="排列方向"
          value={dir}
          onChange={(e) => direction(e.target.value)}
        >
          <option value="TB">由上到下</option>
          <option value="LR">由左到右</option>
        </select>
        <label>
          <input
            type="checkbox"
            checked={only}
            onChange={(e) => limit(e.target.checked)}
          />
          只整理選取
        </label>
      </div>
      {!flow ? (
        <p>
          {stale
            ? "辨識中…"
            : only && !selected.length
              ? "請框選草稿與線條。"
              : g.nodes.length > 100
                ? "請選取 100 個以內的節點。"
                : "等待框線，或使用矩形、菱形與箭頭工具。"}
        </p>
      ) : (
        <>
          <Preview flow={flow} />
          <small>
            {edited.nodes.length} 個節點 · {edited.edges.length} 條連線
            {g.unresolved ? " · " + g.unresolved + " 筆未連接" : ""}
          </small>
          <button
            className="primary"
            disabled={
              disabled || stale || edited.nodes.some((n) => !n.label.trim())
            }
            onClick={() => commit(flow, source.scene)}
          >
            建立可編輯副本
          </button>
          <p>原稿保留在左方。手寫字請在下方補上，線條方向可修正。</p>
          {edited.nodes.map((n, i) => (
            <div className="row" key={n.id}>
              <select
                aria-label={"形狀 " + (i + 1)}
                value={n.type}
                onChange={(e) => shape({ ...types, [n.id]: e.target.value })}
              >
                <option value="rectangle">步驟</option>
                <option value="diamond">判斷</option>
                <option value="ellipse">起訖</option>
              </select>
              <input
                aria-label={"名稱 " + (i + 1)}
                maxLength={100}
                value={n.label}
                onChange={(e) => rename({ ...names, [n.id]: e.target.value })}
              />
            </div>
          ))}
          {g.edges.map((e, i) => (
            <div key={e.id} className="row">
              <span>
                {title(e.from)} → {title(e.to)}
              </span>
              <input
                aria-label={"連線標籤 " + (i + 1)}
                placeholder="分支標籤"
                maxLength={20}
                value={edgeNames[e.id] ?? e.label}
                onChange={(ev) =>
                  setEdgeNames({ ...edgeNames, [e.id]: ev.target.value })
                }
              />
              <select
                aria-label={"方向 " + (i + 1)}
                value={flags[e.id] || "normal"}
                onChange={(ev) => flag({ ...flags, [e.id]: ev.target.value })}
              >
                <option value="normal">
                  {e.inferred ? "依筆順" : "依箭頭"}
                </option>
                <option value="reverse">反轉</option>
                <option value="skip">略過</option>
              </select>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
