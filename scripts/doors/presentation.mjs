import {escapeHTML as escape} from '../stealth-ui.mjs';
import {MODULE_ID as ID} from '../settings.mjs';
import {nativeStealthDetails,renderChatResult} from '../stealth-ui.mjs';
const ACTIONS={open:['fa-door-open','Open','Open the door'],close:['fa-door-closed','Close','Close the door'],
  peek:['fa-eye','Peek Inside','Look through without opening'],pick:['fa-key','Pick a Lock','Use your thieves’ toolkit'],
  force:['fa-hammer','Force Open','Break through the lock'],lock:['fa-lock','Lock','Use an assigned key'],
  unlock:['fa-unlock','Unlock','Use an assigned key'],disable:['fa-tools','Disable a Device','Disarm the discovered trap']};
export function doorActionsHTML(actions){
  return actions.length?actions.map(action=>{const data=ACTIONS[action];if(!data)return '';
    return `<button type="button" class="kwm-door-action" data-door-action="${action}"><i class="fas ${data[0]}" inert></i><span><strong>${data[1]}</strong><small>${data[2]}</small></span><i class="fas fa-chevron-right" inert></i></button>`;
  }).join(''):'<p class="kwm-door-empty">No actions available.</p>';
}
export function doorMenuHTML(wall,token){
  const state=wall.ds===1?'Open':wall.ds===2?'Locked':'Closed';
  return `<section class="kwm-door-menu"><header><i class="fas fa-door-closed" inert></i><div><strong>Door interactions</strong><small>${escape(token.name??'Selected creature')} · <span data-door-state>${state}</span></small></div></header><section data-door-actions></section></section>`;
}

/** Requesting-client consent/skill choice. Secret DCs never enter this prompt. */
export async function promptDoorRoll(action,token,methods=[]){
  const labels={peek:'Peek Inside',pick:'Pick a Lock',force:'Force Open',disable:'Disable hazard'};
  const skillName=skill=>{const key=globalThis.CONFIG?.PF2E?.skills?.[skill]?.label;return key?game.i18n.localize(key):skill[0].toUpperCase()+skill.slice(1);};
  const skills=action==='disable'&&methods.length?methods:[{id:'',skill:{peek:'stealth',pick:'thievery',force:'athletics',disable:'thievery'}[action],minRank:0}];
  const ranks=['','Trained','Expert','Master','Legendary'];
  const options=skills.map(method=>`<option value="${escape(method.id)}">${escape(skillName(method.skill))}${method.minRank?` · ${ranks[method.minRank]}`:''}</option>`).join('');
  const result=await foundry.applications.api.DialogV2.wait({window:{title:labels[action]},content:`<p>${escape(token.name??'Selected creature')} — ${labels[action]}</p><div class="form-group"><label>Check</label><select name="method">${options}</select></div>`,
    buttons:[{action:'roll',label:'Roll',default:true,callback:(_event,_button,dialog)=>({method:dialog.element.querySelector('[name="method"]').value})},{action:'cancel',label:'Cancel'}],close:()=>null});
  return result&&typeof result==='object'?result:null;
}

export function doorCheckHTML(data){
  const labels=['Critical Failure','Failure','Success','Critical Success'],classes=['criticalFailure','failure','success','criticalSuccess'];
  const margin=Number.isFinite(data.dc)?data.total-data.dc:null;
  const name=data.hazardUuid?`<a class="content-link" data-link data-type="Actor" data-uuid="${escape(data.hazardUuid)}">${escape(data.name)}</a>`:escape(data.name??'Door');
  return `<section class="kwm-door-check kwm-stealth-summary"><div>Target: ${name}${margin===null?'':` (DC ${Number(data.dc)})`}</div><div class="degree-of-success">Result: <span class="kwm-result ${classes[data.degree]}">${labels[data.degree]}</span>${margin===null?'':` by ${margin>=0?'+':''}${margin}`}</div></section>`;
}
export async function recordDoorCheck(message,data){
  if(!message?.update||!Number.isInteger(data.degree)||data.degree<0||data.degree>3)return;
  const details=nativeStealthDetails(message.flavor??'');
  if(['pick','force','disable'].includes(data.action)){
    // Public outcomes must not disclose the private DC through our flags or margin.
    const publicData={action:data.action,name:data.name,total:data.total,degree:data.degree,public:true};
    await message.update({flavor:details.html+doorCheckHTML(publicData),blind:false,whisper:[],[`flags.${ID}.doorCheck`]:publicData});
    return;
  }
  await message.update({flavor:details.html+doorCheckHTML(data),blind:true,whisper:game.users.filter(user=>user.isGM).map(user=>user.id),[`flags.${ID}.doorCheck`]:data});
}
export function installDoorCheckMessages(){
  Hooks.on('preCreateChatMessage',message=>{
    if(!message.flags?.pf2e?.context?.isReroll||!message.getFlag(ID,'doorCheck'))return;
    const details=nativeStealthDetails(message.flavor??'');
    message.updateSource({flavor:details.html+'<p class="kwm-door-reroll-review">Door reroll: GM resolves progress and door state.</p>',[`flags.${ID}.-=doorCheck`]:null});
  });
  Hooks.on('renderChatMessageHTML',(message,html)=>{
    if(message.flags?.pf2e?.context?.isReroll)return;const root=html?.nodeType===1?html:html?.[0],data=message.getFlag(ID,'doorCheck');
    if(!game.user.isGM&&!data?.public)return;
    if(root&&data)renderChatResult(root,doorCheckHTML(data),'.kwm-door-check');
  });
}
