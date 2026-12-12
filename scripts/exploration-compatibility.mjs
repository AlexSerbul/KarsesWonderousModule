import {stopExplorationCheck} from './exploration-session.mjs';
import {MODULE_ID as ID} from "./settings.mjs";
const sourceOf = item => item.getFlag?.(ID, "explorationSource") ?? item.flags?.[ID]?.explorationSource ?? item.sourceId ?? item._stats?.compendiumSource ?? item.flags?.core?.sourceId ?? "";
const slugOf = item => item?.slug ?? item?.system?.slug;
const managed = new Map([["action-effect-avoid-notice", "avoid-notice"], ["action-effect-search", "search"]]);
const originOf = item => item.system?.context?.origin?.actor ?? null;
function enabled() {return game.settings.get(ID, "stealthEnabled");}
const searchStarts=new WeakMap();
const installations=new WeakSet();
export function activityForEffect(item) {
 if(item?.type!=='effect')return null;
 const own=item.getFlag?.(ID,'explorationActivity');if(['search','avoid-notice'].includes(own))return own;
 if(item.getFlag?.(ID,'searchMarker'))return 'search';
 const tokenId=item.getFlag?.(ID,'stealthToken'),token=tokenId?globalThis.fromUuidSync?.(tokenId):null;
 if(token?.getFlag?.(ID,'stealth')?.activity==='avoid-notice')return 'avoid-notice';
 const slug=slugOf(item),source=sourceOf(item);
 for(const [action,id] of [['search','XiVLHjg5lQVMX8Fj'],['avoid-notice','N8vpuGy4TzU10y8E']])
  if(['action-effect-'+action,'kwm-activity-'+action].includes(slug)||source==='Compendium.pf2e-automations.effects.Item.'+id)return action;
 return null;
}
export async function deduplicateActivityEffects(actor,action) {
 const effects=(actor.itemTypes?.effect??[]).filter(item=>activityForEffect(item)===action);
 const keep=effects.find(item=>item.getFlag?.(ID,'stealthToken'))??effects[0];
 const obsolete=effects.filter(item=>item!==keep);
 if(obsolete.length)await actor.deleteEmbeddedDocuments('Item',obsolete.map(item=>item.id),{kwmExplorationPreserve:true,kwmSearchInternal:true,kwmStealthInternal:true});
 return keep;
}
export const deduplicateSearchEffects=actor=>deduplicateActivityEffects(actor,'search');
/** One marker producer per activity; provider emissions are blocked before creation. */
export async function ensureActivityEffect(actor,action){
  let jobs=searchStarts.get(actor);if(!jobs)searchStarts.set(actor,jobs=new Map());
  if(jobs.has(action))return jobs.get(action);
  const job=(async()=>{
    const slug='kwm-activity-'+action;
    let existing=await deduplicateActivityEffects(actor,action);
    if(!existing){
      const source='Compendium.pf2e-automations.effects.Item.'+(action==='search'?'XiVLHjg5lQVMX8Fj':'N8vpuGy4TzU10y8E');
      let template;if(game.modules.get('pf2e-automations')?.active)try{template=await fromUuid(source);}catch{}
      const system=template?.toObject?.().system??{duration:{unit:'unlimited',value:-1,expiry:null,sustained:false},rules:[],level:{value:1},tokenIcon:{show:true}};
      const items=await actor.createEmbeddedDocuments('Item',[{type:'effect',name:action==='search'?'Search':'Avoid Notice',
        img:template?.img??(action==='search'?'icons/magic/perception/eye-ringed-green.webp':'systems/pf2e/icons/conditions/hidden.webp'),
        system:{...system,...(system.badge?.type==='formula'?{badge:null}:{}),slug},flags:{[ID]:{explorationActivity:action,searchMarker:action==='search',explorationSource:source}}}],{kwmSearchInternal:true});
      existing=items?.[0];
    }
    const cleanup={};
    if(existing?.getFlag?.('pf2e-automations','roll')!=null)cleanup['flags.pf2e-automations.-=roll']=null;
    if(existing?.system?.badge?.type==='formula')cleanup['system.badge']=null;
    if(Object.keys(cleanup).length)await existing.update(cleanup,{kwmSearchInternal:true,kwmStealthInternal:true});
    const uuid='Compendium.pf2e.actionspf2e.Item.'+(action==='search'?'TiNDYUGlMmxzxBYU':'IE2nThCmoyhQA0Jn');
    let activity=(actor.itemTypes?.action??[]).find(i=>slugOf(i)===action);
    if(!activity){
      let source;try{source=await fromUuid(uuid);}catch{}
      const system=source?.toObject?.().system??{actionType:{value:'passive'},actions:{value:null},category:'interaction',traits:{value:['exploration']},rules:[],description:{value:'<p>@UUID['+uuid+']</p>'}};
      const items=await actor.createEmbeddedDocuments('Item',[{type:'action',name:source?.name??(action==='search'?'Search':'Avoid Notice'),img:source?.img??'systems/pf2e/icons/actions/Passive.webp',system:{...system,slug:action},_stats:{compendiumSource:uuid}}],{kwmSearchInternal:true});
      activity=items?.[0];
    }
    const active=actor.system?.exploration??[];
    if(activity?.id&&!active.includes(activity.id))await actor.update({'system.exploration':[...active,activity.id]},{kwmSearchInternal:true});
    return existing;
  })().finally(()=>jobs.delete(action));jobs.set(action,job);return job;
}
export const ensureSearchEffect=actor=>ensureActivityEffect(actor,'search');
/** Adapt the reviewed Automations activity-effect producer; never react to arbitrary skill rolls or actor list changes. */
export function installExplorationCompatibility() {
  if(installations.has(Hooks))return;
  installations.add(Hooks);
  const authority=()=>game.user.isGM&&game.users.activeGM?.id===game.user.id;
  const created=new Set(),reconcile=new WeakMap();
  const reconcileActor=actor=>{
    if(!authority()||!actor)return;
    if(reconcile.has(actor)){const pending=reconcile.get(actor);pending.dirty=true;return pending.job;}
    const state={dirty:true};state.job=Promise.resolve().then(async()=>{while(state.dirty){state.dirty=false;for(const action of ['search','avoid-notice'])await deduplicateActivityEffects(actor,action);}}).finally(()=>reconcile.delete(actor));
    reconcile.set(actor,state);return state.job;
  };
  for(const hook of ['createItem','updateItem'])Hooks.on(hook,item=>{if(activityForEffect(item))return reconcileActor(item.actor??item.parent);});
  const reviewed = new Set(["1.3.11", "1.4.13"]);
  const supported = () => reviewed.has(game.modules.get("pf2e-automations")?.version);
  const start = (actor,action) => {
    if(game.modules.get('pf2e-automations')?.active&&!supported())return;
    const matches=Array.from(globalThis.canvas?.scene?.tokens??[]).filter(token=>token.actor?.uuid===actor?.uuid);
    const selected=(canvas.tokens?.controlled??[]).map(token=>token.document).filter(token=>matches.includes(token));
    const token=selected.length===1?selected[0]:matches.length===1?matches[0]:null;
    if(!token)return;
    const api=game.modules.get(ID)?.api;
    if(action==='search')return api?.startSearch?.(token)??api?.rollSearch?.(token);
    if(api?.startAvoidNotice)return api.startAvoidNotice(token);
    const statistic=actor.getStatistic?.('stealth')??actor.skills?.stealth;
    return statistic?.check?.roll?.({token,title:'Avoid Notice',extraRollOptions:['action:avoid-notice'],traits:['exploration','secret'],rollMode:'blindroll',messageMode:'blind',skipDialog:false});
  };
  const adoption = (source, action) => ({"system.slug": "kwm-activity-" + action,
    "_stats.compendiumSource": null, "flags.core.-=sourceId": null, "flags.pf2e-automations.-=roll":null,
    [`flags.${ID}.explorationSource`]: source, [`flags.${ID}.explorationActivity`]: action});
  Hooks.on('preCreateChatMessage',message=>{
    if(!supported()||!message.flags?.pf2e?.context?.isReroll)return;
    const path='flags.pf2e.pf2e-automations.addedItems',ids=message.flags?.pf2e?.['pf2e-automations']?.addedItems;
    if(!Array.isArray(ids))return;
    const actor=message.actor??message.speakerActor??game.actors?.get?.(message.speaker?.actor),kept=ids.filter(id=>!activityForEffect(actor?.items?.get?.(id)));
    if(kept.length!==ids.length)message.updateSource({[path]:kept});
  });
  Hooks.once("ready", async () => {
    if (!enabled() || !authority()) return;
    for (const actor of game.actors ?? []) for (const effect of actor.itemTypes?.effect ?? []) {
      const source = sourceOf(effect), action = managed.get(slugOf(effect));
      if (supported() && action && (action !== "search" || game.settings.get(ID, "searchEnabled") !== false && game.settings.get(ID, "seekEnabled") !== false)
        && source.startsWith("Compendium.pf2e-automations.effects.")) await effect.update(adoption(source, action));
    }
    for(const actor of game.actors??[])for(const action of ['search','avoid-notice'])await deduplicateActivityEffects(actor,action);
    await game.modules.get(ID).api.refreshStealth?.();
  });
  Hooks.on("preCreateItem", (item,_data,options={}) => {
    if (!enabled() || !supported() || item.type !== "effect" || !item.parent) return;
    const source = sourceOf(item), slug = slugOf(item);
    const automationActivity = source.startsWith("Compendium.pf2e-automations.effects.") && slug?.startsWith("action-effect-");
    const action=activityForEffect(item);
    const selected=(item.parent.system?.exploration??[]).some(id=>slugOf(item.parent.items?.get?.(id))===action);
    if(action && (action!=='search'||game.settings.get(ID,'searchEnabled')!==false&&game.settings.get(ID,'seekEnabled')!==false)) {
      const exists=(item.parent.itemTypes?.effect??[]).some(effect=>activityForEffect(effect)===action);
      if(exists || !options.kwmSearchInternal && (selected||searchStarts.get(item.parent)?.has(action)))return false;
    }
    const scout = source === "Compendium.pf2e.other-effects.Item.EMqGwUi3VMhCjTlF";
    if (!automationActivity && !scout) return;
    // The same activity may be emitted again when another activity is selected.
    const existing = (item.parent.itemTypes?.effect ?? []).some(effect => sourceOf(effect) === source && (originOf(effect) === originOf(item)
      || managed.get(slug) && effect.getFlag?.(ID,'explorationActivity')===managed.get(slug)));
    if (existing) return false;
    if (!action || action === "search" && (game.settings.get(ID, "searchEnabled") === false || game.settings.get(ID, "seekEnabled") === false)) return;
    // Preserve the provider source reference in our flags, duration, speed rules and name; own the roll trigger.
    item.updateSource(adoption(source, action));
  });
  Hooks.on("updateActor", (actor, change, _options, userId) => {
    if (!enabled() || userId!==game.user.id || (!game.user.isGM&&!actor.isOwner) || _options?.kwmSearchInternal || _options?.kwmStealthInternal || _options?.kwmExplorationInternal
      || !Object.hasOwn(change, "system.exploration") && !Object.hasOwn(change.system ?? {}, "exploration")) return;
    const active = new Set((actor.system?.exploration ?? []).map(id => slugOf(actor.items.get(id))));
    const removed = (actor.itemTypes?.effect ?? []).filter(effect => {
      const activity = activityForEffect(effect);
      return activity && !active.has(activity);
    });
    return (async()=>{
      for(const action of ['search','avoid-notice'])if(!active.has(action))await stopExplorationCheck(actor,action);
      if(removed.length)await actor.deleteEmbeddedDocuments("Item", removed.map(effect => effect.id));
      for(const action of ['search','avoid-notice'])if(active.has(action))await start(actor,action);
    })();
  });
  const stopping = new WeakSet();
  Hooks.on("deleteItem", async (item, options = {}, userId) => {
    if (!enabled() || userId !== game.user.id || options.kwmExplorationPreserve || options.kwmStealthInternal) return;
    const actor = item.actor ?? item.parent;
    if (!actor || stopping.has(actor)) return;
    const subjectId = item.getFlag?.(ID, "stealthToken");
    const subject = subjectId && (globalThis.fromUuidSync?.(subjectId) ?? Array.from(canvas.scene?.tokens ?? []).find(token => token.uuid === subjectId));
    const session = subject?.getFlag?.(ID, "stealth");
    const scoutSources=['EMqGwUi3VMhCjTlF','la8rWwUtReElgTS6','U7tuKcRePhSu2C2P'];
    const ownScout=scoutSources.some(id=>sourceOf(item).endsWith('.'+id))&&(!originOf(item)||originOf(item)===actor.uuid);
    const activity = item.getFlag?.(ID, "explorationActivity") ?? managed.get(slugOf(item))
      ?? (ownScout?'scout':null) ?? (session?.activity === 'avoid-notice' ? 'avoid-notice' : null);
    if (!activity) return;
    if(['search','avoid-notice'].includes(activity))await stopExplorationCheck(actor,activity);
    stopping.add(actor);
    try {
      const active = actor.system?.exploration ?? [];
      const next = active.filter(id => slugOf(actor.items.get(id)) !== activity);
      if (next.length !== active.length) await actor.update({"system.exploration": next}, {kwmStealthInternal: true});
      const partners = (actor.itemTypes?.effect ?? []).filter(effect => effect.id !== item.id
        && effect.getFlag?.(ID, "explorationActivity") === activity);
      if (partners.length) await actor.deleteEmbeddedDocuments("Item", partners.map(effect => effect.id), {kwmExplorationPreserve: true});
      if (activity === "avoid-notice" && !subjectId && game.user.isGM) for (const token of canvas.scene?.tokens ?? []) {
        if (token.actor?.uuid === actor.uuid && token.getFlag?.(ID, "stealth")?.activity === "avoid-notice")
          await game.modules.get(ID).api.reveal(token);
      }
    } finally {stopping.delete(actor);}
  });
  Hooks.on("createItem", async (item, options, userId) => {
    if (options?.kwmSearchInternal || !enabled() || !supported() || userId!==game.user.id) return;
    const action = item.getFlag?.(ID, "explorationActivity");
    if (!["avoid-notice", "search"].includes(action)) return;
    const key=(item.parent?.uuid??item.actor?.uuid)+':'+item.id;
    if(created.has(key))return;
    created.add(key);if(created.size>1000)created.delete(created.values().next().value);
    await deduplicateActivityEffects(item.actor??item.parent,action);
    return start(item.actor??item.parent,action);
  });
  Hooks.on('canvasReady',async()=>{
    if(!enabled())return;
    const seen=new Set();
    for(const token of canvas.scene?.tokens??[])if(token.actor&&!seen.has(token.actor.uuid)){
      seen.add(token.actor.uuid);
      const owners=Array.from(game.users?.values?.()??[]).filter(u=>u.active&&!u.isGM&&token.actor.testUserPermission?.(u,'OWNER'));
      if(owners.length?owners[0].id!==game.user.id:!authority())continue;
      const active=new Set((token.actor.system?.exploration??[]).map(id=>slugOf(token.actor.items?.get(id))));
      for(const action of ['search','avoid-notice'])if(active.has(action))await start(token.actor,action);
    }
  });
}
