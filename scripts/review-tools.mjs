import {MODULE_ID as ID} from "./settings.mjs";
import {DETECTION_STATES} from "./stealth-rules.mjs";
import {chatReportHTML, bindObserverHover, escapeHTML} from "./stealth-ui.mjs";
import {calculatedState, overrideState} from "./detection-records.mjs";
function reportOf(message) {
  const report = message.getFlag(ID, "stealthReport") ?? message.getFlag(ID, "seekReport");
  if (!report) return;
  let origin = fromUuidSync(report.subject);
  if (report.action === "search" && globalThis.canvas?.ready) {
    const matches = Array.from(canvas.scene.tokens).filter(token => token.actor?.uuid === report.actor);
    const controlled = (canvas.tokens?.controlled ?? []).map(token => token.document).filter(token => matches.includes(token));
    if (controlled.length === 1) origin = controlled[0]; else if (matches.length === 1) origin = matches[0];
  }
  const key = origin ? origin.parent.id + ":" + origin.id : "";
  return message.getFlag(ID, ["seek", "search"].includes(report.action) ? "seekAssessments" : "stealthAssessments")?.[key] ?? report;
}
const resolutionKey = pair => pair.key + "|" + pair.revision;
const resolutionFor = (message, pair) => message.getFlag(ID, "reviewResolutions")?.[resolutionKey(pair)]
  ?? (message.getFlag(ID, "reviewResolutions")?.[pair.key]?.revision === pair.revision ? message.getFlag(ID, "reviewResolutions")[pair.key] : null);
export function reviewPairs(message, report = reportOf(message)) { if (!report) return [];
  const origin = fromUuidSync(report.subject); if (!origin) return [];
  return report.rows.filter(row => row.status === "review" || row.review).map(row => {
    const other = origin.parent.tokens.get(row.observer); if (!other) return null;
    const seek = ["seek", "search"].includes(report.action), subject = seek ? other : origin, observer = seek ? origin : other;
    return {key: subject.uuid + "|" + observer.uuid, subject, observer, row, revision: row.pairRevision ?? 0};
  }).filter(Boolean);
}
export async function resolveReviews(message, selections, {report = reportOf(message), correct = (subject, observer, state, revision) => game.modules.get(ID).api.correctDetection(subject, observer, state, revision)} = {}) {
  if (!game.user.isGM) throw Error("Only a GM may resolve reviews");
  const pairs = reviewPairs(message, report), resolutions = {...message.getFlag(ID, "reviewResolutions")};
  const results = [];
  for (const selection of selections) {
    const pair = pairs.find(value => value.key === selection.key); if (!pair) continue;
    if (resolutionFor(message, pair)?.status === "resolved") {results.push({key: pair.key, alreadyResolved: true}); continue;}
    const entry = pair.subject.getFlag(ID, "stealth")?.observers?.[pair.observer.id];
    let stale = (entry?.revision ?? 0) !== pair.revision;
    if (!stale && selection.state) {
      const result = await correct(pair.subject, pair.observer, selection.state, pair.revision); stale = !!result.stale;
    }
    if (!stale && !selection.state) {const dismissed = await game.modules.get(ID)?.api?.dismissDetectionReview?.(pair.subject, pair.observer, pair.revision); stale = !!dismissed?.stale;}
    const resolved = {status: "resolved", stale, correction: stale ? null : selection.state ?? null,
      revision: pair.revision, at: Date.now(), by: game.user.id};
    resolutions[resolutionKey(pair)] = resolved; results.push({key: pair.key, ...resolved});
  }
  await message.setFlag(ID, "reviewResolutions", resolutions);
  return results;
}
export function reviewContent(message, selected, report = reportOf(message)) {
  return `<section class="kwm-review-popup"><p>Calculated results already apply. Corrections change the underlying detection record; they are not overrides. Newer results cannot be overwritten.</p>
  <button type="button" data-review-select-all>Select all</button>${reviewPairs(message, report).map(pair => {
    const entry = pair.subject.getFlag(ID, "stealth")?.observers?.[pair.observer.id], stale = (entry?.revision ?? 0) !== pair.revision;
    const saved = resolutionFor(message, pair);
    const resolution = saved?.revision === pair.revision ? saved : null;
    return `<fieldset data-review-pair="${escapeHTML(pair.key)}"><legend><label><input type="checkbox"${pair.row.observer === selected ? " checked" : ""}${stale || resolution ? " disabled" : ""}> ${escapeHTML(pair.subject.name)} → ${escapeHTML(pair.observer.name)}</label></legend>
    <p>Check ${escapeHTML(pair.row.total)} vs DC ${escapeHTML(pair.row.dc)} · Calculated: ${escapeHTML(calculatedState(entry))}${overrideState(entry) ? " · Override: " + escapeHTML(overrideState(entry)) : ""}</p>
    <p>${stale ? "Superseded by newer detection; correction is disabled." : resolution ? "Review resolved." : "Pending review"}</p>
    <ul>${(pair.row.reasons ?? [pair.row.reason]).filter(Boolean).map(reason => `<li>${escapeHTML(reason)}</li>`).join("")}</ul>
    <details><summary>Detection evidence</summary><pre>${escapeHTML(JSON.stringify({senses: pair.row.senses, cover: pair.row.cover, causes: entry?.calculated?.causes, transition: entry?.transition}, null, 2))}</pre></details>
    <select aria-label="Authoritative corrected state"${stale || resolution ? " disabled" : ""}>${DETECTION_STATES.map(state => `<option value="${state}"${state === calculatedState(entry) ? " selected" : ""}>${state}</option>`).join("")}</select></fieldset>`;
  }).join("")}</section>`;
}
export async function openReview(message, selected, report = reportOf(message)) {
  if (!game.user.isGM) return;
  let dialog;
  const submit = async dismiss => {
    const root = dialog.element;
    const selections = Array.from(root.querySelectorAll("[data-review-pair]")).filter(row => row.querySelector('input[type="checkbox"]')?.checked)
      .map(row => ({key: row.dataset.reviewPair, state: dismiss ? null : row.querySelector("select").value}));
    await resolveReviews(message, selections, {report}); message.render?.();
  };
  dialog = new foundry.applications.api.DialogV2({window: {title: "Detection GM review"}, content: reviewContent(message, selected, report),
    buttons: [{action: "correct", label: "Apply selected corrections", callback: () => submit(false)},
      {action: "dismiss", label: "Dismiss selected", callback: () => submit(true)}, {action: "close", label: "Close"}]});
  await dialog.render({force: true});
  dialog.element.querySelector("[data-review-select-all]")?.addEventListener("click", () => {
    for (const checkbox of dialog.element.querySelectorAll('input[type="checkbox"]:not(:disabled)')) checkbox.checked = true;
  });
  return dialog;
}
export function installReviewTools() {
  const render = (message, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0]; if (!root) return;
    if (!game.user.isGM) {root.querySelectorAll("[data-kwm-review]").forEach(link => link.remove()); return;}
    const report = reportOf(message), section = root.querySelector(".kwm-stealth-summary");
    if (section && (section.querySelector(".kwm-review-reason") || /GM review required;|Applied; GM attention suggested/.test(section.textContent))) {
      const subject = report && fromUuidSync(report.subject);
      if (subject) {section.outerHTML = chatReportHTML(subject, report.action, report.total, report.rows, {heading: !root.querySelector("h4.action, h3.action")}); bindObserverHover(root, subject);}
    }
    for (const link of root.querySelectorAll("[data-kwm-review]")) {
      const pair = reviewPairs(message).find(value => value.row.observer === link.dataset.kwmReview);
      const resolved = pair && resolutionFor(message, pair);
      if (resolved?.revision === pair?.revision) link.innerHTML = `<strong>GM review resolved${resolved.stale ? " (superseded)" : ""}</strong>`;
      if (link.dataset.reviewBound) continue; link.dataset.reviewBound = "true";
      link.addEventListener("click", () => openReview(message, link.dataset.kwmReview));
    }
  };
  Hooks.on("renderChatMessage", render); Hooks.on("renderChatMessageHTML", render);
  game.modules.get(ID).api.openReview = openReview;
}
