const groupCache = new WeakMap();
export function roofSources(parent, includeCorners = true) {
  return [parent, ...(includeCorners ? parent._mpvChildren ?? [] : []), ...(parent._kwmPeekSources ?? [])]
    .filter(source => source === parent || source.active && source.object === parent.object);
}
/** Native boolean union, including center and corners; keep hole topology through PolygonTree.drawShape. */
export function roofUnion(parent, key, {PolygonTree = globalThis.foundry?.data?.PolygonTree,
  unionType = globalThis.ClipperLib?.ClipType?.ctUnion, includeCorners = true} = {}) {
  if (typeof PolygonTree !== "function" || unionType == null) return null;
  const sources = roofSources(parent, includeCorners);
  const shapes = sources.map(source => source[key]).filter(shape => typeof shape?.toClipperPoints === "function");
  if (shapes.length !== sources.length) return null;
  const signature = sources.map(source => source.updateId ?? source[key]?.points?.join(",")).join("|");
  const entries = groupCache.get(parent) ?? new Map(), cached = entries.get(key);
  if (cached?.signature === signature && cached.shapes.length === shapes.length && cached.shapes.every((shape, i) => shape === shapes[i])) return cached.tree;
  try {
    let tree = new PolygonTree();
    for (const shape of shapes) tree = tree.intersectPolygon(shape, {clipType: unionType});
    if (typeof tree?.drawShape !== "function") return null;
    entries.set(key, {signature, shapes, tree}); groupCache.set(parent, entries);
    return tree;
  } catch {return null;}
}
