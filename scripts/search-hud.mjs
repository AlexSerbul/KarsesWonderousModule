import {MODULE_ID as ID} from './settings.mjs';
const SEARCH='Compendium.pf2e.actionspf2e.Item.TiNDYUGlMmxzxBYU';
/** Thin PF2e HUD adapter: the host owns all checks and detection records. */
export function installSearchHUD(){
  Hooks.on('renderSkillsSidebarPF2eHUD',(app,html)=>{
    const root=html?.nodeType===1?html:html?.[0];
    if(!root || !game.modules.get('pf2e-hud')?.active || !game.settings.get(ID,'stealthEnabled')
      || game.settings.get(ID,'searchEnabled')===false || game.settings.get(ID,'seekEnabled')===false
      || root.querySelector('[data-kwm-search]'))return;
    const header=root.querySelector('header [data-slug="perception"]')?.closest('header');if(!header)return;
    const row=document.createElement('div');row.className='item action kwm-hud-search';row.dataset.kwmSearch='';row.dataset.filterValue='perception search';
    row.innerHTML='<div class="image"><img src="systems/pf2e/icons/actions/Passive.webp" alt=""></div><div class="name"><a role="button" tabindex="0">Search</a></div>';
    row.querySelector('img').addEventListener('click',async event=>{event.stopPropagation();const item=await fromUuid(SEARCH);item?.sheet?.render(true);});
    const button=row.querySelector('a');let busy=false;
    const use=async event=>{
      event.preventDefault();event.stopPropagation();if(busy)return;
      const actor=app.actor;
      if(!actor || !actor.isOwner && !game.user.isGM)return;
      const matches=Array.from(canvas.scene?.tokens??[]).filter(token=>token.actor?.uuid===actor.uuid);
      const controlled=(canvas.tokens?.controlled??[]).map(t=>t.document).filter(token=>matches.includes(token));
      const token=controlled.length===1?controlled[0]:matches.length===1?matches[0]:null;
      if(!token){ui.notifications.warn('Select this character’s token in the current scene to Search.');return;}
      busy=true;button.setAttribute('aria-disabled','true');
      try{await game.modules.get(ID).api.startSearch(token);}catch(error){ui.notifications.error(error.message);}
      finally{busy=false;button.removeAttribute('aria-disabled');}
    };
    button.addEventListener('click',use);button.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key))use(event);});
    let last=header;while(last.nextElementSibling && last.nextElementSibling.tagName!=='HEADER')last=last.nextElementSibling;
    last.after(row);
  });
}
