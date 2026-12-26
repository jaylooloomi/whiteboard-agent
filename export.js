import publish from "./publish.mjs?raw";
import {
  exportToBlob,
  exportToSvg,
  serializeAsJSON,
} from "@excalidraw/excalidraw";
import { documents } from "./studio.js";
export function download(file, name) {
  const anchor = document.createElement("a");
  anchor.download = name;
  anchor.href = URL.createObjectURL(file);
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
}
export async function deliver(format, r) {
  const { scene: elements, files, title, memory } = r;
  if (!elements.length) throw Error("請先畫出流程");
  const appState = {
    exportBackground: true,
    viewBackgroundColor: r.bg || "#ffffff",
    exportWithDarkMode: false,
  };
  const input = { elements, files, appState };
  const svg = async () =>
    new XMLSerializer().serializeToString(await exportToSvg(input));
  if (format === "SVG")
    return download(
      new Blob([await svg()], { type: "image/svg+xml" }),
      title + ".svg",
    );
  if (format === "PNG")
    return download(
      await exportToBlob({ ...input, mimeType: "image/png" }),
      title + ".png",
    );
  if (format === "PDF") {
    const { jsPDF } = await import("jspdf");
    const png = await exportToBlob({ ...input, mimeType: "image/png" });
    const img = await createImageBitmap(png);
    const pdf = new jsPDF({
      orientation: img.width > img.height ? "landscape" : "portrait",
      unit: "mm",
      format: "a4",
    });
    const w = pdf.internal.pageSize.width,
      h = pdf.internal.pageSize.height,
      k = Math.min((w - 20) / img.width, (h - 20) / img.height);
    pdf.addImage(
      new Uint8Array(await png.arrayBuffer()),
      "PNG",
      (w - img.width * k) / 2,
      (h - img.height * k) / 2,
      img.width * k,
      img.height * k,
    );
    img.close();
    pdf.save(title + ".pdf");
    return;
  }
  const docs = documents(elements, title, memory);
  if (format === "SPEC")
    return download(
      new Blob([docs["SPEC.md"]], { type: "text/markdown" }),
      "SPEC.md",
    );
  const { default: Zip } = await import("jszip"),
    zip = new Zip();
  for (const [name, content] of Object.entries(docs)) zip.file(name, content);
  zip.file(
    "diagrams/architecture.excalidraw",
    serializeAsJSON(elements, appState, files, "local"),
  );
  zip.file("diagrams/user-flow.svg", await svg());
  zip.file("publish.mjs", publish);
  zip.file(
    "README.md",
    docs["README.md"] +
      "\n\n先審閱 tasks.json，使用 gh auth login 登入後執行 node publish.mjs owner/repo 預覽。加 --create 建立私人庫並推送，加 --issues 建立未重複的 Issues。執行 codex 讓開發助手依 AGENTS.md 和 SPEC.md 逐項實作。",
  );
  download(await zip.generateAsync({ type: "blob" }), title + ".zip");
}
