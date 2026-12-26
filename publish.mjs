import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const [, , repo, ...flags] = process.argv;
if (!/^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9._-]*$/i.test(repo))
  throw Error("Specify owner/repo");
const tasks = JSON.parse(readFileSync("tasks.json", "utf8"));
const run = (cmd, ...args) => execFileSync(cmd, args, { encoding: "utf8" });
console.log(repo, tasks);
if (flags.includes("--create")) {
  let inside = false;
  try {
    inside = run("git", "rev-parse", "--is-inside-work-tree").trim() === "true";
  } catch {}
  if (inside) throw Error("Extract into a clean directory");
  run("git", "init", "-b", "main");
  run(
    "git",
    "add",
    "README.md",
    "PRD.md",
    "SPEC.md",
    "ARCHITECTURE.md",
    "API.md",
    "DATABASE.md",
    "TEST_PLAN.md",
    "TASKS.md",
    "AGENTS.md",
    "diagrams",
    "tasks.json",
    "publish.mjs",
  );
  run("git", "commit", "-m", "Initialize reviewed whiteboard specifications");
  run(
    "gh",
    "repo",
    "create",
    repo,
    "--private",
    "--source=.",
    "--remote=origin",
    "--push",
  );
}
if (flags.includes("--issues")) {
  const existing = new Set(
    JSON.parse(
      run(
        "gh",
        "issue",
        "list",
        "--repo",
        repo,
        "--state",
        "all",
        "--limit",
        "1000",
        "--json",
        "title",
      ),
    ).map((x) => x.title),
  );
  for (const t of tasks) {
    const title = t.slice(0, 160);
    if (existing.has(title)) continue;
    run(
      "gh",
      "issue",
      "create",
      "--repo",
      repo,
      "--title",
      title,
      "--body",
      t + "\nSee SPEC.md and TEST_PLAN.md.",
    );
    existing.add(title);
  }
}
