import React, { useState, useEffect, useRef } from "react";
export function Voice({ fill, disabled }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognizer = useRef(),
    [listening, L] = useState(false),
    [notice, M] = useState("");
  useEffect(() => () => recognizer.current?.abort(), []);
  function start() {
    if (listening) return recognizer.current.stop();
    if (
      !confirm(
        "使用瀏覽器語音辨識？瀏覽器可能將音訊傳送給語音服務。辨識後只填入草稿。",
      )
    )
      return;
    const sr = (recognizer.current = new SR());
    sr.lang = "zh-TW";
    sr.onresult = (e) => fill((old) => old + e.results[0][0].transcript);
    sr.onerror = () => M("無法辨識，請檢查麥克風權限");
    sr.onend = () => L(false);
    sr.start();
    L(true);
    M("");
  }
  return (
    <>
      <button
        title={SR ? "語音輸入" : "瀏覽器不支援語音辨識"}
        disabled={!SR || disabled}
        onClick={start}
      >
        {listening ? "結束錄音" : "語音"}
      </button>
      {notice && <small>{notice}</small>}
    </>
  );
}
export function Timer({ config, exit }) {
  const [work, W] = useState(true),
    [left, L] = useState(config[0] * 60);
  const until = useRef(Date.now() + config[0] * 60000);
  useEffect(() => {
    const id = setInterval(() => {
      const secs = Math.ceil((until.current - Date.now()) / 1000);
      if (secs > 0) return L(secs);
      const span = config[work ? 1 : 0] * 60;
      until.current = Date.now() + span * 1000;
      W(!work);
      L(span);
      window.dispatchEvent(new CustomEvent("mood", { detail: work ? 2 : 1 }));
    }, 500);
    return () => clearInterval(id);
  }, [work]);
  return (
    <div className="timer">
      {work ? "專注" : "休息"} {Math.floor(left / 60)}:
      {String(left % 60).padStart(2, "0")}{" "}
      <button onClick={exit}>離開專注</button>
    </div>
  );
}
export async function* streamPlan(url, body, signal) {
  const response = await fetch("/api/" + url + "/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw Error("無法開始串流");
  let buf = "";
  for await (const part of response.body.pipeThrough(new TextDecoderStream())) {
    const lines = (buf + part).split("\n");
    buf = lines.pop();
    for (const raw of lines) {
      const obj = JSON.parse(raw);
      if (obj.error) throw Error("串流中斷，已保留完成的步驟");
      if (obj.done) return;
      yield obj;
    }
  }
  throw Error("連線中斷");
}
