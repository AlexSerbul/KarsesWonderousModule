import {chainMethod} from './wrappers.mjs';
import {MODULE_ID as ID} from './settings.mjs';
import {prepareTargetingFlat,postTargetingFlat,flatChecksEnabled} from './flat-checks.mjs';
import {attackOutcomeHTML} from './stealth-ui.mjs';
const attempts=new Map();
export function wrapFlatRoll(original){return async function(check,context={},...args){if(game.modules?.get('karses-pf2e-automations')?.active||!flatChecksEnabled()||context.type!=='attack-roll'||context.isReroll||context.createMessage===false)return original.call(this,check,context,...args);const next={...context,kwmFlatAttempt:foundry.utils.randomID()};attempts.set(next.kwmFlatAttempt,next);try{return await original.call(this,check,next,...args);}finally{attempts.delete(next.kwmFlatAttempt);}};}
export function wrapFlatMessage(original) {
  return async function(data = {}, options = {}) {
    const context = data.flags?.pf2e?.context, live = attempts.get(context?.kwmFlatAttempt);
    if (!live || options.create === false || context.type !== "attack-roll" || context.isReroll) return original.call(this, data, options);
    const targeting = await prepareTargetingFlat(data, live, this);
    if (targeting) {
      const originalOutcome = context.outcome;
      data = targeting.data;
      if (targeting.snapshot.failed) {
        const result = {originalOutcome, outcome: live.outcome, margin: Number.isFinite(this.total) && Number.isFinite(context.dc?.value) ? this.total - context.dc.value : null};
        if (globalThis.document) {
          const fragment = document.createElement("div"); fragment.innerHTML = data.flavor ?? "";
          const degree = fragment.querySelector(".target-dc-result .degree-of-success");
          if (degree) degree.innerHTML = `Result: ${attackOutcomeHTML(result)}`;
          const notes = context.notes ?? [];
          fragment.querySelectorAll(".roll-note").forEach((node, index) => {
            if (notes[index]?.outcome?.length && !notes[index].outcome.includes(live.outcome)) node.remove();
          });
          data.flavor = fragment.innerHTML;
        }
        data.flags.pf2e.context.notes = (context.notes ?? []).filter(note => !note.outcome?.length || note.outcome.includes(live.outcome));
        const message = await original.call(this, data, options);
        await postTargetingFlat(targeting, message, data.speaker); return message;
      }
    }
    const publish = async (value, opts) => {
      const message = await original.call(this, value, opts);
      if (targeting) await postTargetingFlat(targeting, message, value.speaker);
      return message;
    };
    return publish(data,options);
  };
}
export function installAttackFlat(){Hooks.once('ready',()=>{const cls=CONFIG.Dice.rolls.find(c=>c.name==='CheckRoll');if(cls)chainMethod(cls.prototype,'toMessage',`CONFIG.Dice.rolls[${CONFIG.Dice.rolls.indexOf(cls)}].prototype.toMessage`,wrapFlatMessage);});}
