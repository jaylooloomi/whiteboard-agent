// Three-way merge at element granularity. Never guess between conflicting changes.
export function mergeScenes(base, mine, theirs) {
  const map = (s) => new Map(s.map((e) => [e.id, e]));
  const a = map(base),
    b = map(mine),
    c = map(theirs);
  const same = (x, y) =>
    x === y ||
    (x && y && x.versionNonce === y.versionNonce && x.version === y.version);
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    if (same(a.get(id), b.get(id))) continue;
    if (!same(a.get(id), c.get(id)) && !same(b.get(id), c.get(id))) return null;
    if (b.has(id)) c.set(id, b.get(id));
    else c.delete(id);
  }
  return [...c.values()];
}
export function mergeBoard(base, mine, theirs) {
  const scene = mergeScenes(base.scene, mine.scene, theirs.scene);
  if (!scene) return null;
  const out = { scene, files: { ...theirs.files, ...mine.files } };
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const k of ["bg", "marks", "memory", "title"]) {
    if (eq(mine[k], base[k])) out[k] = theirs[k];
    else if (eq(theirs[k], base[k]) || eq(theirs[k], mine[k])) out[k] = mine[k];
    else return null;
  }
  if (
    !eq(base.chat, mine.chat.slice(0, base.chat.length)) ||
    !eq(base.chat, theirs.chat.slice(0, base.chat.length))
  )
    return null;
  out.chat = [...theirs.chat, ...mine.chat.slice(base.chat.length)];
  return out;
}
