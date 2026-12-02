import {MODULE_ID as ID} from '../settings.mjs';
import {itemIdentities} from './rules.mjs';
const METALS = ['Brass', 'Iron', 'Silver', 'Copper', 'Blackened steel', 'Bronze'];
const MOTIFS = ['Raven', 'Oakleaf', 'Crescent', 'Fox', 'Lantern', 'Serpent', 'Rose', 'Tower'];
const DETAILS = ['a worn maker’s mark', 'a notched circular bow', 'a braided grip', 'a tiny stamped star', 'a polished tooth', 'a weathered crest'];
export function generatedKey(random = Math.random) {
  const pick = pool => pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
  const metal = pick(METALS), motif = pick(MOTIFS);
  return {name: `${metal} ${motif} Key`, description: `A ${metal.toLowerCase()} key bearing ${pick(DETAILS)}. Its bow is shaped like a ${motif.toLowerCase()}.`, img: 'icons/sundries/misc/key-steel.webp'};
}
export async function assignKey(item, walls, store) {
  if (!game.user.isGM || item?.documentName !== 'Item') throw Error('Only a GM may assign an existing item as a key');
  let identity = item.getFlag(ID, 'doorKey');
  if (!identity && !item.pack) {identity = foundry.utils.randomID(); await item.setFlag(ID, 'doorKey', identity);}
  identity ??= item.sourceId ?? item.uuid;
  if (!itemIdentities(item).has(identity)) throw Error('Key has no persistent identity');
  // Store canonical UUIDs too, recognizing inventory copies predating assignment.
  await store.patch(walls, {keys: [identity, item.uuid, item.sourceId].filter(Boolean)}, {appendKeys: true});
  return {uuid: item.uuid, name: item.name, id: identity};
}
export async function createKey(input, walls, store) {
  if (!game.user.isGM) throw Error('Only a GM may generate keys');
  const name = String(input.name ?? '').trim(), description = String(input.description ?? ''), img = String(input.img ?? '');
  if (!name || name.length > 100 || description.length > 4000 || img.length > 500 || /^(javascript|data):/i.test(img)) throw Error('Invalid key details');
  let folder = game.folders.find(f => f.type === 'Item' && f.name === 'Keys' && !f.folder);
  if (!folder) folder = await (CONFIG.Folder?.documentClass ?? Folder).create({name: 'Keys', type: 'Item'});
  const escape = foundry.utils.escapeHTML;
  const item = await CONFIG.Item.documentClass.create({name, type: 'equipment', img, folder: folder.id,
    flags: {[ID]: {doorKey: foundry.utils.randomID()}}, system: {description: {value: `<p>${escape(description)}</p>`}, quantity: 1}});
  await assignKey(item, walls, store); return {uuid: item.uuid, name: item.name};
}
