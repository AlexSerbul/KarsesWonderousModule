import {MODULE_ID as ID} from '../settings.mjs';
import {configPatch} from './rules.mjs';
import {gmDoorMessage} from './detection.mjs';
import {escapeHTML as escape} from '../stealth-ui.mjs';

/** Import structured native data only; prose-dependent disabling remains explicit. */
export function hazardPreset(actor) {
  if (actor?.type !== 'hazard') throw Error('Drop a PF2e hazard actor');
  const statistic = actor.getStatistic?.('stealth') ?? actor.skills?.stealth;
  const raw = actor._source?.system?.attributes?.stealth?.value ?? actor.system?.attributes?.stealth?.value;
  const trapDC = statistic?.dc?.value ?? actor.system?.attributes?.stealth?.dc ?? (Number.isFinite(raw) ? raw+10 : null);
  if (!Number.isFinite(trapDC)) throw Error('This hazard has no Stealth DC; configure the trap manually');
  const text = String(actor.system?.details?.disable ?? '');
  const dcs = [...new Set([...text.matchAll(/@Check\[thievery\|([^\]]+)\]/g)].map(m=>m[1].match(/(?:^|\|)dc:(\d+)(?:\||$)/)?.[1]).filter(Boolean).map(Number))];
  const complex = !!actor.system?.details?.isComplex;
  return {patch:configPatch({hazardUuid:actor.uuid,trapDC,disableDC:dcs.length===1?dcs[0]:null,
    disableComplexity:complex?null:1,disableProgress:0,trapDisabled:false}),
    name:actor.name,review:complex || dcs.length!==1,
    details:text};
}

/** Native open events and Disable critical failures share one GM trigger handler. */
export function installDoorTraps(store) {
  const authority=()=>game.user.isGM && game.users.activeGM?.id===game.user.id;
  const seen=new WeakSet();
  const trigger=async(wall,{user,token,opening=false,reason='Opened an undiscovered trapped door'}={})=>{
    if (!authority() || !game.settings.get(ID,'doorsEnabled')) return;
    if(opening && wall.flags?.[ID]?.doorPublic?.trapDiscovered)return;
    const config=await store.get(wall);
    if(config.trapDC==null || config.trapDisabled) return;
    game.togglePause(true,{broadcast:true});
    const who=token?.name ?? game.users.get(user)?.name ?? 'Unknown user';
    let hazard='';
    if(config.hazardUuid){
      let actor;try {actor=await fromUuid(config.hazardUuid);} catch {}
      hazard=` <a class="content-link" data-link data-type="Actor" data-uuid="${escape(config.hazardUuid)}"><i class="fas fa-exclamation-triangle" inert></i>${escape(actor?.name ?? 'Hazard')}</a>`;
    }
    await gmDoorMessage(`<p><strong>Door trap triggered.</strong> ${escape(who)}: ${escape(reason)}.${hazard}</p>`,token);
  };
  Hooks.on('updateWall',(wall,changes,options,user)=>{
    if(!authority() || Number(changes.ds)!==1 || !wall.door || wall.flags?.[ID]?.doorPublic?.trapDiscovered) return;
    if(options?.[ID]?.trapHandled && game.users.get(user)?.isGM)return;
    // Embedded walls need not have _stats. Identical {ds:1} payloads are
    // separate openings, not a permanent duplicate signature for this door.
    if(seen.has(changes))return;seen.add(changes);
    trigger(wall,{user}).catch(error=>console.error(ID+' | Door trap',error));
  });
  return {trigger};
}

/** Add a child to the native control: it inherits native visibility and fog rules. */
export function installTrapMarkers() {
  let texture,brokenTexture;
  const refresh=async control=>{
    if(!control || control.destroyed) return;
    const wall=control.wall.document;
    const broken=!!game.settings.get(ID,'doorsEnabled') && !!wall.flags?.[ID]?.doorPublic?.broken;
    if(broken && control.icon){
      brokenTexture ??= foundry.canvas.loadTexture(`modules/${ID}/icons/door-broken.svg`);
      const asset=await brokenTexture;if(!control.destroyed && asset && wall.flags?.[ID]?.doorPublic?.broken){control.icon.texture=asset;control._kwmBrokenIcon=true;}
    } else if(control._kwmBrokenIcon && control.icon){control.icon.texture=control._getTexture();control._kwmBrokenIcon=false;}
    const show=!!game.settings.get(ID,'doorsEnabled') && !!wall.flags?.[ID]?.doorPublic?.trapDiscovered && (wall.door!==2 || game.user.isGM);
    if(!show){if(control._kwmTrapIcon)control._kwmTrapIcon.visible=false;return;}
    texture ??= foundry.canvas.loadTexture('icons/svg/hazard.svg');
    const asset=await texture;if(control.destroyed || !asset) return;
    const sprite=control._kwmTrapIcon ??= control.addChild(new PIXI.Sprite(asset));
    const scale=canvas.dimensions.uiScale ?? 1;
    sprite.width=sprite.height=24*scale;sprite.x=44*scale;sprite.y=8*scale;sprite.tint=0xff6040;
    sprite.eventMode='none';sprite.visible=!!wall.flags?.[ID]?.doorPublic?.trapDiscovered && !!game.settings.get(ID,'doorsEnabled');
  };
  const wrapper=async function(wrapped,...args){const result=await wrapped(...args);await refresh(this);return result;};
  const proto=CONFIG.Canvas.doorControlClass.prototype;
  if(globalThis.libWrapper?.register)libWrapper.register(ID,'CONFIG.Canvas.doorControlClass.prototype.draw',wrapper,'WRAPPER');
  else {const draw=proto.draw;proto.draw=function(...args){return wrapper.call(this,draw.bind(this),...args);};}
  const safe=control=>refresh(control).catch(error=>console.warn(ID+' | Trap marker',error));
  Hooks.on('updateWall',wall=>safe(wall.object?.doorControl));
  Hooks.on('canvasReady',()=>{for(const wall of canvas.walls.placeables)safe(wall.doorControl);});
  Hooks.on('updateSetting',setting=>{if((setting.key??setting.id)===ID+'.doorsEnabled')for(const wall of canvas.walls.placeables)safe(wall.doorControl);});
}
