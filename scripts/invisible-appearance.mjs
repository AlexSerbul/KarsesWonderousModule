/** Repair missed native Invisible filter notifications after prepared/in-memory condition changes.
 * Local to each client: no actor/token writes, custom filters, alpha edits, or detection changes.
 */
export function installInvisibleAppearance() {
  let epoch = 0, pending = null, applied = new WeakMap();
  const actors = new Set(), queued = new Set();
  const statusId = () => globalThis.CONFIG?.specialStatusEffects?.INVISIBLE ?? 'invisible';
  const placeables = () => globalThis.canvas?.tokens?.placeables ?? [];
  const sameActor = (a, b) => a === b || !!a?.uuid && a.uuid === b?.uuid;
  const schedule = () => {
    if (!globalThis.canvas?.ready || pending) return pending;
    const stamp = epoch;
    const task = new Promise(resolve => setTimeout(() => {
      try {
        if (stamp !== epoch || !canvas.ready) return;
        const tokens = new Set(queued); queued.clear();
        for (const token of placeables()) if ([...actors].some(actor => sameActor(actor, token.actor))) tokens.add(token);
        actors.clear();
        for (const token of tokens) {
          if (!placeables().includes(token) || token.destroyed || token.isPreview || !token.mesh || !token.actor) continue;
          const id = statusId();
          // PF2e's token method also respects its rules-based-vision setting. Do not bypass it.
          const active = typeof token.document?.hasStatusEffect === 'function' ? !!token.document.hasStatusEffect(id)
            : !!token.actor.hasCondition?.(id) || !!token.actor.statuses?.has?.(id);
          const previous = applied.get(token);
          if (previous?.active === active && previous.mesh === token.mesh) continue;
          if (typeof token._onApplyStatusEffect !== 'function') continue;
          token._onApplyStatusEffect(id, active);
          applied.set(token, {active, mesh: token.mesh});
        }
      } catch (error) {console.warn('multi-point-token-vision | Invisible appearance refresh failed', error);}
      finally {if (pending === task) pending = null; resolve();}
    }, 0));
    pending = task; return task;
  };
  const actorChanged = actor => {
    if (!canvas?.ready || !actor) return;
    actors.add(actor); return schedule();
  };
  const owner = value => value?.actor ?? (value?.parent?.documentName === 'Actor' ? value.parent : null);
  Hooks.on('updateActor', actorChanged);
  for (const name of ['createItem', 'updateItem', 'deleteItem']) Hooks.on(name, item => actorChanged(owner(item)));
  for (const name of ['createActiveEffect', 'updateActiveEffect', 'deleteActiveEffect']) Hooks.on(name, effect => actorChanged(owner(effect)));
  Hooks.on('updateToken', (document, change) => {
    if (['delta', 'actorData', 'actorId', 'actorLink'].some(key => Object.hasOwn(change, key))) return actorChanged(document.actor);
  });
  const all = () => {for (const token of placeables()) queued.add(token); return schedule();};
  Hooks.on('updateWorldTime', all);
  Hooks.on('canvasReady', all);
  Hooks.on('drawToken', token => {queued.add(token); return schedule();});
  Hooks.on('applyTokenStatusEffect', (token, id, active) => {
    if (id === statusId() && token.mesh) applied.set(token, {active: !!active, mesh: token.mesh});
  });
  Hooks.on('updateSetting', setting => {
    if (setting.key?.startsWith('pf2e.') && /vision/i.test(setting.key)) {applied = new WeakMap(); return all();}
  });
  Hooks.on('canvasTearDown', () => {epoch++; pending = null; actors.clear(); queued.clear(); applied = new WeakMap();});
  return {idle: () => pending ?? Promise.resolve()};
}
