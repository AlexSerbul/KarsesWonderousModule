import {MODULE_ID as ID} from "./settings.mjs";

const managed = item => item.getFlag?.(ID, "invisibilitySpell");
const active = item => managed(item) && !item.isExpired && !item.system?.expired;
let pending = Promise.resolve();
const enqueue = task => pending = pending.then(task).catch(error => console.error(ID + " | Invisibility", error));

export function invisibilityEffect(rank = 2) {
  const heightened = rank >= 4;
  return {name: "Spell Effect: Invisibility", type: "effect", img: "icons/creatures/magical/spirit-undead-ghost-blue.webp",
    system: {slug: "kwm-invisibility", level: {value: rank}, tokenIcon: {show: true},
      description: {value: "<p>Applies Invisible while active. Removing or expiring this effect ends the invisibility it applied. Ranks 2–3 end after a hostile action; rank 4 or higher persists. The GM handles hostile actions without an attack roll.</p>"},
      duration: {value: heightened ? 1 : 10, unit: "minutes", expiry: "turn-start", sustained: false},
      rules: [{key: "GrantItem", uuid: "Compendium.pf2e.conditionitems.Item.zJxUflt9np0q4yML", inMemoryOnly: true}]},
    flags: {[ID]: {invisibilitySpell: {rank, endsOnHostileAction: !heightened}}}};
}

export async function endHostileInvisibility(actor) {
  const ids = (actor?.itemTypes?.effect ?? []).filter(item => active(item) && managed(item).endsOnHostileAction).map(item => item.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
}

export function installInvisibility() {
  const authority = () => game.user.isGM && game.users.activeGM?.id === game.user.id;
  const spellCast = message => message.item?.type === "spell" && message.item.slug === "invisibility"
    && !(message.rolls?.length) && (!message.flags?.pf2e?.context?.type || message.flags.pf2e.context.type === "spell-cast");
  Hooks.on("preCreateChatMessage", message => {
    if (!game.settings.get(ID, "stealthEnabled") || !spellCast(message)) return;
    if (!game.users.activeGM) ui.notifications.warn("Invisibility automation needs an active GM.");
    // Snapshot on the casting client: the GM's own current targets are irrelevant.
    message.updateSource({["flags." + ID + ".invisibilityCastTargets"]:
      Array.from(game.user.targets ?? []).map(token => (token.document ?? token).uuid)});
  });
  Hooks.on("createChatMessage", message => {
    if (!authority() || !game.settings.get(ID, "stealthEnabled") || !spellCast(message)) return;
    return enqueue(async () => {
      if (message.getFlag(ID, "invisibilityCastProcessed")) return;
      const targets = message.getFlag(ID, "invisibilityCastTargets") ?? [];
      if (targets.length !== 1) {
        ui.notifications.warn("Karses Wonderful Module: target exactly one creature before casting Invisibility. No effect was applied.");
        return;
      }
      const target = await fromUuid(targets[0]);
      if (!target?.actor?.isOfType?.("creature")) return;
      const rank = Number(message.flags?.pf2e?.origin?.castRank ?? message.item.rank ?? 2);
      if (!Number.isInteger(rank) || rank < 2 || rank > 10) return;
      const source = message.uuid ?? message.id;
      if ((target.actor.itemTypes?.effect ?? []).some(item => managed(item)?.source === source)) {
        await message.setFlag(ID, "invisibilityCastProcessed", true); return;
      }
      const effect = invisibilityEffect(rank);
      effect.flags[ID].invisibilitySpell.source = message.uuid ?? message.id;
      await target.actor.createEmbeddedDocuments("Item", [effect]);
      await message.setFlag(ID, "invisibilityCastProcessed", true);
    });
  });
}
