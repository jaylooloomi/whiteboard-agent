import { download } from "./export";
export async function recordFlow(nodes, path, edges, name, speed) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)
    throw Error("這個瀏覽器無法錄製流程");
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  const left = Math.min(...nodes.map((n) => n.x)),
    top = Math.min(...nodes.map((n) => n.y));
  const w = Math.max(...nodes.map((n) => n.x + n.width)) - left,
    h = Math.max(...nodes.map((n) => n.y + n.height)) - top;
  const k = Math.min(1140 / Math.max(w, 1), 540 / Math.max(h, 1));
  const centers = new Map(
    nodes.map((n) => [
      n.id,
      [
        640 + (n.x - left + n.width / 2 - w / 2) * k,
        395 + (n.y - top + n.height / 2 - h / 2) * k,
      ],
    ]),
  );
  function render(i, t) {
    ctx.fillStyle = "#f3faf7";
    ctx.fillRect(0, 0, 1280, 720);
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "#12463d";
    ctx.fillText(
      i + 1 + " / " + path.length + "     " + name(path[i]),
      50,
      60,
      1170,
    );
    ctx.lineWidth = 4;
    for (const e of edges) {
      const a = centers.get(e.from),
        b = centers.get(e.to);
      if (!a || !b) continue;
      ctx.strokeStyle = "#94bab0";
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    }
    for (const n of nodes) {
      const [x, y] = centers.get(n.id);
      ctx.fillStyle =
        n.id === path[i]
          ? "#efb557"
          : path.slice(0, i).includes(n.id)
            ? "#186956"
            : "#d4eae4";
      const width = Math.max(60, n.width * k),
        height = Math.max(36, n.height * k);
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y - height / 2, width, height, 14);
      ctx.fill();
      ctx.fillStyle =
        n.id !== path[i] && path.slice(0, i).includes(n.id)
          ? "white"
          : "#173c39";
      ctx.font = "22px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(name(n.id), x, y + 7, width - 12);
    }
    if (path[i + 1]) {
      const a = centers.get(path[i]),
        b = centers.get(path[i + 1]);
      ctx.fillStyle = "#ff722e";
      ctx.beginPath();
      ctx.arc(
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        10,
        0,
        2 * Math.PI,
      );
      ctx.fill();
    }
  }
  if (!path.length || path.some((p) => !centers.has(p)))
    throw Error("先選擇有效的測試路徑");
  render(0, 0);
  const stream = canvas.captureStream(24);
  try {
    const rec = new MediaRecorder(stream),
      chunks = [];
    const done = new Promise((resolve, reject) => {
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = resolve;
      rec.onerror = reject;
    });
    rec.start();
    for (let i = 0; i < path.length; i++) {
      const start = performance.now(),
        duration = 1200 / speed;
      while (performance.now() - start < duration) {
        render(i, Math.min(1, (performance.now() - start) / duration));
        await new Promise((r) => requestAnimationFrame(r));
      }
    }
    rec.stop();
    await done;
    download(
      new Blob(chunks, { type: rec.mimeType }),
      "flow." + (rec.mimeType.includes("mp4") ? "mp4" : "webm"),
    );
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
