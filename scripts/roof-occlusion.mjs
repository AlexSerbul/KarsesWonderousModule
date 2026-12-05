import {roofUnion, roofSources} from "./roof-union.mjs";
/** Extend only native vision-occlusion polygon draws, retaining its color, elevation and tile rules. */
export function cornerOcclusion(original, {enabled, parents, stats = {matches: 0, additionalShapes: 0}}) {
  return function (...args) {
    const graphics = this.tokens;
    if (!graphics) return original.apply(this, args);
    const cornersEnabled = enabled();
    const shapes = new Map(), unions = new Map(), groups = new Map();
    for (const parent of parents()) {
      if (!parent?.active || parent.object?.vision !== parent || parent.object?.isPreview) continue;
      for (const key of ["los", "shape", "fov"]) {
        const shape = parent[key];
        if (!shape) continue;
        const children = roofSources(parent, cornersEnabled).slice(1)
          .map(child => child[key]).filter(Boolean);
        if (!children.length) continue;
        shapes.set(shape, children);
        // Native masks often draw only one of these polygons. Do not run three
        // Clipper unions for every moving source before knowing what is used.
        const group = {parent, key};groups.set(shape, group);
        if (shape.points) groups.set(shape.points, group);
        if (shape.points) shapes.set(shape.points, children.map(child => child.points).filter(Boolean));
      }
    }
    if (!shapes.size) return original.apply(this, args);
    const restored = [];
    let nested = false;
    try {
      // v13 LegacyGraphics and v14 Graphics use different native polygon entry points.
      for (const method of ["drawShape", "drawPolygon", "poly"]) {
        const draw = graphics[method];
        if (typeof draw !== "function") continue;
        const descriptor = Object.getOwnPropertyDescriptor(graphics, method);
        if (descriptor && !descriptor.configurable) continue;
        Object.defineProperty(graphics, method, {configurable: true, writable: true, value: function (shape, ...rest) {
          if (nested || !shapes.has(shape)) return draw.call(this, shape, ...rest);
          nested = true;
          try {
            const group = groups.get(shape);
            if (!unions.has(group)) {
              unions.set(group, roofUnion(group.parent, group.key, {includeCorners: cornersEnabled}));
              stats.unionRequests = (stats.unionRequests ?? 0) + 1;
            }
            if (unions.get(group)) {
              unions.get(group).drawShape(this); stats.matches++; stats.mergedGroups = (stats.mergedGroups ?? 0) + 1;
              return this;
            }
            const result = draw.call(this, shape, ...rest);
            stats.matches++;
            for (const child of shapes.get(shape)) {draw.call(this, child, ...rest); stats.additionalShapes++;}
            return result;
          } finally {nested = false;}
        }});
        restored.push([method, descriptor]);
      }
      return original.apply(this, args);
    } finally {
      for (const [method, descriptor] of restored.reverse()) {
        if (descriptor) Object.defineProperty(graphics, method, descriptor);
        else delete graphics[method];
      }
    }
  };
}

export function installCornerOcclusion({enabled, parents}) {
  const prototype = globalThis.foundry?.canvas?.layers?.CanvasOcclusionMask?.prototype;
  if (typeof prototype?._updateOcclusionMask !== "function") return false;
  const stats = {matches: 0, additionalShapes: 0};
  const adapt = original => cornerOcclusion(original, {enabled, parents, stats});
  if (globalThis.libWrapper?.register) {
    libWrapper.register("multi-point-token-vision", "foundry.canvas.layers.CanvasOcclusionMask.prototype._updateOcclusionMask",
      function (wrapped, ...args) {return adapt(wrapped).apply(this, args);}, "WRAPPER");
  } else prototype._updateOcclusionMask = adapt(prototype._updateOcclusionMask);
  const api = game.modules.get("multi-point-token-vision")?.api;
  if (api) api.roofOcclusionStats = () => ({...stats});
  return true;
}
