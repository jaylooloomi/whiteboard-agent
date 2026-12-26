// Test process only. All fetch calls remain in memory.
let saved;
globalThis.fetch = async (url, options = {}) => {
  if (!String(url).includes("firestore.googleapis.com"))
    throw Error("unexpected service");
  if (options.method === "PATCH")
    saved = {
      ...JSON.parse(options.body),
      updateTime: new Date().toISOString(),
    };
  return Response.json(saved || {}, { status: saved ? 200 : 404 });
};
