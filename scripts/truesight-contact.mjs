import {sensoryContactKey} from './sensory-path.mjs';
const contacts=new WeakMap();
const doc=t=>t?.document??t;
export function truesightConfirmed(observer,subject){
 observer=doc(observer);subject=doc(subject);
 const module=globalThis.game?.modules?.get?.('karses-pf2e-automations');
 return module?.active===true&&module.api?.truesight?.confirmed?.(observer,subject)===true;
}
export function rememberTruesightVisual(observer,subject,visible){
 observer=doc(observer);subject=doc(subject);if(!observer||!subject)return;
 let targets=contacts.get(observer);if(!targets)contacts.set(observer,targets=new WeakMap());
 targets.set(subject,{key:sensoryContactKey(subject,observer),visible:visible===true});
}
export function truesightVisual(observer,subject){
 observer=doc(observer);subject=doc(subject);
 const contact=contacts.get(observer)?.get(subject);
 return contact?.visible===true&&contact.key===sensoryContactKey(subject,observer);
}
