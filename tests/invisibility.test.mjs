import {test} from "node:test";
import assert from "node:assert/strict";
import {targetConditionOptions} from "../scripts/stealth-conditions.mjs";
test("Concealed attack options replace invisibility for See the Unseen without granting off-guard", () => {
  const options = targetConditionOptions(["target:condition:invisible", "target:condition:hidden", "other"], "concealed", {seeInvisible: true});
  assert.deepEqual([...options].sort(), ["other", "target:condition:concealed"]);
  assert.equal(options.has("target:condition:off-guard"), false);
});
