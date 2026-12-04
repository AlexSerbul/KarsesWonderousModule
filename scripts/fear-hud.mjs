import {MODULE_ID as ID} from './settings.mjs';
import {installGMRequests} from './gm-requests.mjs';
import {FearActions,FEAR_ACTIONS,actionFeat,fearSummary} from './fear-actions.mjs';
import {escapeHTML as escape,renderChatResult} from './stealth-ui.mjs';
export function installFearActions(){
  const service=new FearActions();let queue=Promise.resolve(),authority=Promise.resolve();
  const request=installGMRequests({requestFlag:'fearRequest',replyType:'kwm-fear-result',label:'Feat action',handle:(payload,user)=>{
    const task=authority.catch(()=>{}).then(()=>handle(payload,user));authority=task;return task;
  }});
  function handle(payload,user){
    if(payload.op==='use')return service.use(payload,user);
    if(payload.op==='fortitude'&&user.isGM)return service.fortitude(game.messages.get(payload.message),payload.target);
    if(payload.op==='correct'&&user.isGM)return service.correct(game.messages.get(payload.message),payload.target,payload.degree);
    throw Error('Invalid feat action request');
  }
  Hooks.on('renderChatMessageHTML',(message,html)=>{
    const root=html?.nodeType===1?html:html?.[0],data=message.getFlag?.(ID,'fearAction');if(!root||!data||message.flags?.pf2e?.context?.isReroll)return;
    renderChatResult(root,fearSummary(data.rows),'.kwm-fear-results');
    for(const button of root.querySelectorAll('[data-kwm-fortitude], [data-kwm-fear-review]')){
      if(!game.user.isGM){button.remove();continue;}
      button.addEventListener('click',async()=>{
        let degree;if(button.dataset.kwmFearReview){degree=await foundry.applications.api.DialogV2.wait({window:{title:'GM review — Disturbing Knowledge'},content:'<p>Verify target-specific modifiers and choose this target’s final degree. This applies conditions once; it does not create an override.</p><select name="degree"><option value="0">Critical Failure</option><option value="1">Failure</option><option value="2">Success</option><option value="3">Critical Success</option></select>',buttons:[{action:'apply',label:'Apply',callback:(_e,_b,dialog)=>Number(dialog.element.querySelector('[name="degree"]').value)},{action:'cancel',label:'Cancel'}]});if(!Number.isInteger(degree))return;}
        button.disabled=true;queue=queue.catch(()=>{}).then(()=>request({op:degree===undefined?'fortitude':'correct',message:message.id,target:button.dataset.kwmFortitude??button.dataset.kwmFearReview,degree})).catch(error=>ui.notifications.error(error.message)).finally(()=>{button.disabled=false;});
      });
    }
  });
  Hooks.on('renderSkillsSidebarPF2eHUD',(app,html)=>{
    const root=html?.nodeType===1?html:html?.[0];if(!root||!game.modules.get('pf2e-hud')?.active)return;
    for(const [action,config] of Object.entries(FEAR_ACTIONS)){
      const feat=actionFeat(app.actor,action);if(!feat||root.querySelector(`[data-kwm-fear-action="${action}"]`))continue;
      if([...root.querySelectorAll('[data-item-uuid], [data-uuid], [data-slug]')].some(node=>node.dataset.slug===action||String(node.dataset.itemUuid??node.dataset.uuid??'').endsWith('.'+config.feat)))continue;
      const header=root.querySelector(`header [data-slug="${config.skill}"]`)?.closest('header');if(!header)continue;
      const row=document.createElement('div');row.className='item action';row.dataset.kwmFearAction=action;row.dataset.filterValue=config.skill+' '+config.name.toLowerCase();
      row.innerHTML=`<div class="image"><img src="${escape(feat.img??'icons/sundries/books/book-red-exclamation.webp')}" alt=""></div><div class="name"><a role="button" tabindex="0">${config.name} <span class="action-glyph">${config.cost===2?'2':'1'}</span></a></div>`;
      row.querySelector('img').addEventListener('click',event=>{event.stopPropagation();feat.sheet.render(true);});let busy=false;
      const use=async event=>{
        event.preventDefault();event.stopPropagation();if(busy)return;
        const matches=Array.from(canvas.scene?.tokens??[]).filter(token=>token.actor?.uuid===app.actor.uuid),controlled=(canvas.tokens?.controlled??[]).map(token=>token.document).filter(token=>matches.includes(token)),source=controlled.length===1?controlled[0]:matches.length===1?matches[0]:null;
        if(!source)return ui.notifications.warn('Control this actor’s scene token');
        busy=true;try{let language;
        if(action==='scare-to-death'){
          const languages=Array.from(app.actor.languages??app.actor.system?.details?.languages?.value??[]);
          language=await foundry.applications.api.DialogV2.wait({window:{title:'Scare to Death — language'},content:'<select name="language">'+languages.map(value=>`<option value="${escape(value)}">${escape(value)}</option>`).join('')+'<option value="">No spoken language (–4)</option></select>',buttons:[{action:'use',label:'Continue',callback:(_e,_b,dialog)=>dialog.element.querySelector('[name="language"]').value},{action:'cancel',label:'Cancel'}]});
          if(language!==''&&!languages.includes(language))return;
        }
        await request({op:'use',action,source:source.uuid,targets:[...game.user.targets].map(token=>token.document.uuid),language});}catch(error){ui.notifications.warn(error.message);}finally{busy=false;}
      };
      row.querySelector('a').addEventListener('click',use);row.querySelector('a').addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key))use(event);});
      let last=header;while(last.nextElementSibling&&last.nextElementSibling.tagName!=='HEADER')last=last.nextElementSibling;last.after(row);
    }
  });
  const module=game.modules.get(ID);module.api={...module.api,fearActions:{request}};
}
