import {MODULE_ID as ID} from './settings.mjs';
import {degreeOfSuccess} from './stealth-rules.mjs';
import {detectionState} from './stealth.mjs';
import {prepareScentObserver,lookupHearing} from './scent.mjs';
import {prepareVisualSeek,seekReach} from './seek.mjs';
import {senseDistance} from './stealth-senses.mjs';
import {escapeHTML as escape} from './stealth-ui.mjs';
export const FEAR_ACTIONS={
  'disturbing-knowledge':{name:'Disturbing Knowledge',skill:'occultism',rank:3,cost:2,immunity:86400,feat:'hkSuxXOc9qBleJbd',traits:['emotion','fear','mental']},
  'scare-to-death':{name:'Scare to Death',skill:'intimidation',rank:4,cost:1,immunity:60,feat:'mZttsiWl1ql5NvrH',traits:['emotion','fear','incapacitation']}
};
const outcomes=['criticalFailure','failure','success','criticalSuccess'];
export function actionFeat(actor,action){
  const config=FEAR_ACTIONS[action];if(!actor||!config)return null;
  const items=actor.isOfType?.('character')?actor.itemTypes?.feat:[...(actor.itemTypes?.feat??[]),...(actor.itemTypes?.action??[])];
  return (items??[]).find(item=>(item.slug??item.system?.slug)===action||String(item.sourceId??item._stats?.compendiumSource??'').endsWith('.'+config.feat))??null;
}
export function fearOutcome(action,degree,fortitude){
  if(action==='disturbing-knowledge')return degree===3?{frightened:1,timed:'confused'}:degree===2?{frightened:1}:degree===0?{selfFrightened:1}:{};
  return degree===3?fortitude===undefined?{fortitude:true}:fortitude===0?{dead:true}:{frightened:2,timed:'fleeing'}:degree===2?{frightened:2}:degree===1?{frightened:1}:{};
}
function immune(actor,traits){return (actor.system?.attributes?.immunities??[]).some(entry=>traits.includes(entry.type)&&!(entry.exceptions?.length));}
function temporary(actor,action){return (actor.itemTypes?.effect??[]).some(item=>item.getFlag?.(ID,'fearImmunity')===action&&!item.isExpired&&(item.getFlag(ID,'fearImmunityUntil')??0)>game.time.worldTime);}
async function frightened(actor,value){const condition=actor.getCondition?.('frightened'),current=condition?.value??condition?.system?.value?.value??0;if(current<value)await actor.increaseCondition('frightened',{value:value-current});}
async function effect(actor,name,duration,rules=[],flags={}){
  await actor.createEmbeddedDocuments('Item',[{name,type:'effect',img:'icons/sundries/books/book-red-exclamation.webp',system:{level:{value:0},duration:{...duration,expiry:'turn-start',sustained:false},start:{value:game.time.worldTime,initiative:game.combat?.combatant?.initiative??null},rules},flags:{[ID]:flags}}]);
}
export async function applyFearOutcome(source,target,action,result){
  if(result.selfFrightened)await frightened(source.actor,1);
  if(result.frightened)await frightened(target.actor,result.frightened);
  if(result.timed){const condition=game.pf2e.ConditionManager.getCondition(result.timed),uuid=condition.sourceId??condition._stats?.compendiumSource??'Compendium.pf2e.conditionitems.Item.'+condition.id;
    await effect(target.actor,FEAR_ACTIONS[action].name+': '+result.timed,{value:1,unit:'rounds'},[{key:'GrantItem',uuid,inMemoryOnly:true}]);}
  if(result.dead&&!immune(target.actor,['death']))await target.actor.toggleStatusEffect('dead',{active:true,overlay:true});
}
export function fearSummary(rows){const labels=['Critical Failure','Failure','Success','Critical Success'];return '<section class="kwm-fear-results">'+rows.map(row=>`<p><strong>${escape(row.name)}</strong>: ${labels[row.degree]??''} — ${escape(row.result)}${row.fortitudePending?` <button type="button" data-kwm-fortitude="${escape(row.token)}">Fortitude save</button>`:''}${row.review?` <button type="button" data-kwm-fear-review="${escape(row.token)}"><strong>GM review required</strong></button>`:''}</p>`).join('')+'</section>';}
async function nativeRoll(statistic,args){let message,outcome;const roll=await statistic.check.roll({...args,skipDialog:false,messageMode:'public',rollMode:'publicroll',callback:(_roll,result,created)=>{outcome=result;message=created;}});return roll?{roll,message,degree:Number.isInteger(roll.degreeOfSuccess)?roll.degreeOfSuccess:outcomes.indexOf(outcome)}:null;}
export function sharedDegree(roll,dc,adjustments={}){
  const natural=roll.naturalResult??roll.dice?.find(die=>die.faces===20)?.results?.find(result=>result.active!==false)?.result;
  if(!Number.isFinite(natural))throw Error('Native d20 result unavailable');
  const degree=degreeOfSuccess(roll.total,dc,natural);
  for(const key of ['all',...outcomes]){const change=adjustments[key];if(!change?.amount||!change.label||key!=='all'&&outcomes.indexOf(key)!==degree)continue;
    if(degree===3&&change.amount===1||degree===0&&change.amount===-1)continue;
    return typeof change.amount==='number'?Math.max(0,Math.min(3,degree+change.amount)):outcomes.indexOf(change.amount);
  }return degree;
}
export class FearActions {
  constructor({mutualPerception,hearing=lookupHearing}={}){
    this.hearing=hearing;
    this.mutualPerception=mutualPerception??(async(source,target)=>{
      prepareVisualSeek(source);prepareVisualSeek(target);await prepareScentObserver(source,[target],{includeHearing:true});await prepareScentObserver(target,[source],{includeHearing:true});
      return seekReach(source,target,{body3D:true}).reachable&&seekReach(target,source,{body3D:true}).reachable&&!['undetected','unnoticed'].includes(detectionState(source,target))&&!['undetected','unnoticed'].includes(detectionState(target,source));
    });
  }
  async resolve(request,user){
    const config=FEAR_ACTIONS[request.action];if(!config)throw Error('Unknown feat action');
    const source=await fromUuid(request.source);
    if(!user?.active||!source?.actor?.isOfType?.('creature')||source.parent?.id!==canvas.scene?.id||!user.isGM&&!source.actor.testUserPermission(user,'OWNER'))throw Error('Control an owned creature on the current scene');
    const feat=actionFeat(source.actor,request.action),statistic=source.actor.getStatistic(config.skill);
    if(!feat||source.actor.isOfType('character')&&(!Number.isInteger(statistic?.rank)||statistic.rank<config.rank))throw Error('This character needs '+config.name+' and its required proficiency');
    const ids=[...new Set(request.targets??[])];if(!ids.length||ids.length>100)throw Error('Select valid enemy targets');
    if(ids.length>1&&(request.action!=='disturbing-knowledge'||statistic.rank<4))throw Error('Only legendary Disturbing Knowledge can affect multiple targets');
    const targets=await Promise.all(ids.map(uuid=>fromUuid(uuid)));
    for(const target of targets){
      if(!target?.actor?.isOfType?.('creature')||target.parent?.id!==source.parent.id||target.actor.uuid===source.actor.uuid)throw Error('Select other creatures on this scene');
      const distance=senseDistance(source.object,target.object);if(distance===null||distance>30)throw Error(target.name+' is not within 30 feet');
      if(request.action==='disturbing-knowledge'&&source.actor.isAllyOf?.(target.actor))throw Error('Disturbing Knowledge targets enemies');
      if(temporary(target.actor,request.action))throw Error(target.name+' is temporarily immune to '+config.name);
      if(immune(target.actor,[...config.traits,'mental']))throw Error(target.name+' is immune to this fear effect');
      if(request.action==='scare-to-death'){
        if(target.actor.modeOfBeing!=='living')throw Error('Scare to Death requires a living target');
        if(!await this.mutualPerception(source,target))throw Error('Both creatures must be able to sense or observe each other');
      }
    }return {source,targets,config,feat,statistic};
  }
  async use(request,user){
    const {source,targets,config,feat,statistic}=await this.resolve(request,user);
    const options=['action:'+request.action,...config.traits.map(trait=>'item:trait:'+trait)];
    const will=target=>(target.actor.getStatistic('will')?.withRollOptions?.({origin:source.actor,extraRollOptions:options})??target.actor.getStatistic('will'))?.dc?.value;
    if(targets.some(target=>!Number.isFinite(will(target))))throw Error('Native Will DC unavailable');
    const modifiers=[];
    if(request.action==='scare-to-death'){
      const languages=Array.from(source.actor.languages??source.actor.system?.details?.languages?.value??[]);
      if(request.language!==''&&!languages.includes(request.language))throw Error('Choose a language this creature can speak');
      const understood=Array.from(targets[0].actor.languages??targets[0].actor.system?.details?.languages?.value??[]).includes(request.language);
      if(!understood||this.hearing(targets[0],source)?.reachable!==true)modifiers.push(new game.pf2e.Modifier({slug:'scare-to-death-unintelligible',label:'Cannot hear or understand',modifier:-4,type:'circumstance'}));
    }
    const result=await nativeRoll(statistic,{token:source,target:targets[0].actor,item:feat,action:request.action,title:config.name,dc:{slug:'will',value:will(targets[0]),visible:false},modifiers,traits:config.traits,extraRollOptions:options});
    if(!result)return {cancelled:true};if(!result.message?.update)throw Error('A native chat message is required to apply this action safely');await this.resolve(request,user);const rows=[];
    for(let index=0;index<targets.length;index++){
      const target=targets[index],degree=index===0?result.degree:sharedDegree(result.roll,will(target),result.message?.flags?.pf2e?.context?.dosAdjustments);
      if(degree<0||degree>3)throw Error('Native degree of success unavailable');
      const conditional=index>0&&/target:|check:outcome/.test(JSON.stringify([result.message?.flags?.pf2e?.modifiers,source.actor.synthetics?.degreeOfSuccessAdjustments]));
      const row={name:target.name,token:target.uuid,degree,result:'Unaffected'};
      await effect(target.actor,'Immunity: '+config.name,{value:config.immunity/60,unit:'minutes'},[],{fearImmunity:request.action,fearImmunityUntil:game.time.worldTime+config.immunity});
      if(conditional){row.result='Target-specific modifiers';row.review=true;rows.push(row);continue;}
      const outcome=fearOutcome(request.action,degree);
      if(outcome.fortitude){row.fortitudePending=true;row.result='Fortitude save required';}
      else {await applyFearOutcome(source,target,request.action,outcome);row.result=outcome.selfFrightened?'User frightened 1':outcome.frightened?'Frightened '+outcome.frightened+(outcome.timed?'; '+outcome.timed+' 1 round':''):'Unaffected';}
      rows.push(row);
    }
    if(result.message?.update)await result.message.update({flavor:(result.message.flavor??'')+fearSummary(rows),[`flags.${ID}.fearAction`]:{action:request.action,source:source.uuid,fortitudeDC:request.action==='scare-to-death'?source.actor.getStatistic('intimidation')?.dc?.value:null,rows}});
    if(rows.some(row=>row.fortitudePending))await this.fortitude(result.message,rows[0].token);
    return {ok:true};
  }
  async fortitude(message,targetUuid){
    const data=message?.getFlag?.(ID,'fearAction');if(!data||data.action!=='scare-to-death'||message.flags?.pf2e?.context?.isReroll)return;
    const row=data.rows.find(row=>row.token===targetUuid&&row.fortitudePending);if(!row)return;
    const source=await fromUuid(data.source),target=await fromUuid(targetUuid);
    if(!source?.actor||!target?.actor)throw Error('The original creatures are no longer available');
    const feat=actionFeat(source.actor,data.action),dc=data.fortitudeDC;if(!feat)throw Error('The source feat is no longer available');
    if(!Number.isFinite(dc))throw Error('Native Intimidation DC unavailable');
    const result=await nativeRoll(target.actor.getStatistic('fortitude'),{token:target,origin:source.actor,item:feat,title:'Scare to Death — Fortitude',dc:{value:dc,visible:false},traits:['incapacitation'],extraRollOptions:['action:scare-to-death','item:trait:incapacitation']});
    if(!result)return;if(result.degree<0||result.degree>3)throw Error('Native Fortitude degree unavailable');
    const outcome=fearOutcome(data.action,3,result.degree);await applyFearOutcome(source,target,data.action,outcome);
    row.fortitudePending=false;row.result=outcome.dead?immune(target.actor,['death'])?'Immune to death':'Dead':'Frightened 2; fleeing 1 round';
    const flavor=(message.flavor??'').replace(/<section class="kwm-fear-results">[\s\S]*?<\/section>/,'');
    await message.update({flavor:flavor+fearSummary(data.rows),[`flags.${ID}.fearAction`]:data});
  }
  async correct(message,targetUuid,degree){
    const data=message?.getFlag?.(ID,'fearAction'),row=data?.rows.find(row=>row.token===targetUuid&&row.review);
    if(!row||message.flags?.pf2e?.context?.isReroll||!Number.isInteger(degree)||degree<0||degree>3)return;
    const source=await fromUuid(data.source),target=await fromUuid(targetUuid);await applyFearOutcome(source,target,data.action,fearOutcome(data.action,degree));
    row.degree=degree;row.review=false;row.result='GM correction applied';
    await message.update({flavor:(message.flavor??'').replace(/<section class="kwm-fear-results">[\s\S]*?<\/section>/,'')+fearSummary(data.rows),[`flags.${ID}.fearAction`]:data});
  }
}
