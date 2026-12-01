import {MODULE_ID as ID} from './settings.mjs';
import {dimensions3D} from './geometry-3d.mjs';
import {geometry3D, threeDEnabled} from './vision-3d.mjs';
export function geometryFields(token) {
  const custom = token.getFlag?.(ID, 'dimensions3D') ?? {};
  return `<fieldset class="kwm-dimensions"><legend>3D creature dimensions</legend><p>GM overrides in feet. Blank or 0 uses the creature-size default. Width and length are axis-aligned; artwork rotation has no effect. Eye height defaults to 90%.</p>${[['width', 'Width (ft)'], ['length', 'Length (ft)'], ['height', 'Height (ft)'], ['eyePercent', 'Eye height (%)']].map(([key, label]) => `<div class="form-group"><label>${label}</label><input type="number" min="0" ${key === 'eyePercent' ? 'max="100"' : ''} step="any" name="flags.${ID}.dimensions3D.${key}" value="${Number.isFinite(Number(custom[key])) ? Number(custom[key]) : ''}"></div>`).join('')}</fieldset>`;
}
export function installGeometryControls() {
  const render = (app, html) => {
    if (!game.user.isGM) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector('.kwm-dimensions')) return;
    const token = app.token ?? app.document; if (!token) return;
    const field = root.querySelector('[name="elevation"]')?.closest('.form-group') ?? root.querySelector('[name="width"]')?.closest('.form-group');
    field?.insertAdjacentHTML('afterend', geometryFields(token));
  };
  Hooks.on('renderTokenConfig', render); Hooks.on('renderPrototypeTokenConfig', render);
  Hooks.on('updateToken', (_token, change) => {
    if (threeDEnabled() && (change.flags?.[ID]?.dimensions3D || Object.keys(change).some(key => key.startsWith(`flags.${ID}.dimensions3D`))))
      canvas.perception?.update({initializeVision: true});
  });
  Hooks.on('updateActor', (_actor, change) => {
    if (threeDEnabled() && (change.system?.traits?.size || Object.hasOwn(change, 'system.traits.size.value') || change.flags?.[ID]?.dimensions3D))
      canvas.perception?.update({initializeVision: true});
  });
  game.modules.get(ID).api = {...game.modules.get(ID).api, creatureDimensions: token => dimensions3D(token, geometry3D.scale(), canvas.grid.size)};
}
