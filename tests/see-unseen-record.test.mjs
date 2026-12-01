import {test} from "node:test";
import assert from "node:assert/strict";
import {canSeeInvisibleRecord} from "../scripts/stealth.mjs";
import {calculateRecord, overrideRecord, correctRecord} from "../scripts/detection-records.mjs";
import {targetConditionOptions} from "../scripts/stealth-conditions.mjs";

test("See the Unseen replaces stale sensory states but preserves valid Stealth and GM decisions", () => {
  const sensory = calculateRecord({}, "undetected", {source: "sense-change"});
  assert.equal(canSeeInvisibleRecord(sensory), true);
  const stealth = calculateRecord(sensory, "undetected", {source: "sneak", rollId: "r1", newAction: true});
  assert.equal(canSeeInvisibleRecord(stealth), false);
  assert.equal(canSeeInvisibleRecord(overrideRecord(sensory, "undetected")), false);
  assert.equal(canSeeInvisibleRecord(correctRecord(sensory, "hidden", sensory.revision).record), false);
  assert.equal(canSeeInvisibleRecord(calculateRecord(stealth, "observed", {naturalObserved: true})), true);
  const options = targetConditionOptions(["target:condition:invisible", "target:condition:undetected"], "concealed", {seeInvisible: true});
  assert.deepEqual([...options], ["target:condition:concealed"]);
});
