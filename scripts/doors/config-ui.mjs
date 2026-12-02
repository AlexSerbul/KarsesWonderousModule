import {MODULE_ID as ID} from '../settings.mjs';
import {nativeLevelDC, lockPreset, LOCK_IDS, itemIdentities} from './rules.mjs';
import {generatedKey} from './keys.mjs';
import {escapeHTML as escape} from '../stealth-ui.mjs';
import {hazardPreset} from './traps.mjs';
const field = (key, label, value, nullable = false) => `<div class="form-group"><label>${label}</label><input data-door-field="${key}" type="number" min="${['complexity','disableComplexity'].includes(key) ? 1 : 0}" max="${['complexity','progress','disableComplexity','disableProgress'].includes(key) ? 1000 : 100}" placeholder="${nullable ? 'Blank: use default / ignore' : 'Mixed — unchanged'}" value="${value ?? ''}"></div>`;
const common = (configs, key) => configs.every(c => JSON.stringify(c[key]) === JSON.stringify(configs[0][key])) ? configs[0][key] : null;
export async function keyDialog() {
  const seed = generatedKey();
  return foundry.applications.api.DialogV2.wait({window: {title: 'Generate door key'}, content: `<div class="form-group"><label>Name</label><input name="keyName" value="${escape(seed.name)}"></div><div class="form-group"><label>Description</label><textarea name="keyDescription">${escape(seed.description)}</textarea></div><div class="form-group"><label>Image</label><input name="keyImage" value="${escape(seed.img)}"><button type="button" data-key-image>Browse</button></div>`,
    buttons: [{action: 'create', label: 'Create and assign key', default: true, callback: (_event, _button, dialog) => ({name: dialog.element.querySelector('[name="keyName"]').value,
      description: dialog.element.querySelector('[name="keyDescription"]').value, img: dialog.element.querySelector('[name="keyImage"]').value})}, {action: 'cancel', label: 'Cancel'}],
    render: (_event, dialog) => dialog.element.querySelector('[data-key-image]').addEventListener('click', () => {
      const Picker = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
      new Picker({type: 'image', current: seed.img, callback: path => {dialog.element.querySelector('[name="keyImage"]').value = path;}}).browse();
    }), close: () => null});
}
export function installDoorConfiguration(request) {
  const render = async (app, html, _context, options = {}) => {
    if (!game.user.isGM || !game.settings.get(ID, 'doorsEnabled')) return;
    const root = html?.nodeType===1?html:html?.[0], primary = app.document;
    if (!root || !primary?.door || root.querySelector('.kwm-doors-config')) return;
    const supplied = options.walls ?? app.options?.walls;
    const selected = (supplied ?? canvas.walls.controlled?.map(w => w.document) ?? []).filter(w => w.door && w.parent.id === primary.parent.id);
    const walls = selected.some(w => w.id === primary.id) ? [...new Map([primary, ...selected].map(w => [w.id, w])).values()] : [primary];
    const result = await request({op: 'config', walls: walls.map(w => w.uuid)});
    if (!root.isConnected || root.querySelector('.kwm-doors-config')) return;
    const configs = result.configs, box = document.createElement('fieldset'); box.className = 'kwm-doors-config';
    box.style.cssText='max-height:60vh;overflow-y:auto;';
    const boolean = (key, label) => {const value = common(configs, key); return `<div class="form-group"><label>${label}</label><select data-door-field="${key}"><option value="" ${value == null ? 'selected' : ''}>Mixed — unchanged</option><option value="true" ${value === true ? 'selected' : ''}>Yes</option><option value="false" ${value === false ? 'selected' : ''}>No</option></select></div>`;};
    box.innerHTML = `<legend>Door interactions — ${walls.length} door(s)</legend><p>GM-only. Only fields you change are saved. Changes apply to the selected doors.</p>
      <div class="form-group"><label>DC configuration</label><select data-dc-mode><option value="manual">Manual</option><option value="level">PF2e level-based</option><option value="lock">Compendium lock</option></select></div>
      <div class="form-group" data-level-preset hidden><label>Level / difficulty</label><input data-level type="number" value="1" min="-1" max="25"><select data-adjustment>${['incredibly-easy','very-easy','easy','normal','hard','very-hard','incredibly-hard'].map(v => `<option ${v === 'normal' ? 'selected' : ''}>${v}</option>`).join('')}</select><button type="button" data-apply-level>Apply to Lock DC</button></div>
      <div class="form-group" data-lock-preset hidden><label>PF2e lock</label><select data-lock-item><option value="">Choose a lock</option></select><button type="button" data-apply-lock>Apply preset</button></div>
      ${boolean('peekable', 'Peekable')}${boolean('soundproof', 'Soundproof')}${field('lockDC','Lock DC',common(configs,'lockDC'))}${field('complexity','Required successes',common(configs,'complexity'))}${field('forceDC','Force Open DC',common(configs,'forceDC'),true)}${field('secretDC','Secret door Stealth DC',common(configs,'secretDC'),true)}${field('progress','Picking progress',common(configs,'progress'))}${boolean('jammed','Jammed (−2 to Force Open)')}${boolean('broken','Broken door')}
      <p>Blank Force Open DC follows the current Lock DC. Blank secret-door DC disables automatic discovery.</p>
      <div data-hazard-drop><strong>Door trap</strong><p>Drop a PF2e hazard here to fill its trap settings. Values stay editable.</p>
      <input type="hidden" data-door-field="hazardUuid" value="${escape(common(configs,'hazardUuid')??'')}">
      ${field('trapDC','Trap Stealth DC — blank means untrapped',common(configs,'trapDC'),true)}${field('disableDC','Disable a Device DC',common(configs,'disableDC'),true)}${field('disableComplexity','Disabling successes required',common(configs,'disableComplexity'),true)}${field('disableProgress','Disabling progress',common(configs,'disableProgress'))}${boolean('trapDisabled','Trap disabled')}
      <p>Complex hazards and unusual disabling methods require GM configuration. Blank disabling DC or complexity keeps the roll GM-adjudicated.</p><p data-hazard-name></p></div>
      <div><strong>Assigned keys</strong><div data-assigned-keys></div></div>
      <div class="form-group"><label>Assign existing item</label><select data-existing-key><option value="">Choose an item, or drop an Item here</option>${Array.from(game.items).map(i => `<option value="${escape(i.uuid)}">${escape(i.name)}</option>`).join('')}</select><button type="button" data-assign-key>Assign to all ${walls.length}</button></div>
      <button type="button" data-generate-key>Generate Key</button><button type="button" data-save-doors>Save door interactions</button><p data-door-status></p>`;
    (root.querySelector('form') ?? root).append(box);
    const dirty = new Set(), status = text => {box.querySelector('[data-door-status]').textContent = text;};
    box.querySelectorAll('[data-door-field]').forEach(input => input.addEventListener('change', () => dirty.add(input.dataset.doorField)));
    const set = (key, value) => {box.querySelector(`[data-door-field="${key}"]`).value = value; dirty.add(key);};
    const save = async () => {
      if (!dirty.size) return;
      const patch = {};
      for (const key of dirty) {const value = box.querySelector(`[data-door-field="${key}"]`).value;
        if (['peekable','soundproof','jammed','broken','trapDisabled'].includes(key)) {if (value !== '') patch[key] = value === 'true';}
        else patch[key] = key === 'keys' ? value.split(/\s+/).filter(Boolean) : value;}
      await request({op: 'save', walls: walls.map(w => w.uuid), patch}); dirty.clear(); status('Saved. Unchanged values on other doors were preserved.');
    };
    const safe = fn => async event => {event?.preventDefault(); try {await fn(event);} catch (error) {ui.notifications.error(error.message);}};
    box.querySelector('[data-save-doors]').addEventListener('click', safe(save));
    let resubmitting = false;
    const form = root.matches?.('form') ? root : root.querySelector('form');
    form?.addEventListener('submit', async event => {if (resubmitting || !dirty.size) return;
      event.preventDefault(); event.stopImmediatePropagation();
      try {await save(); resubmitting = true; form.requestSubmit(event.submitter ?? undefined);} catch (error) {ui.notifications.error(error.message);}
    }, true);
    box.querySelector('[data-dc-mode]').addEventListener('change', async event => {
      const mode = event.target.value; box.querySelector('[data-level-preset]').hidden = mode !== 'level'; box.querySelector('[data-lock-preset]').hidden = mode !== 'lock';
      if (mode === 'lock') {const pack = game.packs.get('pf2e.equipment-srd'); if (!pack) return;
        const index = await pack.getIndex({fields: ['system.slug']}); const select = box.querySelector('[data-lock-item]'); select.innerHTML = '<option value="">Choose a lock</option>';
        for (const entry of index) if (LOCK_IDS[entry._id] || /^lock-(poor|simple|average|good|superior)$/.test(entry.system?.slug ?? String(entry.name).toLowerCase().replace(/[^a-z]+/g,'-').replace(/^-|-$/g,''))) {
          const option = document.createElement('option'); option.value = `Compendium.${pack.collection}.Item.${entry._id}`; option.textContent = entry.name; select.append(option);}}
    });
    box.querySelector('[data-apply-level]').addEventListener('click', safe(() => set('lockDC', nativeLevelDC(Number(box.querySelector('[data-level]').value), box.querySelector('[data-adjustment]').value,
      {...game.pf2e.dc, pwol: !!game.pf2e.settings?.variants?.pwol?.enabled}))));
    box.querySelector('[data-apply-lock]').addEventListener('click', safe(async () => {const item = await fromUuid(box.querySelector('[data-lock-item]').value); for (const [key, value] of Object.entries(lockPreset(item))) set(key, value);}));
    const refreshKeys = async () => {
      const fresh = await request({op:'config', walls: walls.map(w => w.uuid)});
      const keys = new Set(fresh.configs.flatMap(c => c.keys)), groups = [];
      for (const item of game.items) {
        const identities = [...itemIdentities(item)].filter(id => keys.has(id));
        if (!identities.length) continue;
        groups.push({name:item.name, ids:identities}); identities.forEach(id => keys.delete(id));
      }
      for (const id of keys) {
        let item; try {if (id.startsWith('Compendium.') || id.startsWith('Item.')) item = await fromUuid(id);} catch {}
        groups.push({name:item?.name ?? 'Assigned key (original item unavailable)', ids:[id]});
      }
      const list = box.querySelector('[data-assigned-keys]'); list.replaceChildren();
      if (!groups.length) list.textContent = 'No assigned keys.';
      for (const group of groups) {
        const row = document.createElement('div'), label = document.createElement('span'), remove = document.createElement('button');
        row.className = 'form-group'; label.textContent = group.name; remove.type = 'button'; remove.textContent = 'Remove from selected doors';
        remove.addEventListener('click',safe(async () => {
          await request({op:'remove-key',walls:walls.map(w=>w.uuid),keys:group.ids}); await refreshKeys();
        })); row.append(label,remove); list.append(row);
      }
    };
    await refreshKeys();
    const assign = async uuid => {await request({op:'assign-key', walls: walls.map(w => w.uuid), item: uuid}); status('Key assigned to all selected doors.'); await refreshKeys();};
    box.querySelector('[data-assign-key]').addEventListener('click', safe(() => assign(box.querySelector('[data-existing-key]').value)));
    box.addEventListener('dragover', event => event.preventDefault());
    box.addEventListener('drop', safe(async event => {
      const data = JSON.parse(event.dataTransfer.getData('text/plain'));
      if(data.type==='Actor' && data.uuid){
        const preset=hazardPreset(await fromUuid(data.uuid));
        for(const [key,value] of Object.entries(preset.patch))set(key,value==null?'':typeof value==='boolean'?String(value):value);
        box.querySelector('[data-hazard-name]').textContent=preset.name;
        status(preset.review?'Hazard loaded. Review the disabling method and required successes, then save.':'Hazard loaded. Review the settings, then save.');
      } else {if (data.type !== 'Item' || !data.uuid) throw Error('Drop an Item key or a PF2e hazard Actor'); await assign(data.uuid);}
    }));
    box.querySelector('[data-generate-key]').addEventListener('click', safe(async () => {const input = await keyDialog(); if (!input || input === 'cancel') return;
      const key = await request({op:'generate-key', walls: walls.map(w => w.uuid), input}); status(`${key.name} created in Keys and assigned to all selected doors.`); await refreshKeys();}));
  };
  Hooks.on('renderWallConfig', (app, html, context, options) => render(app, html, context, options).catch(error => ui.notifications.error(error.message)));
}
