import Studio from "./Studio";
import { Voice, Timer, streamPlan } from "./extras";
import { mergeBoard } from "./merge";
import Soundscape from "./Soundscape";
import React, { useState as state, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Excalidraw,
  serializeAsJSON,
  CaptureUpdateAction,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import "./style.css";
import { set, get, del } from "idb-keyval";
import { graph } from "./graph";
import { apply } from "./scene";
import { recognize } from "./sketch";
import Draft, { materialize } from "./Draft";
const uid = () => crypto.randomUUID();
async function api(url, body, signal) {
  const r = await fetch(
    "/api/" + url,
    body
      ? {
          signal,
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { signal },
  );
  if (!r.ok)
    throw Object.assign(
      Error(
        {
          401: "請重新登入或檢查密碼",
          409: "版本衝突或帳號已存在",
          423: "另一分頁正在編輯",
          429: "請稍後重試",
          422: "無法套用這次操作",
          503: "辨識元件或模型未設定",
          502: "外部模型未能完成請求",
        }[r.status] || "請檢查連線與輸入",
      ),
      { status: r.status },
    );
  return r.json();
}
const samples = [
  "畫出購物車 → 付款 → 完成",
  "以旅行為中心的心智圖",
  "畫前端、API、資料庫與快取架構",
];
function App() {
  const [home, H] = state(),
    [board, B] = state(),
    [error, E] = state("");
  async function load() {
    try {
      H(await api("boards"));
    } catch {
      H(null);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function open(id) {
    try {
      const url = "b/" + id,
        tab = uid();
      let readonly = false;
      try {
        await api(url + "/lease", { tab });
      } catch {
        readonly = true;
      }
      const data = await api(url),
        draft =
          (await get(home.user + ":" + id)) ||
          (data.owner ? await get(id) : undefined);
      if (draft && !readonly && draft.rev === data.rev)
        Object.assign(data, draft.data, { title: draft.title, pending: draft });
      else if (draft && !readonly && draft.rev !== data.rev) {
        data.conflict = draft;
        readonly = true;
      }
      B({ id, url, tab, data, readonly, model: home.model, user: home.user });
    } catch (e) {
      E(e.message);
    }
  }
  if (board)
    return (
      <Editor
        {...board}
        close={() => {
          B(null);
          load();
        }}
      />
    );
  if (home === undefined) return null;
  return (
    <main className="home">
      <section>
        <strong>◩　墨流　/　AI 白板</strong>
        {home ? (
          <>
            <button
              className="right"
              onClick={async () => {
                await api("logout", {});
                H(null);
              }}
            >
              登出
            </button>
            <h1>我的白板</h1>
            <button
              className="primary"
              onClick={async () => open((await api("boards", {})).id)}
            >
              ＋ 新增白板
            </button>
            <div className="grid">
              {home.boards.map((b) => (
                <button key={b.id} onClick={() => open(b.id)}>
                  {b.title}
                  <small>{new Date(b.updated).toLocaleString()}</small>
                </button>
              ))}
            </div>
          </>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api("login", {
                  ...Object.fromEntries(new FormData(e.target)),
                  register: e.nativeEvent.submitter.value === "new",
                });
                E("");
                load();
              } catch (err) {
                E(err.message);
              }
            }}
          >
            <h1>把想法畫出來。</h1>
            <p>從一段對話，開始整理你的白板。</p>
            <input required name="name" placeholder="帳號" />
            <input
              required
              type="password"
              minLength={8}
              name="password"
              placeholder="密碼（至少 8 碼）"
            />
            <button className="primary">登入</button>{" "}
            <button value="new">註冊</button>
          </form>
        )}
        <p>{error}</p>
      </section>
    </main>
  );
}
function Editor({ id, url, tab, data, readonly, model, user, close }) {
  const [title, T] = state(data.title),
    [chat, C] = state(data.chat),
    [scene, S] = state(data.scene),
    [outline, O] = state(false),
    [draft, showDraft] = state(false),
    [selected, L] = state([]),
    [q, Q] = state(""),
    [mode, M] = state("auto"),
    [scope, P] = state(false),
    [status, R] = state(readonly ? "唯讀" : "已儲存"),
    [busy, U] = state(""),
    [studio, ST] = state(false),
    [timer, TT] = state(null),
    [hidden, D] = state(false),
    [lock, K] = state(readonly),
    [error, E] = state("");
  const box = useRef(),
    end = useRef(),
    r = useRef({
      rev: data.rev,
      owner: data.owner,
      roomEnabled: data.roomEnabled,
      memory: data.memory,
      marks: data.marks,
      bg: data.bg,
      persist: changed,
      title,
      chat,
      scene,
      files: data.files,
      pending: data.pending,
      lock: readonly,
      signature: signature(scene),
      undo: [],
      redo: [],
    }).current;
  const draftKey = user + ":" + id;
  function commit(scene, text, bg = r.bg, files) {
    if (r.lock || r.control) return;
    const run = uid();
    r.undo.push({
      before: r.scene,
      after: scene,
      run,
      bgBefore: r.bg || "#ffffff",
      bgAfter: bg || "#ffffff",
    });
    r.redo = [];
    r.manual = false;
    r.bg = bg;
    if (files) {
      r.files = { ...r.files, ...files };
      r.api.addFiles(Object.values(files));
    }
    display(scene);
    say("agent", text, run);
  }
  function adopt(current) {
    r.rev = current.rev;
    r.files = current.files;
    r.bg = current.bg;
    r.memory = current.memory;
    r.marks = current.marks;
    r.api.addFiles(Object.values(current.files || {}));
    T((r.title = current.title));
    C((r.chat = current.chat));
    display(current.scene, true);
  }
  useEffect(() => {
    if (readonly) return;
    const live = new EventSource("/api/live/" + id);
    let stopped = false;
    async function refresh() {
      if (r.lock || r.pending || r.saving || !r.api || r.control || r.manual)
        return;
      const current = await api(url);
      if (
        !stopped &&
        current.rev > r.rev &&
        !r.pending &&
        !r.saving &&
        !r.control &&
        !r.manual
      )
        adopt(current);
    }
    live.onmessage = (e) => {
      if (JSON.parse(e.data).rev > r.rev) refresh().catch(() => {});
    };
    r.refresh = refresh;
    return () => {
      stopped = true;
      live.close();
    };
  }, []);
  function signature(s) {
    return s.map((e) => e.id + ":" + e.versionNonce).join("|");
  }
  function post(path, body = {}, signal) {
    return api(url + "/" + path, { ...body, tab }, signal);
  }
  function changed() {
    if (r.lock) return;
    r.pending = {
      rev: r.rev,
      op: uid(),
      title: r.title,
      data: {
        scene: r.scene,
        chat: r.chat,
        files: r.files,
        bg: r.bg,
        marks: r.marks,
        memory: r.memory,
      },
    };
    set(draftKey, r.pending).catch(() => E("本機空間不足，請匯出"));
    R("待同步");
    clearTimeout(r.timer);
    r.timer = setTimeout(() => flush().catch(() => {}), 220);
  }
  async function flush() {
    if (r.saving) await r.saving;
    if (!r.pending || r.lock) return;
    const job = r.pending;
    if (r.conflict) throw Error("請先處理版本衝突");
    r.saving = post("save", job)
      .catch(async (e) => {
        if (e.status !== 409) throw e;
        const base = await api(url + "/version/" + job.rev),
          current = await api(url);
        const merged = mergeBoard(
          base,
          { ...job.data, title: job.title },
          current,
        );
        if (!merged || job !== r.pending) {
          if (job === r.pending) {
            r.conflict = true;
            E("相同內容已由其他人修改，請匯出草稿後載入最新版本");
          }
          throw e;
        }
        const { title, ...data } = merged;
        const updated = await post("save", {
          op: uid(),
          title,
          data,
          rev: current.rev,
        });
        if (job !== r.pending) {
          r.conflict = true;
          E("合併期間又有新修改，請先匯出草稿");
          throw e;
        }
        adopt({ ...merged, rev: updated.rev });
        return updated;
      })
      .then(async (result) => {
        r.rev = result.rev;
        if (r.pending === job) {
          r.pending = null;
          R("已儲存");
          await del(draftKey);
          if (r.owner) await del(id);
        } else {
          r.pending.rev = r.rev;
          await set(draftKey, r.pending);
        }
      })
      .catch((e) => {
        R("本機待同步");
        throw e;
      })
      .finally(() => (r.saving = null));
    await r.saving;
    if (r.pending) await flush();
  }
  useEffect(() => {
    function retry() {
      flush().catch(() => {});
    }
    if (!readonly) retry();
    const interval = setInterval(
      async () => {
        if (r.lock && !r.pending && !data.conflict && r.api) {
          try {
            const current = await api(url);
            if (current.rev > r.rev) {
              r.rev = current.rev;
              r.files = current.files;
              r.api.addFiles(Object.values(current.files || {}));
              T((r.title = current.title));
              C((r.chat = current.chat));
              display(current.scene);
            }
            R("唯讀");
          } catch {
            R("唯讀 · 等待重新連線");
          }
          return;
        }
        if (!r.lock)
          try {
            const lease = await post("lease");
            if (lease.rev > r.rev) await r.refresh?.();
            retry();
          } catch (e) {
            R(e.message);
            if (e.message.includes("分頁") || [401, 404].includes(e.status)) {
              r.lock = true;
              K(true);
              r.control?.abort();
              E("已失去編輯權，請先匯出本機草稿");
            }
          }
      },
      readonly ? 1500 : 5000,
    );
    window.addEventListener("online", retry);
    function before(e) {
      if (r.pending) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    function release() {
      if (!r.lock && !r.pending)
        navigator.sendBeacon(
          "/api/" + url + "/release",
          new Blob([JSON.stringify({ tab })], { type: "application/json" }),
        );
    }
    window.addEventListener("pagehide", release);
    window.addEventListener("beforeunload", before);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", retry);
      window.removeEventListener("pagehide", release);
      window.removeEventListener("beforeunload", before);
    };
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [chat, busy]);
  function say(role, text, run) {
    C((r.chat = [...r.chat, { role, text, run }]));
    changed();
  }
  function display(s, remote = false) {
    r.signature = signature(s);
    S((r.scene = s));
    r.api.updateScene({
      elements: s,
      appState: { viewBackgroundColor: r.bg || "#ffffff" },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    if (!remote) changed();
  }
  function history(redo = false, run) {
    const stack = redo ? r.redo : r.undo,
      entry = run ? stack.find((e) => e.run === run) : stack.at(-1);
    if (!entry) return;
    const [before, after] = redo
      ? [entry.before, entry.after]
      : [entry.after, entry.before];
    const affected = new Set(
      [...before, ...after]
        .filter(
          (e) =>
            before.find((x) => x.id === e.id)?.versionNonce !==
            after.find((x) => x.id === e.id)?.versionNonce,
        )
        .map((e) => e.id),
    );
    if (
      [...affected].some(
        (i) =>
          r.scene.find((x) => x.id === i)?.versionNonce !==
          before.find((x) => x.id === i)?.versionNonce,
      )
    ) {
      E("相關物件已修改，保留目前畫布");
      return;
    }
    r.manual = false;
    if (entry.bgBefore) r.bg = redo ? entry.bgAfter : entry.bgBefore;
    stack.splice(stack.indexOf(entry), 1);
    (redo ? r.undo : r.redo).push(entry);
    display([
      ...after
        .map((x) =>
          affected.has(x.id) ? x : r.scene.find((y) => y.id === x.id),
        )
        .filter(Boolean),
      ...r.scene.filter(
        (x) => !affected.has(x.id) && !after.some((y) => y.id === x.id),
      ),
    ]);
    say("agent", redo ? "已重做" : "已撤回");
  }
  function onChange(elements, app, files) {
    const ids = Object.keys(app.selectedElementIds);
    if (ids.join() !== selected.join()) L(ids);
    const s = elements.filter((x) => !x.isDeleted);
    if (r.lock || !r.api || signature(s) === r.signature) return;
    if (!r.manual) {
      r.undo.push({ before: r.scene, after: s });
      r.manual = true;
      r.redo = [];
    } else r.undo.at(-1).after = s;
    clearTimeout(r.group);
    r.group = setTimeout(() => (r.manual = false), 350);
    r.files = files;
    r.signature = signature(s);
    S((r.scene = s));
    changed();
  }
  useEffect(() => {
    if (
      draft ||
      lock ||
      busy ||
      hidden ||
      q ||
      r.previewed ||
      scene.at(-1)?.type !== "freedraw"
    )
      return;
    const timer = setTimeout(() => {
      const g = recognize(scene);
      if (g.nodes.length >= 2 && g.edges.length) {
        r.previewed = true;
        showDraft(true);
      }
    }, 650);
    return () => clearTimeout(timer);
  }, [scene, draft, lock, busy, hidden, q]);
  function commitFlow(flow, source) {
    if (r.lock || busy || source !== r.scene)
      return E("草稿已改動，請等待最新預覽");
    try {
      const copy = materialize(flow, r.scene);
      r.previewed = true;
      r.api.setActiveTool({ type: "selection" });
      const run = uid(),
        after = [...r.scene, ...copy];
      r.manual = false;
      r.undo.push({ before: r.scene, after, run });
      r.redo = [];
      display(after);
      r.api.scrollToContent(copy, { fitToContent: true, maxZoom: 1 });
      say("agent", "已建立流程圖副本，原稿保留在左方。", run);
      showDraft(false);
      O(false);
      E("");
    } catch {
      E("無法整理，請檢查草稿連線。");
    }
  }
  async function send() {
    if (!q.trim() || busy || r.lock) return;
    if (/整理草稿|整理成流程圖|美化流程圖/.test(q)) {
      showDraft(true);
      Q("");
      return;
    }
    if (!navigator.onLine) return E("離線時仍可手動編輯，連線後再送出");
    if (scope && !selected.length) return E("請先選取圖形");
    E("");
    O(false);
    showDraft(false);
    U("理解中");
    Q("");
    const control = (r.control = new AbortController()),
      signal = control.signal;
    let entry;
    try {
      await flush();
      const rev = r.rev,
        original = r.signature;
      if (mode === "stream") {
        if (scope) throw Error("串流新增限全圖，請切換至全圖");
        let summary = "",
          expected = original;
        say("user", q);
        for await (const part of streamPlan(url, { q, rev, tab }, signal)) {
          if (expected !== r.signature) throw Error("畫布已變動，已暫停");
          if (part.text) summary = part.text;
          if (!part.action) continue;
          const after = apply(r.scene, [part.action]);
          if (!entry) {
            entry = { before: r.scene, run: uid() };
            r.undo.push(entry);
            r.redo = [];
            r.manual = false;
          }
          entry.after = after;
          display(after);
          expected = r.signature;
          U("繪製中");
        }
        if (entry)
          r.api.scrollToContent(r.scene, { fitToContent: true, maxZoom: 1 });
        say("agent", summary || "已完成串流", entry?.run);
        return;
      }
      const plan = await post(
        "plan",
        { q, rev, mode, selection: scope ? selected : [] },
        signal,
      );
      if (original !== r.signature) throw Error("畫布已變動，請重新送出");
      if (
        plan.confirm.length &&
        !confirm("確認刪除 " + plan.confirm.join("、") + "？")
      )
        return;
      say("user", q);
      const actions = plan.actions;
      apply(r.scene, actions, plan.layout);
      const groups = actions.some((a) => a.type !== "add")
        ? [actions]
        : actions.map((a) => [a]);
      for (const batch of groups) {
        signal.throwIfAborted();
        if (entry && r.signature !== signature(entry.after))
          throw Error("畫布已變動，已暫停");
        const after = apply(r.scene, batch, plan.layout);
        if (!entry) {
          entry = { before: r.scene, run: uid() };
          r.undo.push(entry);
          r.redo = [];
          r.manual = false;
        }
        entry.after = after;
        display(after);
        U("繪製中");
        await new Promise((resolve) => setTimeout(resolve, 430));
      }
      signal.throwIfAborted();
      if (entry && !entry.before.length)
        r.api.scrollToContent(r.scene, { fitToContent: true, maxZoom: 1 });
      say("agent", plan.text, entry?.run);
    } catch (e) {
      if (signal.aborted) say("agent", "已停止", entry?.run);
      else {
        E(e.message);
        Q(q);
      }
    } finally {
      r.control = null;
      U("");
    }
  }
  const g = graph(scene),
    name = (id) => g.nodes.find((n) => n.id === id)?.label || "未連接";
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent("mood", {
        detail: draft ? 3 : outline ? 0 : studio ? 4 : 1,
      }),
    );
  }, [draft, outline, studio]);
  function download(draft) {
    const a = document.createElement("a"),
      src = draft || r;
    a.href = URL.createObjectURL(
      new Blob([
        serializeAsJSON(
          src.scene,
          { viewBackgroundColor: src.bg || "#fff" },
          src.files,
          "local",
        ),
      ]),
    );
    a.download = title + ".excalidraw";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <div className={"workspace" + (timer ? " focused" : "")}>
      {timer && (
        <Timer
          config={timer}
          exit={() => {
            TT(null);
            D(false);
            document.exitFullscreen?.().catch(() => {});
          }}
        />
      )}
      {r.conflict && (
        <button
          onClick={async () => {
            download();
            if (confirm("已要求匯出。確認保存後載入最新版本？")) {
              const current = await api(url);
              await del(draftKey);
              if (r.owner) await del(id);
              r.pending = null;
              r.conflict = false;
              adopt(current);
              E("");
              R("已儲存");
            }
          }}
        >
          衝突 · 匯出並重新載入
        </button>
      )}
      <header>
        <button
          disabled={!!busy}
          onClick={async () => {
            try {
              await flush();
              if (!lock) await post("release");
              close();
            } catch (e) {
              E(e.message);
            }
          }}
        >
          ◩　我的白板
        </button>
        <input
          aria-label="標題"
          disabled={lock}
          value={title}
          onChange={(e) => {
            T((r.title = e.target.value));
            changed();
          }}
        />
        <small>{status}</small>
        <Soundscape />
        <button
          className="studio-launch"
          onClick={() => {
            D(false);
            ST(!studio);
          }}
        >
          工作室
        </button>
        <button
          className="primary"
          onClick={() => {
            D(false);
            ST(false);
            showDraft(true);
          }}
        >
          ✦ 整理草稿
        </button>
        <button disabled={lock || !!busy} onClick={() => history()}>
          ↶ 復原
        </button>
        <button disabled={lock || !!busy} onClick={() => history(true)}>
          ↷ 重做
        </button>
        <button onClick={() => download()}>匯出</button>
        <button onClick={() => D(!hidden)}>側欄</button>
      </header>
      <div className="body">
        {studio && !hidden && (
          <Studio
            r={r}
            scene={scene}
            selected={selected}
            locked={lock || !!busy}
            api={api}
            post={post}
            url={url}
            flush={flush}
            commit={commit}
            model={model}
            ask={(text) => {
              Q(text);
              ST(false);
              O(false);
              showDraft(false);
            }}
            close={() => {
              ST(false);
              O(false);
              showDraft(false);
            }}
            focusMode={(m, b) => {
              TT([m, b]);
              ST(false);
              D(true);
              document.documentElement.requestFullscreen?.().catch(() => {});
              window.dispatchEvent(new CustomEvent("mood", { detail: 1 }));
            }}
          />
        )}
        {!studio && !hidden && (
          <aside>
            <nav>
              <button
                className={!draft && !outline ? "active" : ""}
                onClick={() => {
                  r.previewed = true;
                  showDraft(false);
                  O(false);
                }}
              >
                對話
              </button>
              <button
                className={!draft && outline ? "active" : ""}
                onClick={() => {
                  r.previewed = true;
                  showDraft(false);
                  O(true);
                }}
              >
                畫布大綱
              </button>
              <small>{model || "本機規則"}</small>
            </nav>
            <div className="scroll" ref={box}>
              {draft ? (
                <Draft
                  scene={scene}
                  selected={selected}
                  commit={commitFlow}
                  disabled={lock || !!busy}
                />
              ) : outline ? (
                <>
                  {g.nodes.map((n) => (
                    <button
                      key={n.id}
                      className={selected.includes(n.id) ? "active" : ""}
                      onClick={() => {
                        r.api.scrollToContent(scene.find((e) => e.id === n.id));
                        r.api.updateScene({
                          appState: { selectedElementIds: { [n.id]: true } },
                        });
                      }}
                    >
                      {n.label}
                    </button>
                  ))}
                  {g.edges.map((e) => (
                    <p key={e.id}>
                      {name(e.from)} {e.direction} {name(e.to)} {e.label}
                    </p>
                  ))}
                </>
              ) : (
                <>
                  {!chat.length && (
                    <>
                      <h2>想先畫什麼？</h2>
                      <p>說明你的想法，或從範例開始。</p>
                      {samples.map((s) => (
                        <button key={s} onClick={() => Q(s)}>
                          {s}
                        </button>
                      ))}
                    </>
                  )}
                  {chat.map((m, i) => (
                    <div key={i}>
                      <p className={m.role}>{m.text}</p>
                      {m.run && r.undo.some((e) => e.run === m.run) && (
                        <button
                          disabled={lock || !!busy}
                          onClick={() => history(false, m.run)}
                        >
                          撤回這次改圖
                        </button>
                      )}
                    </div>
                  ))}
                  <div ref={end}>{busy}</div>
                </>
              )}
            </div>
            {error && <div role="alert">{error}</div>}
            {data.conflict && (
              <button onClick={() => download(data.conflict.data)}>
                版本衝突，匯出本機草稿
              </button>
            )}
            {data.conflict && (
              <button
                onClick={async () => {
                  if (
                    !confirm(
                      "請先匯出草稿。確定清除本機衝突副本並載入伺服器版本？",
                    )
                  )
                    return;
                  await del(draftKey);
                  if (r.owner) await del(id);
                  await post("release");
                  close();
                }}
              >
                捨棄本機副本並返回
              </button>
            )}
            {!draft && (
              <footer>
                <textarea
                  placeholder="描述你想畫的內容…"
                  disabled={lock || !!busy}
                  value={q}
                  onChange={(e) => Q(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />
                <Voice fill={Q} disabled={lock || !!busy} />
                <select
                  aria-label="模式"
                  value={mode}
                  onChange={(e) => M(e.target.value)}
                >
                  <option value="auto">自動</option>
                  <option value="talk">只討論</option>
                  <option value="edit">改圖</option>
                  {model && <option value="stream">串流新增</option>}
                </select>
                <button onClick={() => P(!scope)}>
                  {scope ? "選取" : "全圖"}
                </button>
                <button
                  className="primary right"
                  disabled={lock}
                  onClick={() => (busy ? r.control.abort() : send())}
                >
                  {busy ? "停止" : "送出 ↑"}
                </button>
              </footer>
            )}
          </aside>
        )}
        <div className="canvas">
          <Excalidraw
            langCode="zh-TW"
            viewModeEnabled={lock}
            excalidrawAPI={(a) => (r.api = a)}
            initialData={{
              elements: data.scene,
              appState: { viewBackgroundColor: data.bg || "#ffffff" },
              files: data.files,
              scrollToContent: true,
            }}
            onChange={onChange}
          />
        </div>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
