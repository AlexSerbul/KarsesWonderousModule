const states = new Set(["observed", "concealed", "hidden", "undetected", "unnoticed"]);
const rank = {observed: 0, concealed: 1, hidden: 2, undetected: 3, unnoticed: 4};
export function calculatedState(record) {return record?.calculated?.state ?? (record?.manual ? "observed" : record?.state) ?? "observed";}
export function overrideState(record) {return record?.override?.active ? record.override.state : record?.manual && !record.override ? record.state : null;}
export function effectiveRecordState(record) {return overrideState(record) ?? record?.appliedState ?? calculatedState(record);}
function transition(previous, next, cause, at) {
  const from = effectiveRecordState(previous), to = effectiveRecordState(next);
  return from !== to ? {from, to, cause, at} : previous?.transition ?? null;
}
export function calculateRecord(previous = {}, state, {source = "calculation", causes = [], rollId = null,
  newAction = false, invalidateStealth = false, naturalObserved = false, at = Date.now(), review = false, apply = true, reviewFingerprint = null} = {}) {
  if (!states.has(state)) throw Error("Invalid calculated detection state");
  const override = previous.override ?? (previous.manual ? {active: true, state: previous.state, at} : {active: false});
  const oldStealth = previous.stealth ?? {}, changedRoll = newAction && rollId !== oldStealth.rollId;
  let stealth = {...oldStealth};
  if (rollId && (newAction || !stealth.rollId)) stealth.rollId = rollId;
  if (changedRoll || newAction) stealth.valid = !["observed", "concealed"].includes(state);
  if (invalidateStealth || naturalObserved || newAction && state === "observed") stealth = {...stealth, valid: false, invalidatedAt: at, invalidatedBy: source};
  const correction = newAction ? null : previous.correction && {...previous.correction,
    active: naturalObserved ? false : previous.correction.active};
  let discoveryState = newAction ? null : previous.discoveryState ?? (previous.source === "seek" ? calculatedState(previous) : null);
  if (source === "seek" && (!discoveryState || rank[state] < rank[discoveryState])) discoveryState = state;
  const activeCauses = causes.map(cause => cause.type === "stealth" ? {...cause, active: stealth.valid !== false} : cause);
  if (correction?.active && !activeCauses.some(cause => cause.type === "gm-correction")) activeCauses.push({type: "gm-correction", state: correction.state});
  const fingerprint = reviewFingerprint ?? previous.reviewFingerprint ?? null;
  const suppressed = !newAction && fingerprint && previous.reviewDismissedFingerprint === fingerprint;
  const next = {...previous, reviewFingerprint: fingerprint, reviewDismissedFingerprint: newAction ? null : previous.reviewDismissedFingerprint, calculated: {state, causes: activeCauses, at, transition: calculatedState(previous) !== state
    ? {from: calculatedState(previous), to: state, cause: source, at} : previous.calculated?.transition ?? null}, override, manual: !!override.active,
    source, review: !!review && !suppressed, revision: (previous.revision ?? 0) + 1, stealth, correction, discoveryState};
  if (!apply) next.appliedState = previous.appliedState ?? calculatedState(previous); else delete next.appliedState;
  next.state = effectiveRecordState(next); next.transition = transition(previous, next, source, at);
  return next;
}
export function overrideRecord(previous = {}, state, {at = Date.now()} = {}) {
  if (!states.has(state)) throw Error("Invalid override state");
  const next = {...previous, calculated: previous.calculated ?? {state: calculatedState(previous), causes: [], at},
    override: {active: true, state, at}, manual: true, revision: (previous.revision ?? 0) + 1};
  next.state = state; next.transition = transition(previous, next, "gm-override", at); return next;
}
export function clearOverrideRecord(previous, {at = Date.now()} = {}) {
  const next = {...previous, calculated: previous.calculated ?? {state: calculatedState(previous), causes: [], at},
    override: {active: false}, manual: false, manualVisibility: false, visibilityKey: null, revision: (previous.revision ?? 0) + 1};
  delete next.appliedState;
  next.state = calculatedState(next); next.transition = transition(previous, next, "override-disabled", at); return next;
}
export function correctRecord(previous, state, expectedRevision, {at = Date.now()} = {}) {
  if ((previous?.revision ?? 0) !== expectedRevision) return {stale: true, record: previous};
  const next = calculateRecord(previous, state, {source: "gm-correction", invalidateStealth: true,
    causes: [...(previous?.calculated?.causes ?? []).filter(cause => cause.type !== "gm-correction"), {type: "gm-correction", state}], at});
  next.correction = {state, active: true, at}; next.discoveryState = state; next.reviewDismissedFingerprint = previous?.reviewFingerprint ?? null;
  return {stale: false, record: next};
}
export function obsoleteStealth(record, rollId) {
  return !!record?.stealth?.rollId && (record.stealth.rollId !== rollId || record.stealth.valid === false);
}
