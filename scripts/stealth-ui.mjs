import {MODULE_ID as ID} from "./settings.mjs";
import {DETECTION_STATES, stealthEffectName} from "./stealth-rules.mjs";

export const escapeHTML = value => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function attackOutcomeHTML(result){
  const labels={criticalFailure:'Critical Miss',failure:'Miss',success:'Hit',criticalSuccess:'Critical Hit'};
  const label=outcome=>`<span class="kwm-mirror-outcome ${Object.hasOwn(labels,outcome)?outcome:'pending'}">${labels[outcome]??'Pending'}</span>`;
  const changed=result.originalOutcome!==result.outcome;
  const margin=Number.isFinite(result.margin)?` by ${result.margin>=0?'+':''}${result.margin}`:'';
  return `<span class="kwm-mirror-transition">${changed?`<s>${label(result.originalOutcome)}</s> → `:''}${label(result.outcome)}${margin}</span>`;
}

/** Read-only roll summary; current-state controls belong in the token's GM popup. */
export function chatReportHTML(subject, action, _total, rows, {heading = true} = {}) {
  const titles = {hide: "Hide", sneak: "Sneak", "avoid-notice": "Avoid Notice", manage: "Detection", seek: "Seek", search: "Search"};
  const title = Object.hasOwn(titles, action) ? titles[action] : "Stealth";
  const labels = ["Critical Failure", "Failure", "Success", "Critical Success"];
  const classes = ["criticalFailure", "failure", "success", "criticalSuccess"];
  return `<section class="kwm-stealth-report kwm-stealth-summary">${heading ? `<h4>${title} — ${escapeHTML(subject.name)}</h4>` : ""}${rows.map(row => {
    const state = DETECTION_STATES.includes(row.state) ? row.state : "unknown";
    const review = row.status === "review" || row.review;
    const hasDegree = Number.isInteger(row.degree) && row.degree >= 0 && row.degree <= 3;
    const delta = Number.isFinite(row.total) && Number.isFinite(row.dc) ? row.total - row.dc : null;
    const reason = (row.reasons?.length ? row.reasons : [row.reason]).filter(Boolean).join("; ");
    let result = escapeHTML(state[0].toUpperCase() + state.slice(1));
    if (hasDegree) result = `<span class="kwm-result ${classes[row.degree]}">${labels[row.degree]}</span>${delta === null ? "" : ` by ${delta >= 0 ? "+" : ""}${delta}`} — ${escapeHTML(state)}`;
    else if (row.reason) result += " (ineligible)";
    if(hasDegree && row.eligible===false)result+=` <span title="${escapeHTML(reason)}">(ineligible)</span>`;
    if (row.gmOverride && globalThis.game?.user?.isGM) result += ` <strong class="kwm-gm-override-label">GM override${DETECTION_STATES.includes(row.calculatedState) ? ` (calculated: ${escapeHTML(row.calculatedState)})` : ""}</strong>`;
    return `<div class="kwm-creature-result">
      <div class="target-dc">Target: <a class="kwm-observer-name" tabindex="0" data-kwm-token="${escapeHTML(row.observer)}"${row.uuid ? ` data-kwm-uuid="${escapeHTML(row.uuid)}"` : ""} title="Hover to highlight this token on the scene">${escapeHTML(row.name)}</a>${Number.isFinite(row.dc) ? ` <span class="dc">(${escapeHTML(row.dcLabel ?? "Perception DC")} ${row.dc})</span>` : ""}</div>
      <div class="degree-of-success">Result: ${result}</div>
      ${review && globalThis.game?.user?.isGM ? `<button type="button" class="kwm-review-link" data-kwm-review="${escapeHTML(row.observer)}"><strong>GM review required</strong></button>` : ""}

    </div>`;
  }).join("")}</section>`;
}

/** Rehydrate saved outcomes if native/third-party rendering replaces the flavor. */
export function renderChatResult(root,html,selector='.kwm-stealth-report:not(.kwm-door-results)'){
  const existing=root.querySelector(selector);
  if(existing){existing.outerHTML=html;return true;}
  if(!html)return false;
  const dice=root.querySelector('.dice-roll');
  if(dice){dice.insertAdjacentHTML('beforebegin',html);return true;}
  const content=root.querySelector('.message-content');
  if(content){content.insertAdjacentHTML('beforeend',html);return true;}
  return false;
}

/** Preserve native action headings, trait/modifier tags and rules text; replace its single-target result. */
export function nativeStealthDetails(flavor = "", parse = html => {
  const template = document.createElement("template"); template.innerHTML = html; return template.content;
}, description = "") {
  const rules = description ? `<details class="kwm-action-description"><summary>Action description</summary>${description}</details>` : "";
  if (!flavor.trim()) return {html: rules, heading: true};
  const root = parse(flavor);
  root.querySelectorAll(`.target-dc-result, .kwm-stealth-report, .kwm-door-check, .kwm-reroll-review${description ? ", .kwm-action-description" : ""}`)
    .forEach(element => element.remove());
  const heading = !root.querySelector("h4.action, h3.action");
  const html = Array.from(root.childNodes).map(node => node.outerHTML ?? escapeHTML(node.textContent)).join("");
  return {html: html + rules, heading};
}

/** Detailed management form, used by the standalone GM popup. */
export function reportHTML(subject, action, total, rows) {
  const escape = escapeHTML;
  const title = action === "manage" ? "Detection" : action === "hide" ? "Hide" : action === "avoid-notice" ? "Avoid Notice" : "Sneak";
  const summary = action === "avoid-notice"
    ? "All scene creatures. Cover is not checked. Encounter entry reuses these results without another roll."
    : action === "manage" ? "Current states; checks are from the last roll. Update rechecks that roll on this scene without new dice and may replace overrides."
    : "All scene creatures. Sneak checks the current position and assumes legal movement and maintained cover.";
  return `<section class="kwm-stealth-report"><h3>${title} — ${escape(subject.name)}${Number.isFinite(total) ? `: ${total}` : ""}</h3>
    <p>${summary}</p>
    <div class="kwm-observers">${rows.map(row => {
      const review = row.status === "review" || row.review;
      const reasons = (row.reasons ?? [row.reason]).filter(Boolean).join("; ");
      return `<article class="kwm-observer${row.gmOverride ? " kwm-gm-override" : ""}">
        <div class="kwm-observer-name-row"><a class="kwm-observer-name" tabindex="0" data-kwm-token="${escape(row.observer)}" title="Hover to highlight this token on the scene">${escape(row.name)}</a>${row.gmOverride ? ` <span class="kwm-gm-override-label">GM override</span><button type="button" class="kwm-clear-override" data-kwm-clear-override="${escape(row.observer)}" title="Clear this GM override and use automatic detection">Clear override</button>` : ""}</div>
        <div class="kwm-observer-check" title="${escape(reasons)}">Result <strong>${escape(row.total)}</strong> vs DC <strong>${escape(row.dc)}</strong>${row.calculatedState ? ` · Calculated: ${escape(row.calculatedState)}` : ""}${row.cover == null ? "" : ` · ${escape(row.cover)}${row.coverBonus ? ` (+${row.coverBonus})` : ""}`}</div>
        <div class="kwm-observer-state"><select aria-label="Detection state for ${escape(row.name)}" data-kwm-observer="${escape(row.observer)}">${DETECTION_STATES.map(state => `<option value="${state}"${row.state === state ? " selected" : ""}>${state}</option>`).join("")}</select></div>
        ${row.managementSenses?.length ? `<div class="kwm-management-senses">Special senses: ${row.managementSenses.map(sense => escape(sense.label ?? sense.type) + (sense.acuity ? " · " + escape(sense.acuity) : "") + (sense.unlimited ? " · ∞" : Number.isFinite(sense.range) ? " · " + escape(sense.range) + " ft" : "")).join("; ")}</div>` : ""}
        ${review ? `<div class="kwm-observer-review"><strong>${row.applied ? "Applied; GM attention suggested" : "GM review required"}</strong>${reasons ? `<div>${escape(reasons)}</div>` : ""}</div>` : ""}
      </article>`;
    }).join("")}</div>
    <p>Hover a name to identify its token. State changes apply immediately. Highlighted states are GM overrides.</p>
    ${rows.some(row => row.review || row.status === "review") ? '<button type="button" data-kwm-review-current>Review current findings</button>' : ""}
    <button type="button" data-kwm-update>Update</button>
    ${rows.some(row => row.gmOverride) ? '<button type="button" data-kwm-clear-override="">Clear all GM overrides</button>' : ""}
    <button type="button" data-kwm-reveal>Reveal character</button></section>`;
}

/** Use the same public token hover events as PF2e's native chat messages. */
export function bindObserverHover(root, subject) {
  root.querySelectorAll("[data-kwm-token]").forEach(name => {
    const token = name.dataset.kwmUuid ? globalThis.fromUuidSync?.(name.dataset.kwmUuid)?.object : subject?.parent?.tokens.get(name.dataset.kwmToken)?.object;
    if (!token) return;
    const enter = event => {
      subject.object?.emitHoverOut?.(event);
      if (canvas.ready && canvas.scene?.id === subject.parent.id && token.isVisible !== false) token.emitHoverIn?.(event);
    };
    const leave = event => { if (canvas.ready) token.emitHoverOut?.(event); };
    name.addEventListener("pointerenter", enter);
    name.addEventListener("pointerleave", leave);
  });
}

export function bindDetectionControls(root, subject, {change, reveal, update, clearOverride, review}) {
  bindObserverHover(root, subject);
  root.querySelectorAll("[data-kwm-observer]").forEach(select => select.addEventListener("change",
    () => change(select.dataset.kwmObserver, select.value)));
  root.querySelector("[data-kwm-reveal]")?.addEventListener("click", reveal);
  if (review) root.querySelector("[data-kwm-review-current]")?.addEventListener("click", review);
  if (clearOverride) root.querySelectorAll("[data-kwm-clear-override]").forEach(button => button.addEventListener("click", () => clearOverride(button.dataset.kwmClearOverride)));
  if (update) root.querySelector("[data-kwm-update]")?.addEventListener("click", update);
}

export function secretEffectTotal(effect) {
  if (!game.user.isGM) return null;
  const search=effect?.getFlag?.(ID,'explorationActivity')==='search'||['kwm-activity-search','action-effect-search'].includes(effect?.slug??effect?.system?.slug);
  if(!search&&!effect?.getFlag?.(ID,'stealthToken'))return null;
  const actor=effect.actor??effect.parent;
  const scene=globalThis.canvas?.scene?.id;
  const pointer=search?(actor?.getFlag?.(ID,'explorationChecks')?.[scene]?.search??actor?.getFlag?.(ID,'searchRoll')):null;
  if(search&&(pointer?.active===false||pointer?.scene&&pointer.scene!==scene))return null;
  if(!search&&effect.getFlag?.(ID,'explorationActivity')==='avoid-notice' && actor?.getFlag?.(ID,'explorationChecks')?.[scene]?.['avoid-notice']?.active===false)return null;
  const report=search?pointer?.message:effect.getFlag(ID,'report');
  const message = game.messages.get(report);
  const total = message?.rolls?.[0]?.total ?? message?.getFlag(ID, "stealthReport")?.total;
  return Number.isFinite(total) ? total : null;
}

export function effectDisplayName(effect) {
  if (!game.user.isGM || !effect?.getFlag?.(ID, "stealthToken")) return effect?.name ?? "Stealth";
  const subject = typeof globalThis.fromUuidSync === "function" ? fromUuidSync(effect.getFlag(ID, "stealthToken")) : null;
  const session = subject?.getFlag(ID, "stealth");
  if (!session) return effect.name ?? "Stealth";
  const observers = Object.fromEntries(Array.from(subject.parent.tokens).filter(observer => observer.id !== subject.id && observer.actor?.isOfType?.("creature"))
    .map(observer => [observer.id, {state: game.modules.get(ID)?.api?.detectionState?.(subject, observer) ?? session.observers?.[observer.id]?.state ?? "observed"}]));
  return stealthEffectName({...session, observers});
}

/** Display-only DOM additions: never put the secret number into a public item field. */
export function renderEffectResults(app, html, context = {}) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  const actor = app.actor ?? (app.document?.documentName === "Actor" ? app.document : null) ?? context.actor
    ?? (app.id === "effects-panel" ? canvas.tokens?.controlled?.[0]?.actor ?? game.user.character : null);
  for (const entry of root.querySelectorAll("[data-item-id]")) {
    const effect = actor?.items?.get?.(entry.dataset.itemId)
      ?? (entry.dataset.itemUuid ? fromUuidSync(entry.dataset.itemUuid) : null);
    effectRerollButton(entry,effect);
    const badge=entry.querySelector('.kwm-effect-result');
    const total = secretEffectTotal(effect);
    if(badge){if(total===null){badge.remove?.();entry.removeAttribute?.('title');}else{const text=badge.querySelector?.('strong');if(text)text.textContent=String(total);entry.title=`${effectDisplayName(effect)}: ${total} (GM only)`;}continue;}
    if (total === null) continue;
    const name = effectDisplayName(effect);
    if (entry.classList.contains("effect-item")) {
      entry.title = `${name}: ${total} (GM only)`;
      const wrapper = document.createElement("div"); wrapper.className = "value-wrapper kwm-effect-result";
      const value = document.createElement("div"); value.className = "value";
      const text = document.createElement("strong"); text.textContent = String(total);
      value.append(text); wrapper.append(value); entry.querySelector(":scope > .icon")?.append(wrapper);
    } else {
      const label = document.createElement("span"); label.className = "kwm-effect-result";
      label.textContent = ` (${name}: ${total})`;
      (entry.querySelector(".action-name, .item-name h4, .item-name h3") ?? entry).append(label);
    }
  }
  const effect = app.item ?? (app.document?.documentName === "Item" ? app.document : null);
  const total = secretEffectTotal(effect);
  if (total !== null && !root.querySelector(".kwm-effect-result")) {
    const note = document.createElement("p"); note.className = "kwm-effect-result kwm-effect-detail";
    note.textContent = `${effectDisplayName(effect)} result: ${total} (GM only). Removing this effect ends ${effect?.getFlag?.(ID,"stealthToken")?"stealth":"the activity"}.`;
    (root.querySelector(".sheet-header") ?? root).append(note);
  }
}

export function clearLegacyTokenBadge(token) {
  token._kwmStealthBadge?.destroy(); delete token._kwmStealthBadge;
}

/** A local hover control on the native effect icon, separate from its tooltip. */
export function effectRerollButton(entry,effect) {
 if(!entry?.classList?.contains('effect-item')||entry.querySelector('[data-kwm-reroll]'))return;
 const actor=effect?.actor??effect?.parent;
 if(!actor || !game.user.isGM&&!actor.isOwner)return;
 const search=effect.getFlag?.(ID,'explorationActivity')==='search'||['kwm-activity-search','action-effect-search'].includes(effect.slug??effect.system?.slug);
 const uuid=effect.getFlag?.(ID,'stealthToken');if(!search&&!uuid)return;
 const icon=entry.querySelector(':scope > .icon');if(!icon)return;
 entry.classList.add?.('kwm-managed-reroll');
 const button=document.createElement('button');button.type='button';button.className='kwm-effect-reroll';button.dataset.kwmReroll='';
 button.setAttribute('aria-label','Reroll '+(search?'Search':'Stealth'));button.title='Reroll '+(search?'Search':'Stealth');
 button.innerHTML='<i class="fa-solid fa-dice-d20"></i>';
 let busy=false;
 const roll=async event=>{
  event.preventDefault();event.stopPropagation();if(busy)return;
  if(!game.user.isGM&&!actor.isOwner)return;
  const matches=Array.from(canvas.scene?.tokens??[]).filter(t=>t.actor?.uuid===actor.uuid);
  const selected=(canvas.tokens?.controlled??[]).map(t=>t.document).filter(t=>matches.includes(t));
  const token=uuid?globalThis.fromUuidSync?.(uuid):selected.length===1?selected[0]:matches.length===1?matches[0]:null;
  if(!token || token.parent?.id!==canvas.scene?.id){ui.notifications.warn('Select this character’s token in the current scene.');return;}
  busy=true;button.setAttribute('aria-disabled','true');
  try{const api=game.modules.get(ID)?.api;await (search?api?.rollSearch?.(token):api?.rerollStealth?.(token));}
  finally{busy=false;button.removeAttribute('aria-disabled');}
 };
 button.addEventListener('click',roll);
 // Keep native effect click/removal and tooltip handlers out of this button's input.
 button.addEventListener('pointerdown',event=>event.stopPropagation());
 icon.append(button);
}
