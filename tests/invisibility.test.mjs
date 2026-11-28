import {test} from "node:test";
import assert from "node:assert/strict";
import {invisibilityEffect, endHostileInvisibility} from "../scripts/invisibility.mjs";
import {targetConditionOptions} from "../scripts/stealth-conditions.mjs";
const ID = "multi-point-token-vision";

test("only low-rank module spell effects end after a hostile action", async () => {
  const effects = [2, 4].map(rank => {const data = invisibilityEffect(rank); return {...data, id: String(rank), getFlag: (id, key) => data.flags[id]?.[key]};});
  effects.push({id: "manual", getFlag: () => null});
  const removed = [];
  const actor = {itemTypes: {effect: effects}, async deleteEmbeddedDocuments(type, ids) {removed.push(...ids);}};
  await endHostileInvisibility(actor);
  assert.deepEqual(removed, ["2"]);
  assert.equal(effects[1].flags[ID].invisibilitySpell.rank, 4);
});

test("Concealed attack options replace invisibility for See the Unseen without granting off-guard", () => {
  const options = targetConditionOptions(["target:condition:invisible", "target:condition:hidden", "other"], "concealed", {seeInvisible: true});
  assert.deepEqual([...options].sort(), ["other", "target:condition:concealed"]);
  assert.equal(options.has("target:condition:off-guard"), false);
});
