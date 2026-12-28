import React, { useRef, useState } from "react";
import "./landing.css";
const paths = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  play: "M8 5v14l11-7Z",
  magic: "M10 4Q9 12 2 13q7 1 8 9 2-8 9-9-7-1-9-9ZM19 1v6m-3-3h6",
  flow: "M8 3h8v5H8zM3 16h7v5H3zm11 0h7v5h-7zM12 8v4m-6 4v-4h12v4",
  mind: "M14 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm-5-2L5 6m0 12 4-4m5-2h6M3 3h3v3H3zm0 14h3v3H3zm16-7h3v4h-3z",
  stack: "M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
  people:
    "M12 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM1 21v-2a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v2m1-17q7 4 0 8m2 3q5 1 4 6",
  export: "M12 2v13m-5-5 5 5 5-5M3 15v6h18v-6",
  pen: "M3 21l5-1L21 7l-4-4L4 16Zm11-15 4 4M4 16l4 4",
  close: "M5 5l14 14M19 5 5 19",
  menu: "M3 6h18M3 12h18M3 18h18",
  replay: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
};
function Icon({ name, size = 20 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill={name === "play" ? "currentColor" : "none"}
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
const examples = [
  ["flow", "流程圖", "幫我畫出咖啡店的點餐流程"],
  ["mind", "心智圖", "整理週末旅行要準備的事"],
  ["stack", "架構圖", "畫出網站前端、API 和資料庫的關係"],
];
const colors = ["#b4efda", "#ffe594", "#ffd0ba", "#d9d0ff"];
function Box({ x, y, label, tint, w = 149, turn = 0 }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <path
        transform={`translate(${-w / 2} -30)`}
        d={`M14 1 Q${w / 2} -2 ${w - 12} 0 Q${w + 1} 0 ${w} 13L${w - 1} 48Q${w} 60 ${w - 12} 60Q${w / 2} 62 12 59Q-1 59 0 46L1 13Q0 0 14 1Z`}
        fill={colors[tint]}
      />
      <text y="7">{label}</text>
    </g>
  );
}
function Drawing({ index }) {
  return (
    <svg
      className="ink-diagram"
      viewBox="0 0 600 360"
      role="img"
      aria-label={examples[index][2]}
      fill="none"
      stroke="#272538"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <marker
          id="ink-tip"
          markerWidth="8"
          markerHeight="8"
          refX="7"
          refY="4"
          orient="auto"
        >
          <path d="M1 1 7 4 1 7" strokeWidth="1.2" />
        </marker>
      </defs>
      {index === 0 ? (
        <>
          <g className="ink-step">
            <Box x={300} y={54} label="顧客點餐" tint={0} w={164} turn={-1} />
            <g transform="translate(104 52) rotate(-12)" strokeWidth="3">
              <path d="M-29 2Q-2 9 31 3L26 40 19 57H-15L-24 45Z" fill="#fff" />
              <path d="M30 10C60 1 54 39 28 36" />
              <ellipse cy="3" rx="30" ry="6" fill="#b57b55" />
              <path d="M-13-9q-8-7 0-16M3-11q-9-9 1-19M-35 61q33 7 68 1" />
              <path
                d="M0 42C-28 23-2 16 1 28 12 14 24 29 0 42Z"
                fill="#ff997b"
              />
            </g>
            <path
              d="M149 84q21 2 43-18m-13 0 14-2-2 13"
              strokeDasharray="5 6"
              strokeWidth="2"
            />
          </g>
          <g className="ink-step">
            <path markerEnd="url(#ink-tip)" d="M300 89q-1 16 0 33" />
            <path
              d="M300 127Q343 154 385 180L301 234 214 181Z"
              fill={colors[1]}
            />
            <text x="303" y="187">
              內用？
            </text>
          </g>
          <g className="ink-step">
            {[
              "M208 181Q145 179 140 183Q136 188 137 269",
              "M391 181Q456 178 462 182Q466 188 463 269",
            ].map((d) => (
              <path key={d} d={d} markerEnd="url(#ink-tip)" />
            ))}
            <text x="113" y="235">
              是
            </text>
            <text x="488" y="235">
              否
            </text>
          </g>
          <g className="ink-step">
            <Box x={137} y={305} label="送到座位" tint={2} turn={-1.5} />
            <Box x={463} y={305} label="外帶取餐" tint={3} turn={1.3} />
          </g>
        </>
      ) : index === 1 ? (
        <>
          <g className="ink-step">
            <Box x={300} y={180} label="週末旅行" tint={1} turn={-2} />
          </g>
          {["交通", "住宿", "景點", "行李"].map((label, i) => {
            const x = i % 2 ? 484 : 116,
              y = i < 2 ? 69 : 293;
            return (
              <g className="ink-step" key={label}>
                <path
                  d={`M${i % 2 ? 376 : 224} 181 Q${x} 181 ${x} ${y + (i < 2 ? 33 : -33)}`}
                />
                <Box
                  {...{ x, y, label }}
                  tint={[3, 0, 2, 3][i]}
                  turn={i % 2 ? 2 : -2}
                />
              </g>
            );
          })}
        </>
      ) : (
        <>
          {["前端網頁", "API 服務", "資料庫"].map((label, i) => (
            <g className="ink-step" key={label}>
              {i > 0 && (
                <path
                  d={`M300 ${88 + (i - 1) * 125}v53`}
                  markerEnd="url(#ink-tip)"
                />
              )}
              <Box
                x={300}
                y={55 + i * 125}
                label={label}
                tint={[3, 0, 1][i]}
                w={192}
                turn={i - 1}
              />
            </g>
          ))}
        </>
      )}
      <g
        className="ink-step"
        transform={index === 1 ? "translate(369 205)" : "translate(385 66)"}
      >
        <path
          d="M0 0 10 33 16 20 31 15Z"
          fill="#6c53ee"
          stroke="white"
          strokeWidth="2"
        />
        <rect
          x="20"
          y="24"
          width="90"
          height="34"
          rx="16"
          fill="#6854e8"
          stroke="none"
        />
        <text x="65" y="47" style={{ fontSize: 17, fill: "white" }}>
          墨流 AI
        </text>
      </g>
    </svg>
  );
}
const features = [
  [
    "magic",
    "對話生成圖表",
    "用中文描述步驟或分支，把文字轉成可以逐一編輯的節點。",
  ],
  [
    "pen",
    "手繪轉成圖形",
    "用滑鼠或手指畫下草稿，確認辨識結果後，轉成整齊的流程圖。",
  ],
  [
    "people",
    "一起編輯白板",
    "邀請夥伴加入同一張白板，同步修改、回看版本，或建立自己的分支。",
  ],
  [
    "export",
    "匯出與交付",
    "下載 PNG、SVG 或 PDF，也能把規格、任務與測試計畫打包成 ZIP。",
  ],
];
const faq = [
  [
    "開始使用需要 API 金鑰嗎？",
    "不用。註冊後即可用本機規則畫圖。若要使用 AI 補完或模型審查，需由服務管理者另外設定模型。",
  ],
  [
    "白板會存在哪裡？",
    "白板會儲存在目前服務的資料庫，瀏覽器也會保留本機草稿。重要資料建議定期匯出備份。",
  ],
  [
    "可以和其他人一起畫嗎？",
    "可以。在工作室開啟「協作」，輸入同一服務上已註冊的帳號，就能邀請對方共同編輯。",
  ],
];
function Brand() {
  return (
    <a href="#top" className="ink-brand">
      <img
        src={import.meta.env.BASE_URL + "ink.svg"}
        width="38"
        height="38"
        alt=""
      />
      墨流
    </a>
  );
}
export default function Landing({ authenticate }) {
  const repo = "https://github.com/jaylooloomi/whiteboard-agent";
  const guide = repo + "#本機啟動";
  const [index, setIndex] = useState(0),
    [run, rerun] = useState(0),
    [register, mode] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [menu, toggle] = useState(false);
  const dialog = useRef(),
    demo = useRef();
  function account(signup) {
    toggle(false);
    mode(signup);
    fail("");
    dialog.current.showModal();
    dialog.current.querySelector("input").focus();
  }
  function replay(i = index) {
    setIndex(i);
    rerun((n) => n + 1);
  }
  return (
    <main className="ink" id="top">
      <div className="ink-bar">
        <div className="ink-wrap">
          <Brand />
          <div
            className={"ink-links" + (menu ? " open" : "")}
            onClick={() => toggle(false)}
          >
            <a href="#features">功能特色</a>
            <a href="#examples">圖表示範</a>
            <a href="#questions">常見問題</a>
          </div>
          {authenticate ? (
            <>
              {" "}
              <button className="ink-plain" onClick={() => account(false)}>
                登入
              </button>
              <button className="ink-btn" onClick={() => account(true)}>
                免費開始 <Icon name="arrow" size={17} />
              </button>
            </>
          ) : (
            <>
              <a className="ink-source" href={repo}>
                GitHub
              </a>
              <a className="ink-btn" href={guide}>
                安裝指南 <Icon name="arrow" size={17} />
              </a>
            </>
          )}
          <button
            className="ink-menu"
            aria-label="選單"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            <Icon name={menu ? "close" : "menu"} />
          </button>
        </div>
      </div>
      <div className="ink-wrap ink-hero">
        <div className="ink-copy">
          <div className="ink-kicker">
            <Icon name="magic" /> 對話式 AI 白板
          </div>
          <h1>
            把想法，
            <br />
            <span>
              畫成一張圖
              <svg
                viewBox="0 0 320 20"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M5 15Q146 -1 311 10L279 13Q175 7 16 19Z"
                  fill="#ffcf55"
                />
              </svg>
            </span>
            。
          </h1>
          <p>
            用一句話畫出流程圖、心智圖和系統架構圖。
            <br className="ink-wide" />
            在同一張白板上，和夥伴一起編輯、推演與分享。
          </p>
          <div className="ink-actions">
            {authenticate ? (
              <button className="ink-btn" onClick={() => account(true)}>
                開始畫圖 <Icon name="arrow" />
              </button>
            ) : (
              <a className="ink-btn" href={guide}>
                免費在本機使用 <Icon name="arrow" />
              </a>
            )}
            <button
              className="ink-watch"
              onClick={() => {
                demo.current.scrollIntoView({ block: "nearest" });
                replay((index + 1) % 3);
              }}
            >
              <Icon name="play" size={17} />
              看下一個示範
            </button>
          </div>
        </div>
        <div className="ink-demo" id="examples" ref={demo}>
          <svg className="ink-rays" viewBox="0 0 70 75" aria-hidden="true">
            <path
              d="M8 43 22 8M25 53 58 23M34 69 63 63"
              fill="none"
              stroke="#6854e8"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </svg>
          <div className="ink-window">
            <div className="ink-tools">
              {examples.map(([name, label], i) => (
                <button
                  key={name}
                  aria-pressed={index === i}
                  onClick={() => replay(i)}
                >
                  <Icon name={name} size={17} />
                  {label}
                </button>
              ))}
              <button aria-label="重新播放" onClick={() => replay()}>
                <Icon name="replay" size={18} />
              </button>
            </div>
            <Drawing key={run} index={index} />
            <div className="ink-prompt" aria-live="polite">
              <Icon name="magic" />
              {examples[index][2]}
              <button aria-label="播放此範例" onClick={() => replay()}>
                <Icon name="arrow" size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>
      <section id="features" className="ink-features">
        <div className="ink-wrap">
          {features.map(([name, title, body], i) => (
            <article key={title}>
              <div style={{ background: colors[[3, 1, 0, 2][i]] }}>
                <Icon name={name} size={25} />
              </div>
              <h2>{title}</h2>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="questions" className="ink-wrap ink-faq">
        <h2>常見問題</h2>
        <div>
          {!authenticate && (
            <details>
              <summary>如何開始使用完整白板？</summary>
              <p>
                這裡提供互動圖表示範。請依照{" "}
                <a href={guide}>
                  <u>安裝指南</u>
                </a>{" "}
                在自己的電腦啟動墨流，再註冊帳號、建立白板。此展示頁不會收集帳號或密碼。
              </p>
            </details>
          )}
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <div className="ink-bottom ink-wrap">
        <Brand />
        <a href="#top">回到頂端 ↑</a>
      </div>
      {authenticate && (
        <dialog
          ref={dialog}
          aria-labelledby="ink-auth"
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              wait(true);
              fail("");
              try {
                await authenticate({
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                  register,
                });
              } catch (err) {
                fail(
                  err.status === 409 ? "帳號已存在，請改用登入。" : err.message,
                );
              } finally {
                wait(false);
              }
            }}
          >
            <button
              className="ink-close"
              type="button"
              aria-label="關閉"
              disabled={busy}
              onClick={() => dialog.current.close()}
            >
              <Icon name="close" />
            </button>
            <img src={import.meta.env.BASE_URL + "ink.svg"} width="42" alt="" />
            <h2 id="ink-auth">{register ? "建立墨流帳號" : "登入墨流"}</h2>
            <label>
              帳號
              <input
                required
                name="name"
                autoComplete="username"
                maxLength={60}
                placeholder="輸入帳號"
              />
            </label>
            <label>
              密碼
              <input
                name="password"
                required
                type="password"
                minLength={8}
                autoComplete={register ? "new-password" : "current-password"}
                placeholder="至少 8 碼"
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="ink-btn" disabled={busy}>
              {busy ? "處理中…" : register ? "註冊" : "登入"}
            </button>
            <button
              className="ink-switch"
              type="button"
              disabled={busy}
              onClick={() => {
                mode(!register);
                fail("");
              }}
            >
              {register ? "已有帳號？前往登入" : "還沒有帳號？免費註冊"}
            </button>
          </form>
        </dialog>
      )}
    </main>
  );
}
