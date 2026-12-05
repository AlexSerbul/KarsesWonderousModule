import {MODULE_ID as ID} from '../settings.mjs';
import {inSeekArea, visualSeekReach} from '../seek.mjs';
import {degreeOfSuccess} from '../stealth-rules.mjs';
import {escapeHTML as escape} from '../stealth-ui.mjs';
import {naturalResult as natural} from '../stealth.mjs';
import {doorPoint} from './rules.mjs';
import {contextualCheckTotal,canSearchHazard} from '../exploration-session.mjs';
export function doorSummary(rows) {
  const labels=['Critical Failure','Failure','Success','Critical Success'],classes=['criticalFailure','failure','success','criticalSuccess'];
  return rows.length ? `<section class="kwm-door-results kwm-stealth-report">${rows.map(row => {
    const margin=row.total-row.dc,degree=Number.isInteger(row.degree)&&row.degree>=0&&row.degree<=3?row.degree:1;
    const name=row.hazardUuid?`<a class="content-link" data-link data-type="Actor" data-uuid="${escape(row.hazardUuid)}">${escape(row.name)}</a>`:`<strong>${escape(row.name)}</strong>`;
    return `<div class="kwm-door-result"><div>Target: ${name} (Stealth DC ${escape(row.dc)})</div><div class="degree-of-success">Result: <span class="kwm-result ${classes[degree]}">${labels[degree]}</span> by ${margin>=0?'+':''}${margin} — ${degree>=2?'discovered':row.discovered?'already discovered':'not discovered'}</div></div>`;
  }).join('')}</section>` : '';
}
export async function gmDoorMessage(content, token) {
  return ChatMessage.create({content, speaker: ChatMessage.getSpeaker({token}), blind: true,
    whisper: game.users.filter(user => user.isGM).map(user => user.id)});
}
let storeOf = null;
export function connectSecretDoorStore(store) {storeOf = store;}
export function doorFaces(wall,seeker) {
  const origin=seeker.object?.center;if(!origin)return [];
  const [x,y,bx,by]=wall.c,dx=bx-x,dy=by-y,length=Math.hypot(dx,dy);
  if(!length)return [];
  const points=[doorPoint(wall,origin),{x:(x+bx)/2,y:(y+by)/2},
    {x:x+dx/length*Math.min(2,length/2),y:y+dy/length*Math.min(2,length/2)},
    {x:bx-dx/length*Math.min(2,length/2),y:by-dy/length*Math.min(2,length/2)}];
  return points.map(point=>{const d=Math.hypot(origin.x-point.x,origin.y-point.y);
    return d ? {x:point.x+(origin.x-point.x)/d*Math.min(2,d/2),y:point.y+(origin.y-point.y)/d*Math.min(2,d/2)} : point;});
}
export async function discoverSecretDoors({seeker, roll, area,context={}}) {
  if (!game.user.isGM || !storeOf || !game.settings.get(ID, 'doorsEnabled')) return [];
  const rows = [];
  for (const wall of seeker.parent.walls) {
    if (!wall.door) continue;
    const config = await storeOf.get(wall);
    const checks=[];
    if(wall.door===2 && config.secretDC!=null) checks.push({kind:'secret',dc:config.secretDC});
    if(config.trapDC!=null && !config.trapDisabled) checks.push({kind:'trap',dc:config.trapDC});
    if(!checks.length) continue;
    const visible=doorFaces(wall,seeker).some(center=>{
      const sample={parent:wall.parent,level:seeker.level,elevation:seeker.elevation??0,object:{center,w:2,h:2}};
      return inSeekArea(sample,area)===true && visualSeekReach(seeker,sample,{body3D:true});
    });
    if(!visible)continue;
    const updates={};
    for(const check of checks){
      let hazard;try{if(check.kind==='trap'&&config.hazardUuid)hazard=await fromUuid(config.hazardUuid);}catch{}
      if(hazard&&!canSearchHazard(seeker.actor,hazard))continue;
      const total=hazard?contextualCheckTotal(seeker.actor,'perception',hazard,roll,context):roll.total;
      const degree = degreeOfSuccess(total, check.dc, natural(roll));
      if(degree>=2){if(check.kind==='secret')updates.door=1;else if(!wall.flags?.[ID]?.doorPublic?.trapDiscovered)updates[`flags.${ID}.doorPublic.trapDiscovered`]=true;}
      rows.push({name:check.kind==='secret'?'Secret door':hazard?.name??'Door trap',hazardUuid:check.kind==='trap'?config.hazardUuid:undefined,discovered:degree>=2||check.kind==='trap'&&!!wall.flags?.[ID]?.doorPublic?.trapDiscovered,wall:wall.uuid,total,dc:check.dc,degree,
        text:`${roll.total} vs Stealth DC ${check.dc}: ${degree>=2 ? check.kind==='secret'?'discovered; converted to a regular door':'trap discovered; party marker added':'not discovered'}`});
    }
    if(Object.keys(updates).length)await wall.update(updates);
  }
  return rows;
}
