import {MODULE_ID as ID} from '../settings.mjs';
import {degreeOfSuccess,knownDegreeAdjustments} from '../stealth-rules.mjs';
import {naturalResult} from '../stealth.mjs';
import {hazardDisableMethods} from './traps.mjs';
import {recordDoorCheck} from './presentation.mjs';
import {doorStamp} from './service.mjs';
/** Private DCs stay here. Players receive an action plan and a one-use correlation ticket only. */
export class DoorRollBroker {
 constructor(service){this.service=service;this.tickets=new Map();}
 async issue(request,user){
  const {wall,token,config,actions}=await this.service.resolve(request,user);
  if(!['peek','pick','force','disable'].includes(request.action)||!actions.includes(request.action)||request.stamp!==doorStamp(wall))throw Error('Door changed; reopen the menu.');
  const hazard=request.action==='disable'&&config.hazardUuid?await fromUuid(config.hazardUuid):null;
  const methods=hazard?hazardDisableMethods(hazard):[];
  const method=request.action==='disable'&&hazard?(request.method?methods.find(m=>m.id===request.method):methods.length===1?methods[0]:null):null;
  if(request.action==='disable'&&hazard&&!method)throw Error('Choose a supported hazard disabling method.');
  if(method){const rank=token.actor.getStatistic?.(method.skill)?.rank;if(Number.isFinite(rank)&&rank<method.minRank)throw Error('This creature does not meet the hazard’s skill proficiency requirement.');}
  const dc=method?.dc??(request.action==='force'?config.forceDC??config.lockDC:request.action==='pick'?config.lockDC:request.action==='disable'?config.disableDC:null);
  if(request.action!=='peek'&&!Number.isFinite(dc))throw Error('No valid door check DC is configured.');
  for(const [key,ticket] of this.tickets)if(ticket.expires<Date.now()||ticket.token===token.uuid&&ticket.user===user.id)this.tickets.delete(key);
  const id=foundry.utils.randomID();
  this.tickets.set(id,{user:user.id,token:token.uuid,wall:wall.uuid,action:request.action,stamp:request.stamp,revision:config.revision,dc,method,hazard,expires:Date.now()+300000});
  if(this.tickets.size>500)this.tickets.delete(this.tickets.keys().next().value);
  return {ticket:id,action:request.action,token:token.uuid,wall:wall.uuid,config:{clientTicket:id,jammed:!!config.jammed,clientOptions:(hazard?.getSelfRollOptions?.('target')??[]).filter(o=>typeof o==='string'&&o.startsWith('target:')&&!o.includes(':dc:')),...(method?{clientMethod:{id:method.id,skill:method.skill,minRank:method.minRank,traits:method.traits}}:{})}};
 }
 async resolve(action,token,wall,config,user,methodId,request){
  const ticket=this.tickets.get(request?.ticket);
  if(!ticket||ticket.expires<Date.now()||ticket.user!==user.id||ticket.token!==token.uuid||ticket.wall!==wall.uuid||ticket.action!==action||ticket.stamp!==request.stamp||ticket.stamp!==doorStamp(wall)||ticket.revision!==config.revision||ticket.method?.id!==(methodId||undefined))throw Error('Door roll request expired or changed; try again.');
  const message=await fromUuid(request.check),context=message?.flags?.pf2e?.context,roll=message?.rolls?.[0];
  if(context?.type!=='skill-check'||message?.author?.id!==user.id||!roll||!Number.isFinite(roll.total)||context?.kwmDoorTicket!==request.ticket||context.actor!==token.actor.id||!context.options?.includes('door:'+action)||context.dc)throw Error('Invalid player door check.');
  if(action==='peek'&&(!message.blind||!message.whisper?.length||!message.whisper.every(id=>game.users.get(id)?.isGM)))throw Error('Peeking requires a blind Stealth roll.');
  if(action!=='peek'&&(message.blind||message.whisper?.length))throw Error('This door action requires a public roll.');
  if(ticket.method){const current=hazardDisableMethods(ticket.hazard).find(m=>m.id===ticket.method.id),rank=token.actor.getStatistic?.(ticket.method.skill)?.rank;if(!current||current.dc!==ticket.method.dc||current.minRank!==ticket.method.minRank||Number.isFinite(rank)&&rank<ticket.method.minRank)throw Error('Hazard or creature changed while rolling; try again.');}
  this.tickets.delete(request.ticket);
  if(action==='peek'){await game.modules.get(ID).api?.assessStealth?.(message,token);return {roll,message,degree:-1};}
  const natural=naturalResult(roll),adjustments=doorDegreeAdjustments(context,roll,ticket.dc,natural);
  const degree=degreeOfSuccess(roll.total,ticket.dc,natural,adjustments);
  await recordDoorCheck(message,{action,name:ticket.hazard?.name??'Door',hazardUuid:ticket.hazard?.uuid,total:roll.total,dc:ticket.dc,degree});
  return {roll,message,degree,...(action==='disable'?{disableDC:ticket.dc}:{})};
 }
}
/** Native Check.roll discards adjustments when no DC is supplied. Replay its predicate/reduction using the private DC. */
export function doorDegreeAdjustments(context,roll,dc,natural){
 const post=[`check:total:${roll.total}`,`check:total:natural:${natural}`,`check:roll:total:natural:${natural}`,...(Number.isFinite(dc)?[`check:total:delta:${roll.total-dc}`]:[])];
 const result={};
 for(const adjustment of context.kwmDoorAdjustments??[]){
  const options=new Set([...post,...(adjustment.options??context.options??[])]);
  if(adjustment.predicate?.length){if(!game.pf2e.Predicate)throw Error('Native degree-adjustment predicate unavailable.');if(!new game.pf2e.Predicate(adjustment.predicate).test(options))continue;}
  Object.assign(result,adjustment.adjustments);
 }
 if(!knownDegreeAdjustments(result))throw Error('Unsupported degree adjustment; GM review required.');
 return result;
}
