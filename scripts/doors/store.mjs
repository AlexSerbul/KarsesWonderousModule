import {MODULE_ID as ID} from '../settings.mjs';
import {doorConfig, mergeDoorConfig} from './rules.mjs';
export function privateOwnership(document) {
  return Object.entries(document.ownership ?? {}).every(([id, level]) => level <= 0 || id !== 'default' && game.users.get(id)?.isGM === true);
}

/** Secrets live in a NONE-permission Journal page, never world settings/wall flags. */
export class DoorStore {
  constructor() {
    this.page = null; this.records = null;
    globalThis.Hooks?.on('updateJournalEntryPage', page => {if (this.page?.uuid === page.uuid) {this.records = null;}});
  }
  async load() {
    if (!game.user.isGM) throw Error('Door configuration is GM-only');
    if (this.records) {
      if (!privateOwnership(this.page) || this.page.parent && !privateOwnership(this.page.parent)) throw Error('Door vault must be private to GMs');
      return;
    }
    if (!this.loading) this.loading=this.read().finally(()=>{this.loading=null;});
    await this.loading;
  }
  async read() {
    let journal = game.journal.find(j => j.getFlag(ID, 'doorVault'));
    if (!journal) journal = await CONFIG.JournalEntry.documentClass.create({name: 'Karses Wonderful Module — private doors', ownership: {default: 0},
      flags: {[ID]: {doorVault: true}}, pages: [{name: 'Door data', type: 'text', text: {content: '{}', format: 1}, ownership: {default: 0}}]});
    if (!privateOwnership(journal)) throw Error('Door vault must be private to GMs');
    this.page = journal.pages.contents[0];
    if (!this.page || !privateOwnership(this.page)) throw Error('Door vault page must be private to GMs');
    this.records = JSON.parse(this.page.text.content || '{}');
  }
  async get(wall) {await this.load(); return {...doorConfig(this.records[wall.uuid]?.config), revision: this.records[wall.uuid]?.revision ?? 0};}
  async patch(walls, patch, options) {
    const job=(this.pending ?? Promise.resolve()).catch(()=>{}).then(()=>this.write(walls,patch,options));
    this.pending=job.catch(()=>{});return job;
  }
  async write(walls,patch,options) {
    await this.load();
    const updated = {...this.records};
    for (const wall of walls) {
      const old = updated[wall.uuid];
      updated[wall.uuid] = {config: mergeDoorConfig(old?.config, patch, options), revision: (old?.revision ?? 0) + 1};
    }
    await this.page.update({'text.content': JSON.stringify(updated)}); this.records = updated;
    return walls.map(wall => updated[wall.uuid]);
  }
}
