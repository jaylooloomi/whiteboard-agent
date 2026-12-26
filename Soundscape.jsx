import React, { useState, useEffect, useRef } from "react";
import "./soundscape.css";

const scenes = [
  ["窗邊留白", "鋼琴 · 窗雨", "靜心構思"],
  ["午後咖啡", "電鋼琴 · 咖啡館", "專注梳理"],
  ["潮汐之間", "合成音墊 · 海浪", "沉澱思緒"],
  ["林間手稿", "木吉他 · 林間鳥鳴", "自由草繪"],
  ["夜色節點", "電子節拍 · 城市夜色", "架構設計"],
];
const favorite = 1;
const key = "moli.sound.v1";
function preferences() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(key)) || {};
  } catch {}
  const read = (field, value) =>
    Number.isInteger(saved[field]) && saved[field] >= 0 && saved[field] <= 100
      ? saved[field]
      : value;
  return {
    id: Math.min(read("id", favorite), 4),
    music: read("music", 40),
    ambience: read("ambience", 14),
  };
}
// One context per editor. Both loops start on the same audio clock but wrap independently.
function createEngine() {
  const ctx = new AudioContext();
  let pair = [],
    generation = 0,
    current = null;
  const buffers = new Map();
  const load = async (id) => {
    if (buffers.has(id)) return buffers.get(id);
    const response = await fetch("/sounds/" + id + ".ogg");
    if (!response.ok) throw Error();
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    buffers.set(id, buffer);
    return buffer;
  };
  function fade() {
    for (const { source, volume } of pair) {
      volume.gain.cancelScheduledValues(ctx.currentTime);
      volume.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
      source.stop(ctx.currentTime + 0.25);
    }
    pair = [];
  }
  function levels(p) {
    current = p;
    pair.forEach(({ volume }, i) => {
      const k = i === 0 ? p.music : p.ambience * [0.63, 1, 0.5, 0.64, 1][p.id];
      volume.gain.setTargetAtTime(k / 100, ctx.currentTime, 0.045);
    });
  }
  return {
    levels,
    async play(p) {
      current = p;
      const serial = ++generation;
      await ctx.resume();
      const decoded = await Promise.all([load(p.id), load(p.id + 5)]);
      if (serial !== generation) return false;
      fade();
      const when = ctx.currentTime + 0.02;
      pair = decoded.map((buffer) => {
        const source = ctx.createBufferSource(),
          volume = ctx.createGain();
        volume.gain.value = 0;
        source.buffer = buffer;
        source.loop = true;
        source.connect(volume).connect(ctx.destination);
        source.start(when);
        return { source, volume };
      });
      levels(current);
      return true;
    },
    stop() {
      generation++;
      fade();
    },
    close() {
      generation++;
      ctx.close();
    },
  };
}
export default function Soundscape() {
  const [auto, autoSet] = useState(false);
  const [prefs, set] = useState(preferences),
    [status, update] = useState("off"),
    [open, toggle] = useState(false);
  const engine = useRef(),
    root = useRef(),
    button = useRef(),
    token = useRef(0);
  const active = status === "on" || status === "loading";
  useEffect(() => {
    function outside(e) {
      if (!root.current?.contains(e.target)) toggle(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      token.current++;
      engine.current?.close();
    };
  }, []);
  useEffect(() => {
    function mood(e) {
      if (auto && active && prefs.id !== e.detail) change({ id: e.detail });
    }
    window.addEventListener("mood", mood);
    return () => window.removeEventListener("mood", mood);
  }, [auto, active, prefs]);
  async function start(p) {
    const ticket = ++token.current;
    update("loading");
    try {
      engine.current ??= createEngine();
      if ((await engine.current.play(p)) && ticket === token.current)
        update("on");
    } catch {
      if (ticket === token.current) {
        engine.current?.stop();
        update("error");
      }
    }
  }
  function stop() {
    token.current++;
    engine.current?.stop();
    update("off");
  }
  function change(patch) {
    const next = { ...prefs, ...patch };
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
    if (patch.id !== undefined) {
      if (active) start(next);
    } else engine.current?.levels(next);
  }
  return (
    <div
      className="soundscape"
      ref={root}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          toggle(false);
          button.current.focus();
        }
      }}
    >
      <button
        ref={button}
        aria-expanded={open}
        className={active ? "active" : ""}
        onClick={() => toggle(!open)}
      >
        {active ? "♫" : "♪"} 音景
      </button>
      {open && (
        <section aria-label="工作音景">
          <div className="sound-title">
            <strong>工作音景</strong>
            <button
              className="primary"
              onClick={() => (active ? stop() : start(prefs))}
            >
              {active ? "停止" : "播放"}
            </button>
          </div>
          <div aria-live="polite">
            {status === "error"
              ? "音訊無法載入，請重新播放"
              : status === "loading"
                ? "載入中…"
                : status === "on"
                  ? "播放中 · " + scenes[prefs.id][0]
                  : "選擇情境，調整你喜歡的聲音"}
          </div>
          <label>
            <input
              type="checkbox"
              checked={auto}
              onChange={(e) => autoSet(e.target.checked)}
            />
            播放時自動配合工作狀態
          </label>
          {scenes.map(([title, desc, mood], id) => (
            <button
              key={title}
              className="sound-option"
              aria-pressed={prefs.id === id}
              onClick={() => change({ id })}
            >
              <span>
                {title}
                {id === favorite && <em>推薦</em>}
                <small>{desc}</small>
              </span>
              <small>{mood}</small>
            </button>
          ))}
          {["music", "ambience"].map((field, i) => (
            <label key={field}>
              {i ? "環境音" : "配樂"}
              <input
                aria-label={i ? "環境音" : "配樂"}
                type="range"
                min="0"
                max="100"
                value={prefs[field]}
                onChange={(e) => change({ [field]: Number(e.target.value) })}
              />
              <output>{prefs[field]}%</output>
            </label>
          ))}
        </section>
      )}
    </div>
  );
}
