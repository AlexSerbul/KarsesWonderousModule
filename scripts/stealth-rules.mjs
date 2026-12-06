/** Observer-relative PF2e stealth decisions. No Foundry documents are mutated here. */
export const DETECTION_STATES = Object.freeze(["observed", "concealed", "hidden", "undetected", "unnoticed"]);
export const isUnseen = state => ["hidden", "undetected", "unnoticed"].includes(state);

export function stealthEffectName(data) {
  if (data.activity !== "avoid-notice") return "Stealth";
  if (data.phase === "exploration") return "Avoid Notice";
  const states = [...new Set(Object.values(data.observers ?? {}).map(entry => entry.state))];
  return states.length === 1
    ? `${states[0][0].toUpperCase()}${states[0].slice(1)} (Stealth)` : "Stealth (mixed detection)";
}

export function stealthAction(context) {
  if (context?.type !== "skill-check" || context.isReroll) return null;
  const options = new Set(context.options ?? []);
  return ["hide", "sneak", "avoid-notice"].find(action => options.has(`action:${action}`) || context.action === action) ?? null;
}

export function degreeOfSuccess(total, dc, natural, adjustments = null) {
  if (![total, dc].every(Number.isFinite)) throw new Error("A finite check total and DC are required");
  let degree = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
  if (natural === 20) degree++;
  if (natural === 1) degree--;
  degree=Math.max(0, Math.min(3, degree));
  const outcomes=['criticalFailure','failure','success','criticalSuccess'];
  // Consume PF2e's already-tested adjustment record with native precedence.
  for(const key of ['all',outcomes[degree]]){
    const adjustment=adjustments?.[key],amount=adjustment?.amount;
    if(!adjustment?.label||!amount||degree===3&&amount===1||degree===0&&amount===-1)continue;
    if([-1,1].includes(amount))return Math.max(0,Math.min(3,degree+amount));
    if(outcomes.includes(amount))return outcomes.indexOf(amount);
  }
  return degree;
}
export const knownDegreeAdjustments=adjustments=>!adjustments||!Object.keys(adjustments).length||Object.entries(adjustments).every(([key,value])=>
  ['all','criticalFailure','failure','success','criticalSuccess'].includes(key)&&(!value||typeof value==='object'&&!Object.keys(value).length
    ||typeof value.label==='string'&&[-1,0,1,'criticalFailure','failure','success','criticalSuccess'].includes(value.amount)));

/** Replace this roll's positive circumstance benefit; never stack cover with it. */
export function observerStealthTotal(total, modifiers, cover, action, maintainedCover = true, takeCoverBonus = 0) {
  if (action === "avoid-notice") return {total, coverBonus: 0};
  const active = (modifiers ?? []).filter(m => m.enabled !== false && !m.ignored && m.type === "circumstance"
    && Number.isFinite(m.modifier) && m.modifier > 0);
  const existing = Math.max(0, ...active.map(m => m.modifier));
  // Geometric cover already present in the roll must be replaced for this observer.
  // Unknown circumstance bonuses stay; named Cover/Take Cover benefits are removed first.
  const independent = Math.max(0, ...active.filter(m => !/\bcover\b/i.test(`${m.slug} ${m.label}`)).map(m => m.modifier));
  let geometric = cover === "greater" ? 4 : cover === "standard" ? 2 : 0;
  if (action === "hide" && geometric && takeCoverBonus === 4) geometric = 4;
  const bonus = action === "sneak" && !maintainedCover ? 0 : geometric;
  return {total: total - existing + Math.max(independent, bonus), coverBonus: bonus};
}

/** Return a dice-based proposal alongside advisory situational warnings. */
export function resolveStealth({action, previous = "observed", total, dc, natural, cover = "none",
  concealed = false, legendarySneak = false, invisible = false, specialSenses = [], foilSenses = false,
  precautions = false, preciseSense = false, issues = [],degreeAdjustments=null}) {
  if (!["hide", "sneak", "avoid-notice"].includes(action) || !DETECTION_STATES.includes(previous)) throw new Error("Invalid stealth state");
  const review = [...issues];
  const senses = specialSenses.filter(sense => sense.inRange !== false && sense.applicable !== false && sense.acuity !== "vague");
  const located = senses.filter(sense => sense.acuity === "imprecise" && sense.inRange === true && sense.applicable === true && !sense.uncertain && sense.requiresPrecautions !== false);
  const limit = state => !foilSenses && !precautions && located.length && ["undetected", "unnoticed"].includes(state) ? "hidden" : state;
  // A confirmed imprecise sense can keep track of a location, but cannot defeat Hide into Observed.
  if (senses.some(sense => sense.requiresPrecautions !== false && !located.includes(sense)) && !foilSenses && !precautions) {
    review.push(`Precautions against special senses need confirmation: ${senses.map(s => s.label ?? s.type).join(", ")}`);
  }
  for (const sense of senses.filter(sense => sense.uncertain)) {
    review.push(...(sense.reasons?.length ? sense.reasons.map(reason => (sense.label ?? sense.type) + ": " + reason) : ["Special-sense applicability needs GM confirmation"]));
  }
  if (review.length) {
    const degree = Number.isFinite(total) && Number.isFinite(dc) ? degreeOfSuccess(total, dc, natural,degreeAdjustments) : undefined;
    const proposed = degree === undefined ? {state: previous} : resolveStealth({action, previous, total, dc, natural, cover, concealed, legendarySneak,
      invisible, preciseSense, specialSenses: [], issues: [],degreeAdjustments});
    return {state: previous, proposedState: limit(proposed.state), eligible:proposed.eligible, degree, status: "review", reasons: [...new Set([...review, proposed.reason].filter(Boolean))]};
  }
  const degree = degreeOfSuccess(total, dc, natural,degreeAdjustments);
  if (action === "sneak" && !isUnseen(previous)) {
    return {state: "observed", status: "resolved", degree, eligible:false, reason: "Sneak requires being hidden or undetected at its start"};
  }
  if (!legendarySneak && !concealed && !invisible && cover !== null && !["standard", "greater", "blocked"].includes(cover)) {
    return {state: "observed", status: "resolved", degree, eligible:false, reason: "No standard/greater cover or concealment"};
  }
  if (action === "hide") {
    // Hide cannot improve hidden into undetected, or erase existing lack of awareness.
    return {state: limit(degree >= 2 ? (isUnseen(previous) ? previous : "hidden") : previous),
      status: "resolved", degree};
  }
  const state = degree >= 2 ? (previous === "unnoticed" ? "unnoticed" : "undetected")
    : degree === 1 || invisible && !preciseSense ? "hidden" : "observed";
  return {state: limit(state), status: "resolved", degree};
}

/** Off-guard is a circumstance penalty and overlaps existing equal/stronger penalties. */
export function stealthAttackDC(dc, state, createModifier) {
  if (!isUnseen(state) || !Number.isFinite(dc?.value) || !["ac", "armor"].includes(dc.slug ?? dc.statistic?.parent?.slug)
    || !Array.isArray(dc.statistic?.modifiers) || typeof createModifier !== "function") return {dc, applied: 0};
  const existing = Math.min(0, ...dc.statistic.modifiers.filter(m => m.enabled && m.type === "circumstance")
    .map(m => Number(m.modifier)).filter(Number.isFinite));
  const applied = Math.max(0, 2 + existing);
  if (!applied) return {dc, applied: 0};
  const modifiers = dc.statistic.modifiers.map(m => {
    if (!m.enabled || m.type !== "circumstance" || m.modifier >= 0) return m;
    const copy = typeof m.clone === "function" ? m.clone() : {...m}; copy.enabled = false; return copy;
  });
  const modifier = createModifier({slug: "karses-stealth-off-guard", label: "Off-Guard (Stealth)", modifier: -2, type: "circumstance"});
  modifier.enabled = true; modifiers.push(modifier);
  const statistic = Object.create(dc.statistic);
  Object.defineProperty(statistic, "modifiers", {value: modifiers, enumerable: true});
  return {dc: {...dc, statistic, value: dc.value - applied}, applied};
}

/** Table rule: unsuccessful peeking can disclose its location through hearing. */
export function peekNotice(result,contact) {
 if(!Number.isInteger(result.degree)||result.degree>=2||contact.nativeVisualState)return result;
 const heard=contact.hearing===true,state=heard?'hidden':contact.ceiling??'undetected';
 return {...result,state,proposedState:state,peekHeard:heard,
   reasons:[...(result.reasons??[]),heard?'Peeking heard through the doorway':'No visual contact with the peeker']};
}
