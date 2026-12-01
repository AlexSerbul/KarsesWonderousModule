import {test} from "node:test";
import assert from "node:assert/strict";
import {calculateRecord, overrideRecord, clearOverrideRecord, correctRecord, calculatedState, obsoleteStealth} from "../scripts/detection-records.mjs";
test("discovery invalidates a roll for one observer; a new action is required to restore its stealth basis", () => {
  const original = calculateRecord({}, "undetected", {rollId: "sneak1", newAction: true, at: 1});
  const discovered = calculateRecord(original, "observed", {rollId: "sneak1", naturalObserved: true, source: "scene-update", at: 2});
  assert.equal(obsoleteStealth(discovered, "sneak1"), true); assert.equal(obsoleteStealth(original, "sneak1"), false);
  const fresh = calculateRecord(discovered, "hidden", {rollId: "hide2", newAction: true, at: 3});
  assert.equal(obsoleteStealth(fresh, "hide2"), false); assert.equal(obsoleteStealth(fresh, "sneak1"), true);
});
test("overrides do not modify calculated state or stealth validity; disabling applies the latest calculation", () => {
  const original = calculateRecord({}, "hidden", {rollId: "hide1", newAction: true, at: 1});
  const overridden = overrideRecord(original, "undetected", {at: 2});
  assert.equal(overridden.calculated, original.calculated); assert.equal(overridden.stealth, original.stealth);
  const updated = calculateRecord(overridden, "observed", {rollId: "hide1", naturalObserved: true, at: 3});
  assert.equal(updated.state, "undetected"); assert.equal(calculatedState(updated), "observed");
  const cleared = clearOverrideRecord(updated, {at: 4}); assert.equal(cleared.state, "observed"); assert.equal(cleared.manual, false);
});
test("corrections are authoritative calculated changes, invalidate old stealth, and reject stale revisions", () => {
  const record = calculateRecord({}, "undetected", {rollId: "s1", newAction: true, at: 1});
  assert.equal(correctRecord(record, "observed", record.revision - 1).stale, true);
  const corrected = correctRecord(record, "observed", record.revision, {at: 2}).record;
  assert.equal(corrected.manual, false); assert.equal(corrected.state, "observed"); assert.equal(obsoleteStealth(corrected, "s1"), true);
  assert.equal(correctRecord(corrected, "hidden", record.revision).stale, true);
});
test("simultaneous causes and latest state transition are retained independently of the override", () => {
  const record = calculateRecord({}, "hidden", {causes: [{type: "invisibility"}, {type: "geometry", cover: "standard"}], at: 100});
  assert.equal(record.calculated.causes.length, 2); assert.deepEqual(record.transition, {from: "observed", to: "hidden", cause: "calculation", at: 100});
  const same = calculateRecord(record, "hidden", {causes: record.calculated.causes, at: 200});
  assert.deepEqual(same.transition, record.transition);
  const next = calculateRecord(same, "observed", {source: "scene-update", at: 300});
  assert.equal(next.transition.from, "hidden"); assert.equal(next.transition.at, 300);
});

test("report-only calculation records a new baseline without applying it, and override release uses the latest baseline", () => {
  const hidden = calculateRecord({}, "hidden");
  const reportOnly = calculateRecord(hidden, "observed", {apply: false});
  assert.equal(reportOnly.calculated.state, "observed"); assert.equal(reportOnly.state, "hidden");
  const overridden = overrideRecord(reportOnly, "undetected");
  assert.equal(clearOverrideRecord(overridden).state, "observed");
});

test("dismissed uncertainty stays resolved until relevant inputs or the action change", () => {
  let record = calculateRecord({}, "hidden", {review: true, reviewFingerprint: "same", rollId: "one", newAction: true});
  record = {...record, review: false, reviewDismissedFingerprint: "same"};
  assert.equal(calculateRecord(record, "hidden", {review: true, reviewFingerprint: "same"}).review, false);
  assert.equal(calculateRecord(record, "hidden", {review: true, reviewFingerprint: "changed"}).review, true);
  assert.equal(calculateRecord(record, "hidden", {review: true, reviewFingerprint: "same", rollId: "two", newAction: true}).review, true);
});
test("a review correction updates the baseline without creating or removing an existing override", () => {
  const before = overrideRecord(calculateRecord({}, "hidden"), "observed");
  const result = correctRecord(before, "undetected", before.revision).record;
  assert.equal(result.override, before.override); assert.equal(result.calculated.state, "undetected");
  assert.equal(result.state, "observed"); assert.equal(clearOverrideRecord(result).state, "undetected");
});
