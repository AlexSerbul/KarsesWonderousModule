import {MODULE_ID as ID} from './settings.mjs';
import {dimensions3D} from './geometry-3d.mjs';
const acuities=new Set(['vague','imprecise','precise']);
export function hearingConfiguration(actor){
 const saved=actor?.getFlag?.(ID,'hearing')??actor?.flags?.[ID]?.hearing;
 const explicit=Array.from(actor?.perception?.senses?.values?.()??actor?.system?.perception?.senses??[]).find(s=>s.type==='hearing');
 const value=saved??explicit??{};
 return {enabled:value.enabled!==false,acuity:acuities.has(value.acuity)?value.acuity:'vague',range:value.range===Infinity?Infinity:Number.isFinite(value.range)&&value.range>=0?value.range:30};
}
export function hearingSense(actor){
 const config=hearingConfiguration(actor);
 if(!config.enabled||actor?.hasCondition?.('deafened')||actor?.statuses?.has?.('deafened')||actor?.perception?.hasHearing===false)return null;
 return {type:'hearing',acuity:config.acuity,range:config.range};
}
export const silenceEffects=actor=>(actor?.itemTypes?.effect??[]).filter(e=>!e.isExpired&&!e.system?.expired&&(/^(spell-effect-|effect-)?silence$/.test(e.slug??e.system?.slug??'')||String(e.sourceId??e._stats?.compendiumSource??'').endsWith('.mmJNE57hC7G3SPae')));
export const soundless=actor=>actor?.emitsSound===false||silenceEffects(actor).length>0;
export const silenceAura=actor=>silenceEffects(actor).some(e=>Number(e.level??e.system?.level?.value)>=4);
/** Squared distance from a segment to a box, in feet. Piecewise quadratic; no sampling/rays. */
export function segmentBoxDistance(a,b,lo,hi){
 const delta=a.map((v,i)=>b[i]-v),cuts=[0,1];
 for(let i=0;i<3;i++)if(delta[i])for(const face of [lo[i],hi[i]]){const t=(face-a[i])/delta[i];if(t>0&&t<1)cuts.push(t);}
 cuts.sort((x,y)=>x-y);let minimum=Infinity;
 const distance=t=>a.reduce((sum,v,i)=>{const p=v+delta[i]*t,d=Math.max(lo[i]-p,0,p-hi[i]);return sum+d*d;},0);
 for(let j=1;j<cuts.length;j++){
  const start=cuts[j-1],end=cuts[j],mid=(start+end)/2;let linear=0,quadratic=0;
  for(let i=0;i<3;i++){const p=a[i]+delta[i]*mid,face=p<lo[i]?lo[i]:p>hi[i]?hi[i]:null;if(face!==null){linear+=(a[i]-face)*delta[i];quadratic+=delta[i]*delta[i];}}
  minimum=Math.min(minimum,distance(start),distance(end),quadratic?distance(Math.max(start,Math.min(end,-linear/quadratic))):Infinity);
 }
 return minimum;
}
export function silenceVolumes(canvas){
 const scale=canvas?.dimensions?.distancePixels??canvas?.grid?.size/canvas?.grid?.distance;if(!(scale>0))return [];
 return Array.from(canvas?.scene?.tokens??[]).filter(t=>silenceAura(t.actor)).map(token=>{
  const d=dimensions3D(token,scale,canvas.grid?.size);
  return {actor:token.actor.uuid??token.actor.id,token:token.uuid??token.id,lo:[d.left/scale,d.top/scale,d.bottom],hi:[d.right/scale,d.back/scale,d.bottom+d.height],radius:10,scale};
 });
}
export function silenceCollision(volumes,a,b){
 return volumes.some(v=>segmentBoxDistance([a.x/v.scale,a.y/v.scale,a.elevation??0],[b.x/v.scale,b.y/v.scale,b.elevation??0],v.lo,v.hi)<=v.radius*v.radius);
}
export async function saveHearing(actor,value){
 if(!actor?.isOwner)throw Error('You must own this actor to configure Hearing.');
 if(!acuities.has(value.acuity)||!Number.isFinite(value.range)||value.range<0)throw Error('Enter a non-negative Hearing range and valid acuity.');
 return actor.setFlag(ID,'hearing',{enabled:!!value.enabled,acuity:value.acuity,range:value.range});
}
export function hearingControls(config){
 return '<label><input type="checkbox" data-hearing-enabled '+(config.enabled?'checked':'')+'> Hearing</label><select data-hearing-acuity>'+['vague','imprecise','precise'].map(a=>'<option value="'+a+'" '+(config.acuity===a?'selected':'')+'>'+a[0].toUpperCase()+a.slice(1)+'</option>').join('')+'</select><input type="number" min="0" step="1" data-hearing-range value="'+(Number.isFinite(config.range)?config.range:30)+'" aria-label="Hearing range in feet">';
}
export const readHearing=root=>({enabled:root.querySelector('[data-hearing-enabled]').checked,acuity:root.querySelector('[data-hearing-acuity]').value,range:Number(root.querySelector('[data-hearing-range]').value)});
export function extendSenseSelector(app,html){
 const root=html?.querySelector?html:html?.[0],actor=app.document??app.object;
 if(!root||!actor?.isOwner||root.querySelector('[data-kwm-hearing]'))return;
 const body=root.querySelector('tbody');if(!body)return;
 const row=document.createElement('tr');row.dataset.kwmHearing='';
 const controls=hearingControls(hearingConfiguration(actor)),select=controls.indexOf('<select'),range=controls.indexOf('<input type="number"');
 row.innerHTML='<td class="type">'+controls.slice(0,select)+'</td><td class="acuity">'+controls.slice(select,range)+'</td><td class="range">'+controls.slice(range)+'</td>';
 if(body.firstElementChild)body.firstElementChild.after(row);else body.append(row);
 if(!app._kwmHearingSubmit){
  const original=app._updateObject;
  app._updateObject=async function(...args){const current=this.element?.[0]??this.element??root,controls=current.querySelector('[data-kwm-hearing]');const config=controls?readHearing(controls):null;const result=await original.apply(this,args);if(config)await saveHearing(actor,config);return result;};
  app._kwmHearingSubmit=true;
 }
 app.setPosition?.({height:'auto'});
}
async function configureHearing(actor){
 const value=await foundry.applications.api.DialogV2.wait({window:{title:'Hearing'},content:'<div class="standard-form">'+hearingControls(hearingConfiguration(actor))+'<p>Range in feet. Deafened and sound-blocking magic still apply.</p></div>',rejectClose:false,buttons:[{action:'save',label:'Save',callback:(_e,_b,d)=>readHearing(d.element)}]});
 if(value)await saveHearing(actor,value);
}
export function installHearingConfiguration(){
 Hooks.on('renderSenseSelector',extendSenseSelector);
 Hooks.on('renderActorSheetPF2e',renderHearingBadge);
}
export function renderHearingBadge(app,html){
  const root=html?.querySelector?html:html?.[0],actor=app.actor;if(!root||!actor?.isOwner||root.querySelector('[data-kwm-hearing-sheet]'))return;
  const section=root.querySelector('section.perception');if(!section)return;
  const config=hearingConfiguration(actor),button=document.createElement('a');button.dataset.kwmHearingSheet='';button.setAttribute('role','button');button.tabIndex=0;button.style.color='inherit';
  button.textContent=config.enabled?'Hearing ('+config.acuity+') '+config.range+' feet':'Hearing (disabled)';
  const activate=()=>configureHearing(actor).catch(e=>ui.notifications.warn(e.message));button.addEventListener('click',activate);button.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();activate();}});
  let list=section.querySelector('ol.tags.senses');if(!list){list=document.createElement('ol');list.className='tags senses';section.append(list);}
  const badge=document.createElement('li');badge.className='tag tag_secondary';badge.dataset.slug='hearing';badge.append(button);list.append(badge);
}
