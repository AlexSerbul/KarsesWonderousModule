import {calculatedState, overrideState} from "./detection-records.mjs";
import {knownDegreeAdjustments} from './stealth-rules.mjs';
import {beginProfile, finishProfile} from "./detection-debug.mjs";
import {MODULE_ID as ID} from "./settings.mjs";
import {visionObserves, prepareVisualSeek, seekAction, seekReach, inSeekArea, resolveSeek} from "./seek.mjs";
import {chatReportHTML, renderChatResult, nativeStealthDetails, bindObserverHover} from "./stealth-ui.mjs";
import {blindedPenaltyRelief} from "./stealth-senses.mjs";
import {prepareScentObserver} from "./scent.mjs";
import {ensureSearchEffect} from './exploration-compatibility.mjs';
import {cachedExplorationMessage, rememberExplorationCheck, explorationStarter, contextualCheckTotal,canSearchHazard,explorationActivity,explorationCheck,stopSearchCheck,invalidateExplorationEnvironment} from './exploration-session.mjs';
import {installHearingRipples, sendHearingRipple, hearingRippleEligible,hearingLocation,hearingLocationChanged} from './hearing-ripple.mjs';
const get = key => game.settings.get(ID, key);
const authority = () => game.user.isGM && game.users.activeGM?.id === game.user.id;
let queue = Promise.resolve();
const enqueue = task => queue = queue.then(task).catch(error => console.error(ID + " | Detection", error));
const keyOf = token => token.parent.id + ":" + token.id;

export function installDetectionTools({stateOf, applyState, refresh, recheckScene, describe, naturalResult}) {
  let environmentRevision=0;
  const assessments=new Map();
  const heard=new Map();
  const signature=subject=>JSON.stringify([environmentRevision,...Array.from(subject.parent.tokens).map(t=>[
    t.id,t.x,t.y,t.elevation,t.width,t.height,t.level?.id??t.level,
    t.actor?.system?.perception,t.actor?.system?.skills,t.actor?.system?.traits,
    Array.from(t.actor?.statuses??[]),t.getFlag?.(ID,'stealth')?.observers?.[subject.id]?.revision
  ])]);
  async function process(message, {subject = null, recheck = false,onlyTarget=null} = {}) {
    const context = message.flags?.pf2e?.context ?? {}, action = seekAction({...context, isReroll: false});
    if (context.kwmDoorInteraction) return;
    if (!get("stealthEnabled") || !action || get("seekEnabled") === false || action === "search" && get("searchEnabled") === false
      || !recheck && message.getFlag(ID, "seekProcessed")) return;
    const seeker = subject ?? (context.kwmSeekSubject ? await fromUuid(context.kwmSeekSubject) : null)
      ?? game.scenes.get(message.speaker?.scene)?.tokens.get(message.speaker?.token);
    const roll = message.rolls?.[0];
    if (!seeker?.actor || !Number.isFinite(roll?.total))return;
    if(message.author&&!message.author.isGM&&!seeker.actor.testUserPermission?.(message.author,'OWNER'))return;
    if(action==='search'){
      await rememberExplorationCheck(seeker.actor,seeker.parent.id,action,message);
      const saved=explorationCheck(seeker.actor,seeker.parent.id,action);
      if(saved?.message!==message.id&&(saved?.timestamp??0)>(message.timestamp??0))return;
    }
    if(seeker.parent.id !== canvas.scene?.id)return;
    const cacheKey=message.id+':'+seeker.uuid;
    if(recheck&&assessments.get(cacheKey)===signature(seeker)+':'+roll.total)return;
    if(!recheck)for(const [key,record] of heard)if(record.seeker.uuid===seeker.uuid)heard.delete(key);
    let area = context.kwmSeekArea;
    if (action === "search" && (recheck || !area)) area = {scene: seeker.parent.id, ...seeker.object.center,elevation:seeker.elevation??0, radius: Number(get("searchRadius")) || 30};
    if (action === "seek" && get("seekMode") !== "relaxed" && !area) {ui.notifications.warn("Strict Seek requires its placed area before rolling."); return;}
    const previousReport = message.getFlag(ID, "seekAssessments")?.[keyOf(seeker)] ?? message.getFlag(ID, "seekReport");
    const rows = [];
    const targets = Array.from(seeker.parent.tokens).filter(target => target.id !== seeker.id && (target.actor?.isOfType?.("creature")||target.actor?.type==='hazard'));
    prepareVisualSeek(seeker);
    const sensoryTargets = targets.filter(target => inSeekArea(target, area) !== false && !visionObserves(seeker, target));
    if (sensoryTargets.length) await prepareScentObserver(seeker, sensoryTargets, {includeHearing: true});
    for (const target of targets) {
      if(onlyTarget&&target.uuid!==onlyTarget)continue;
      const creature = !!target.actor?.isOfType("creature"), membership = inSeekArea(target, area);
      if (membership === false) continue;
      if(!creature&&!canSearchHazard(seeker.actor,target.actor))continue;
      const prior = previousReport?.scene === seeker.parent.id ? previousReport.rows?.find(row => row.observer === target.id) : null;
      const storedPair=target.getFlag?.(ID,'stealth')?.observers?.[seeker.id];
      const actual=creature?(overrideState(storedPair)?calculatedState(storedPair):stateOf(target,seeker))
        :target.getFlag?.(ID,'hazardDiscovered')?'observed':'undetected';
      const previous = recheck && prior ? prior.previous : creature ? actual : "undetected";
      // A dialog may have stayed open across movement or a door change: use the prepared current cache.
      const reach = seekReach(seeker, target, {body3D: true});
      if (reach.reachable === false) continue;
      const issues = membership === null ? ["Search-area membership unavailable"] : [];
      if (reach.review || reach.reachable === null) issues.push(...reach.reasons);
      let dc;
      try {
        const statistic = target.actor?.getStatistic?.("stealth") ?? target.actor?.skills?.stealth;
        dc ??= (statistic?.withRollOptions?.({origin: seeker.actor}) ?? statistic)?.dc?.value;
      } catch { /* Missing DC is reported below. */ }
      if (!Number.isFinite(dc)) issues.push("Native Stealth DC unavailable");
      if (!Number.isFinite(naturalResult(roll))) issues.push("Natural d20 result unavailable");
      if (!knownDegreeAdjustments(context.dosAdjustments)) issues.push("Unrecognized degree-of-success adjustments need GM confirmation");
      if (message.flags?.pf2e?.modifiers?.some(modifier => modifier.enabled !== false && !modifier.ignored && JSON.stringify(modifier.predicate ?? []).includes("target:"))) issues.push("Target-dependent Perception modifiers require GM confirmation");
      if (!reach.nativeVisualState && String(seeker.actor.perception?.details ?? seeker.actor.system?.perception?.details ?? "").trim()) issues.push("Unstructured Perception senses require GM confirmation");
      const current = actual;
      const relief = seeker.actor.hasCondition?.("blinded") || seeker.actor.statuses?.has?.("blinded")
        ? blindedPenaltyRelief(message.flags?.pf2e?.modifiers, reach.senses ?? []) : 0;
      if (relief) issues.push("Native Blinded penalty recalculated for a precise nonvisual sense; other status penalties retained");
      const total = contextualCheckTotal(seeker.actor, 'perception', target, roll, context) + relief;
      const result = resolveSeek({previous, current, total, dc, natural: naturalResult(roll), ceiling: reach.ceiling, issues,degreeAdjustments:context.dosAdjustments});
      const locatesHazard=!creature&&result.degree>=2&&reach.ceiling!=='undetected';
      if(locatesHazard)result.state='observed';
      const computed = result.proposedState ?? result.state;
      const calculated = result.status === "resolved" || Number.isInteger(result.degree) && result.proposedState != null;
      // Seek updates the calculated state beneath an independent GM override.
      const preserveManual = recheck && target.getFlag?.(ID, "stealth")?.observers?.[seeker.id]?.manual;
      if (preserveManual) result.reasons = [...(result.reasons ?? []), "GM override retained during saved Search update"];
      const apply = calculated && get("stealthApplyResults") !== false;
      if(locatesHazard&&apply&&!target.getFlag?.(ID,'hazardDiscovered'))
        await target.update({hidden:false,[`flags.${ID}.hazardDiscovered`]:true});
      let pair;
      if (creature && calculated) pair = await applyState(target, seeker, computed, {apply, review: result.status === "review",
        reviewFingerprint: JSON.stringify([message.id, total, dc, issues, seeker.x, seeker.y, target.x, target.y, reach.reasons]),
        causes: [
          ...(target.actor.hasCondition?.("invisible") ? [{type: "invisibility"}] : []),
          ...(!reach.visualLOS ? [{type: "geometry", visualReach: false}] : [{type: "visual-observation"}]),
          ...(reach.hearing ? [{type: "sensory-limitation", sense: "hearing", acuity: "imprecise"}] : []),
          ...(reach.senses ?? []).filter(sense => sense.inRange === true && sense.applicable === true&&!sense.uncertain).map(sense =>
            ({type: sense.acuity === "precise" ? "special-sense" : "sensory-limitation", sense: sense.type, acuity: sense.acuity, range: sense.range, distance: sense.distance}))
        ]});
      pair ??= target.getFlag?.(ID, "stealth")?.observers?.[seeker.id];
      const activeSearch=action==='search'&&explorationActivity(seeker.actor,'search');
      const hearingKey=seeker.uuid+':'+target.uuid;
      const located=heard.get(hearingKey);
      const targetMoved=located?.message===message.id&&hearingLocationChanged(located.position,target);
      if (hearingRippleEligible({recheck,apply,activeSearch,targetMoved,vague:reach.vagueOnly,nonvisualLocation:reach.nonvisualLocation,degree:result.degree,computed,state:creature?stateOf(target,seeker):target.getFlag?.(ID,'hazardDiscovered')?'observed':'undetected',
        hearing:reach.hearing,visualLOS:!!reach.nativeVisualState,override:overrideState(pair)}))
        {await sendHearingRipple(seeker, target,{action,activeSearch,vague:reach.vagueOnly});
          heard.set(hearingKey,{message:message.id,position:hearingLocation(target),seeker,target,action});}
      rows.push({...result, gmOverride: !!overrideState(pair), status: calculated&&pair?.review === false ? "resolved" : result.status, state: creature?stateOf(target, seeker):target.getFlag?.(ID,'hazardDiscovered')?'observed':'undetected', calculatedState: pair ? calculatedState(pair) : computed, pairRevision: pair?.revision ?? 0, applied: apply, review: (pair ? pair.review : result.status === "review") || !apply && !preserveManual, observer: target.id, uuid: target.uuid, name: target.name,
        previous, dc, dcLabel: "Stealth DC", total, senses: reach.senses, reasons: [...(result.reasons ?? []), ...reach.reasons]});
    }
    const doors = onlyTarget?[]:await game.modules.get(ID)?.api?.doors?.discover?.({seeker, roll, area,context}) ?? [];
    const doorHTML = game.modules.get(ID)?.api?.doors?.summary?.(doors) ?? '';
    const data = {source: message.id, subject: seeker.uuid, actor: seeker.actor.uuid, scene: seeker.parent.id, action, rows, doors, total: roll.total, area};
    if (!recheck||!message.getFlag(ID,'seekReport')) {
      const details = nativeStealthDetails(message.flavor ?? "", undefined, await describe(action));
      await message.update({blind: true, whisper: game.users.filter(user => user.isGM).map(user => user.id),
        flavor: details.html + chatReportHTML(seeker, action, roll.total, rows, {heading: details.heading}) + doorHTML,
        ["flags." + ID + ".seekReport"]: data, ["flags." + ID + ".seekProcessed"]: true});
    } else await message.setFlag(ID, "seekAssessments", {...message.getFlag(ID, "seekAssessments"), [keyOf(seeker)]: data});
    if (action === "search") {
      const pointer=seeker.actor.getFlag(ID,'searchRoll');
      if(pointer?.message!==message.id||pointer?.scene!==seeker.parent.id||!pointer.active)
        await seeker.actor.setFlag(ID, "searchRoll", {message: message.id, scene:seeker.parent.id, active: true});
    }
    game.pf2e.effectPanel?.refresh?.();
    assessments.set(cacheKey,signature(seeker)+':'+roll.total);
    if(assessments.size>1000)assessments.delete(assessments.keys().next().value);
    return data;
  }
  async function updateSearch(subject) {
    if (!get("stealthEnabled") || !game.user.isGM || !subject?.actor) return;
    const message = cachedExplorationMessage(subject,'search');
    if (!message) {ui.notifications.warn("Roll Search for this character first. Update never rolls new dice."); return;}
    return process(message, {subject, recheck: true});
  }
  async function rollSearch(subject) {
    subject = subject?.document ?? subject;
    if (!get("stealthEnabled") || get("searchEnabled") === false || get("seekEnabled") === false) return;
    if (!subject?.actor?.isOwner && !game.user.isGM) return;
    const statistic = subject?.actor?.getStatistic("perception");
    if (!statistic?.check?.roll) {ui.notifications.warn("Select a character with native Perception first."); return;}
    return statistic.check.roll({token: subject, extraRollOptions: ["action:search","action:seek"], traits: ["concentrate", "exploration", "secret"],
      title: "Search", rollMode: "blindroll", messageMode: "blind", skipDialog: false});
  }
  const startCached=explorationStarter();
  async function startSearch(subject){
    subject=subject?.document??subject;
    if(!get('stealthEnabled') || get('searchEnabled')===false || get('seekEnabled')===false || !subject?.actor
      || !subject.actor.isOwner&&!game.user.isGM)return;
    await ensureSearchEffect(subject.actor);
    const saved=explorationCheck(subject.actor,subject.parent.id,'search');
    if(saved?.message && saved.active!==false){const pointer=subject.actor.getFlag(ID,'searchRoll');if(!pointer?.active||pointer.scene!==subject.parent.id)
      await subject.actor.setFlag(ID,'searchRoll',{message:saved.message,scene:subject.parent.id,active:true});}
    return startCached(subject,'search',()=>rollSearch(subject));
  }
  let updating = false;
  async function updateScene({notify = true} = {}) {
    if (!game.user.isGM || updating || !canvas.ready) return;
    updating = true;
    const profile = beginProfile("global-stealth-update");
    try {
      await recheckScene({force:notify});
      for (const token of canvas.scene.tokens) if (token.actor?.getFlag?.(ID, "searchRoll")?.active) await updateSearch(token);
      await refresh({syncEffects:false});
      if (notify) ui.notifications.info("Stealth system updated for this scene using saved checks. No new dice rolled.");
    } finally {finishProfile(profile); updating = false;}
  }
  let movementRevision = 0, movementEpoch = 0, movementTask = null;
  const automaticMovement=()=>get('stealthUpdateOnMovement')||Array.from(canvas.scene?.tokens??[]).some(t=>explorationActivity(t.actor,'search')||explorationActivity(t.actor,'avoid-notice'));
  const moved = new Set();
  let environmentTimer=null;
  const invalidate=()=>{
    environmentRevision++;
    invalidateExplorationEnvironment();
    if(environmentTimer)clearTimeout(environmentTimer);
    if(!authority()||!get('stealthEnabled')||!canvas.ready)return;
    const scene=canvas.scene,epoch=movementEpoch;
    environmentTimer=setTimeout(()=>{environmentTimer=null;if(epoch===movementEpoch&&canvas.scene===scene)enqueue(()=>updateScene({notify:false}));},40);
  };
  Hooks.on('canvasReady',()=>{assessments.clear();heard.clear();invalidate();});
  Hooks.on('updateToken',(token,change)=>{
    if(!authority()||token.parent?.id!==canvas.scene?.id||!['x','y','elevation','level'].some(k=>Object.hasOwn(change,k)))return;
    for(const record of heard.values())if(record.target.uuid===token.uuid&&record.action==='seek'){
      const message=game.messages.get(record.message);
      if(message)enqueue(()=>process(message,{subject:record.seeker,recheck:true,onlyTarget:token.uuid}));
    }
  });
  Hooks.on("canvasTearDown", () => {movementEpoch++; moved.clear(); movementTask = null;assessments.clear();if(environmentTimer)clearTimeout(environmentTimer);environmentTimer=null;});
  for(const hook of ['createWall','updateWall','deleteWall','createTile','updateTile','deleteTile','createAmbientLight','updateAmbientLight','deleteAmbientLight','createRegion','updateRegion','deleteRegion','createRegionBehavior','updateRegionBehavior','deleteRegionBehavior','createLevel','updateLevel','deleteLevel'])
    Hooks.on(hook,document=>{const scene=document.parent?.documentName==='Region'?document.parent.parent:document.parent;if(scene?.id===canvas.scene?.id)invalidate();});
  Hooks.on('updateScene',(scene,change)=>{if(scene.id===canvas.scene?.id&&['darkness','environment','globalLight','levels'].some(k=>Object.hasOwn(change,k)))invalidate();});
  Hooks.on('updateActor',(actor,change,options={})=>{if(!options.kwmStealthInternal&&!options.kwmSearchInternal&&!options.kwmExplorationInternal
    &&(Object.keys(change).some(k=>/^system\.(perception|skills|traits|exploration|details\.level)(\.|$)/.test(k))
      ||['perception','skills','traits','exploration'].some(k=>Object.hasOwn(change.system??{},k))||change.system?.details?.level
      ||change.flags?.[ID]?.searchRoll||change[`flags.${ID}.searchRoll`])&&Array.from(canvas.scene?.tokens??[]).some(t=>t.actor?.uuid===actor.uuid))invalidate();});
  Hooks.on('updateToken',(token,change)=>{if(token.parent?.id===canvas.scene?.id&&['sight','light','detectionModes','width','height','rotation','hidden'].some(k=>Object.hasOwn(change,k)))invalidate();});
  for(const hook of ['createItem','updateItem','deleteItem'])Hooks.on(hook,(item,change,options={})=>{
    const opts=hook==='updateItem'?options:change;
    if(opts?.kwmStealthInternal||opts?.kwmSearchInternal||opts?.kwmExplorationPreserve)return;
    if(['condition','effect','feat','equipment','armor','weapon'].includes(item.type)&&Array.from(canvas.scene?.tokens??[]).some(t=>t.actor?.uuid===(item.actor??item.parent)?.uuid))invalidate();
  });
  for(const hook of ['createActiveEffect','updateActiveEffect','deleteActiveEffect'])Hooks.on(hook,(effect,change,options={})=>{
    const opts=hook==='updateActiveEffect'?options:change;if(opts?.kwmStealthInternal)return;
    if(Array.from(canvas.scene?.tokens??[]).some(t=>t.actor?.uuid===effect.parent?.uuid))invalidate();
  });
  Hooks.on('updateSetting',setting=>{const key=String(setting.key??setting.id);if(key.startsWith(ID+'.')&&/\.(stealth|seek|search|scent|geometry|cover)/.test(key))invalidate();});
  Hooks.on("updateToken", (token, change) => {
    if (!authority() || !get("stealthEnabled") || !automaticMovement() || !canvas.ready
      || token.parent?.id !== canvas.scene?.id || !token.actor?.isOfType?.("creature") || token.object?.isPreview
      || !["x", "y", "elevation", "level"].some(key => Object.hasOwn(change, key))) return;
    moved.add(token); movementRevision++;
    if (movementTask) return movementTask;
    const epoch = movementEpoch, sceneId = canvas.scene.id;
    const currentScene = () => epoch === movementEpoch && canvas.ready && canvas.scene?.id === sceneId;
    movementTask = (async () => {
      let revision;
      do {
        // A failed queued task is caught by enqueue. Advance the revision before
        // entering it so an undo-invalidated object cannot cause an error loop.
        revision = movementRevision;
        // Coalesce rapid commits/undo bursts before waiting for native animation.
        // Do not hold the detection queue while movement is still in progress.
        await new Promise(resolve => setTimeout(resolve, 25));
        if (!currentScene()) return;
        let relevantMovement=false;
        while (moved.size) for (const document of [...moved]) {
          if (document.parent?.tokens?.get?.(document.id)!==document || document.object?.destroyed) {moved.delete(document);continue;}
          relevantMovement=true;
          const object = document.object;
          let animation;
          do {animation = object?.movementAnimationPromise; try {await animation;} catch { /* A replaced animation is checked below. */ }}
          while (!object?.destroyed && object?.movementAnimationPromise && animation !== object.movementAnimationPromise);
          if (!currentScene()) return;
          while (object?.isDragged && !object.destroyed && document.object===object && currentScene() && automaticMovement()) await new Promise(resolve => setTimeout(resolve, 16));
          moved.delete(document);
        }
        if (!currentScene()) return;
        revision = movementRevision;
        if(!relevantMovement)continue;
        await enqueue(async () => {
          if (currentScene() && authority() && get("stealthEnabled") && automaticMovement())
            await updateScene({notify: false});
        });
      } while (currentScene() && revision !== movementRevision && automaticMovement());
    })().catch(error => console.error(ID + " | Movement stealth update", error)).finally(() => {if (epoch === movementEpoch) {movementTask = null; moved.clear();}});
    return movementTask;
  });
  Hooks.on("preCreateChatMessage", message => {
    if (get("seekEnabled") === false) return;
    const context = message.flags?.pf2e?.context;
    if (context?.isReroll && context.kwmDetectionAction) {
      const details = nativeStealthDetails(message.flavor ?? "");
      message.updateSource({flavor: details.html,
        blind: true, whisper: game.users.filter(user => user.isGM).map(user => user.id)});
      return;
    }
    if (!seekAction(context)) return;
    message.updateSource({blind: true, whisper: game.users.filter(user => user.isGM).map(user => user.id)});
  });
  Hooks.on("createChatMessage", message => {if (authority() && get("stealthEnabled")) return enqueue(() => process(message));});
  const reportSubject = report => {
    if (report.action === "search" && canvas.ready) {
      const current = Array.from(canvas.scene.tokens).filter(token => token.actor?.uuid === report.actor);
      const selected = (canvas.tokens?.controlled ?? []).map(token => token.document).filter(token => current.includes(token));
      if (selected.length === 1) return selected[0];
      if (current.length === 1) return current[0];
    }
    return fromUuidSync(report.subject);
  };
  const render = (message, html) => {
    const root = typeof html?.querySelector==='function' ? html : html?.[0];
    if (!root) return;
    const report = message.getFlag(ID, "seekReport");
    const reroll = message.flags?.pf2e?.context?.isReroll;
    if (report && game.user.isGM) {
      const subject = reportSubject(report);
      const data = message.getFlag(ID, "seekAssessments")?.[subject ? keyOf(subject) : ""] ?? report;
      const updated = subject && message.getFlag(ID, "seekAssessments")?.[keyOf(subject)];
      if (subject && (!reroll || updated?.source === message.id)) {
        const summary = chatReportHTML(subject, data.action, data.total, data.rows);
        renderChatResult(root,summary);
        renderChatResult(root,game.modules.get(ID)?.api?.doors?.summary?.(data.doors??[])??'','.kwm-door-results');
      }
      if (subject) bindObserverHover(root, subject);
    }
    const searchCard = message.item?.slug === "search" || report?.action === "search" || reroll && report?.action === "seek";
    const subject = report?.subject ? reportSubject(report) : game.scenes.get(message.speaker?.scene)?.tokens.get(message.speaker?.token);
    if (!get("stealthEnabled") || get("searchEnabled") === false && report?.action !== "seek" || !searchCard || !subject || !(subject.actor.isOwner || game.user.isGM) || root.querySelector(".kwm-search-controls")) return;
    const controls = document.createElement("div"); controls.className = "kwm-search-controls";
    if (!report) {
      const roll = document.createElement("button"); roll.textContent = "Roll Search"; roll.type = "button";
      roll.addEventListener("click", () => startSearch(subject)); controls.append(roll);
    }
    if (game.user.isGM) {
      const update = document.createElement("button"); update.textContent = report?.action === "seek" ? "Update Seek" : "Update Search"; update.type = "button";
      update.addEventListener("click", () => enqueue(() => report?.action === "seek" ? process(message, {subject, recheck: true}) : updateSearch(subject))); controls.append(update);
    }
    (root.querySelector(".message-content") ?? root).append(controls);
  };
  Hooks.on("renderChatMessageHTML", render);
  Hooks.on("getSceneControlButtons", controls => {
    if (!game.user.isGM) return;
    const token = Array.isArray(controls) ? controls.find(group => ["token", "tokens"].includes(group.name)) : controls.tokens ?? controls.token;
    if (!token) return;
    const tool = {name: "kwm-update-stealth", title: "Update Stealth System", icon: "fa-solid fa-eye", visible: true,
      button: true, order: 99, onChange: () => enqueue(updateScene)};
    if (Array.isArray(token.tools)) {tool.onClick = tool.onChange; if (!token.tools.some(item => item.name === tool.name)) token.tools.push(tool);}
    else {(token.tools ??= {})[tool.name] = tool;}
  });
  Hooks.on("updateActor", (actor, change) => {
    // An exploration list change is not a request to roll any activity. In particular,
    // adding Scout alongside Search must not reroll Search or reapply other activities.
    // Only explicit action rolls and Update controls resolve detection.
    if (!authority() || !Object.hasOwn(change, "system.exploration") && !Object.hasOwn(change.system ?? {}, "exploration")) return;
    const pointer = actor.getFlag?.(ID, "searchRoll");
    if (!pointer?.active) return;
    const active = (actor.system?.exploration ?? []).some(id => actor.items?.get?.(id)?.slug === "search");
    if (!active) return enqueue(async()=>{await stopSearchCheck(actor);await actor.setFlag(ID, "searchRoll", {...pointer, active: false});});
  });
  Hooks.on('deleteItem',(item,options={})=>{
    if(options.kwmExplorationPreserve || options.kwmSearchInternal)return;
    const actor=item.actor??item.parent;
    if(!authority()||!actor||item.getFlag?.(ID,'explorationActivity')!=='search'&&!['kwm-activity-search','action-effect-search'].includes(item.slug??item.system?.slug))return;
    if((actor.itemTypes?.effect??[]).some(effect=>effect.id!==item.id&&effect.getFlag?.(ID,'explorationActivity')==='search'))return;
    return enqueue(async()=>{await stopSearchCheck(actor);const pointer=actor.getFlag?.(ID,'searchRoll');if(pointer?.active)await actor.setFlag(ID,'searchRoll',{...pointer,active:false});
      });
  });
  const module = game.modules.get(ID);
  module.api = {...module.api, rollSearch, startSearch, updateSearch: subject => enqueue(() => updateSearch(subject)), updateScene: () => enqueue(updateScene)};
  installHearingRipples();
  return {process, updateSearch, updateScene};
}
