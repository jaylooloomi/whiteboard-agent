import { randomUUID } from "node:crypto";
export function workspace(app, db) {
  const sql = (s) => db.prepare(s);
  db.exec(`CREATE TABLE IF NOT EXISTS history(board TEXT,rev INTEGER,stamp INTEGER,title TEXT,data TEXT,PRIMARY KEY(board,rev));
 CREATE TABLE IF NOT EXISTS members(board TEXT,user TEXT,PRIMARY KEY(board,user));
 CREATE TABLE IF NOT EXISTS leases(board TEXT,user TEXT,tab TEXT,expires INTEGER,PRIMARY KEY(board,user));`);
  const listeners = new Map();
  const member = (id, user) =>
    sql("SELECT 1 FROM members WHERE board=? AND user=?").get(id, user);
  const allowed = (b, user) => b && (b.user === user || member(b.id, user));
  app.get("/api/live/:id", (req, res) => {
    const { id } = req.params;
    const b = sql("select id,user,rev from boards where id=?").get(id);
    if (!allowed(b, req.user)) return res.sendStatus(404);
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    });
    const send = (rev) =>
      res.write("data: " + JSON.stringify({ rev }) + "\n\n");
    send(b.rev);
    const clients = listeners.get(id) || new Set();
    listeners.set(id, clients);
    const client = { user: req.user, send, close: () => res.end() };
    clients.add(client);
    const tick = setInterval(() => {
      if (
        !sql("select 1 from sessions where token=? and expires>?").get(
          req.token,
          Date.now(),
        )
      )
        return res.end();
      res.write(": keep-alive\n\n");
    }, 15000);
    res.on("close", () => {
      clearInterval(tick);
      clients.delete(client);
      if (!clients.size) listeners.delete(id);
    });
  });
  app.use("/api/b/:id", (req, res, next) => {
    const b = (req.board = sql("select * from boards where id=?").get(
      req.params.id,
    ));
    if (!allowed(b, req.user)) return res.sendStatus(404);
    const owner = b.user === req.user;
    if (req.method === "GET") {
      if (req.path === "/versions")
        return res.json(
          sql(
            "select rev,title,stamp from history where board=? order by rev desc limit 100",
          ).all(b.id),
        );
      if (req.path === "/members")
        return owner
          ? res.json(sql("select user from members where board=?").all(b.id))
          : res.sendStatus(403);
      if (req.path.startsWith("/version/")) {
        const row = sql("select * from history where board=? and rev=?").get(
          b.id,
          Number(req.path.split("/").pop()),
        );
        return row
          ? res.json({
              ...JSON.parse(row.data),
              title: row.title,
              rev: row.rev,
            })
          : res.sendStatus(404);
      }
      return res.json({
        ...JSON.parse(b.data),
        title: b.title,
        rev: b.rev,
        owner,
        roomEnabled: process.env.ENABLE_ROOM === "1",
      });
    }
    const { tab } = req.body;
    const lease = sql("select * from leases where board=? and user=?").get(
      b.id,
      req.user,
    );
    if (
      !tab ||
      typeof tab !== "string" ||
      (lease && lease.tab !== tab && lease.expires > Date.now())
    )
      return res.sendStatus(423);
    sql("insert or replace into leases values(?,?,?,?)").run(
      b.id,
      req.user,
      tab,
      Date.now() + 15000,
    );
    next();
  });
  app.post("/api/b/:id/release", (req, res) => {
    sql("delete from leases where board=? and user=? and tab=?").run(
      req.board.id,
      req.user,
      req.body.tab,
    );
    res.json({});
  });
  app.post("/api/b/:id/share", (req, res) => {
    const { user, remove } = req.body,
      b = req.board;
    if (req.user !== b.user) return res.sendStatus(403);
    if (
      typeof user !== "string" ||
      user === req.user ||
      !sql("select 1 from users where name=?").get(user)
    )
      return res.sendStatus(404);
    if (remove) {
      sql("delete from members where board=? and user=?").run(b.id, user);
      for (const c of listeners.get(b.id) || []) if (c.user === user) c.close();
    } else sql("insert or ignore into members values(?,?)").run(b.id, user);
    res.json({});
  });
  app.post("/api/b/:id/fork", (req, res) => {
    const b = req.board,
      source =
        req.body.version === b.rev
          ? b
          : sql("select * from history where board=? and rev=?").get(
              b.id,
              req.body.version,
            );
    if (!source) return res.sendStatus(404);
    const id = randomUUID();
    sql("insert into boards values(?,?,?,0,?,?,null,0)").run(
      id,
      req.user,
      source.title + " · 分支 v" + source.rev,
      source.data,
      Date.now(),
    );
    res.json({ id });
  });
  return {
    save(b) {
      sql("insert or ignore into history values(?,?,?,?,?)").run(
        b.id,
        b.rev,
        b.updated,
        b.title,
        b.data,
      );
      sql("delete from history where board=? and rev<=?").run(
        b.id,
        b.rev - 100,
      );
    },
    notify(b) {
      for (const c of listeners.get(b.id) || []) c.send(b.rev + 1);
    },
  };
}
