// The room package uses Zod 3's single-argument record API. Use the maintained compatibility export.
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    if (
      specifier === "zod" &&
      context.parentURL?.includes("/excalidraw-room-mcp/")
    )
      return next("zod/v3", context);
    return next(specifier, context);
  },
});
await import("./node_modules/excalidraw-room-mcp/dist/index.js");
