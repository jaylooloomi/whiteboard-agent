import { readFileSync } from "node:fs";

export default {
  base: "/whiteboard-agent/",
  publicDir: false,
  build: { outDir: "dist-pages" },
  plugins: [
    {
      name: "static-landing",
      transformIndexHtml: {
        order: "pre",
        handler: (html) =>
          html
            .replace("/main.jsx", "/pages.jsx")
            .replace("/ink.svg", "/whiteboard-agent/ink.svg"),
      },
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "ink.svg",
          source: readFileSync("public/ink.svg"),
        });
        this.emitFile({ type: "asset", fileName: ".nojekyll", source: "" });
      },
    },
  ],
};
