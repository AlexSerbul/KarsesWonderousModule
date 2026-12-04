import {MODULE_ID as ID} from "./settings.mjs";

/** Elapsed-time accounting follows the user's working socialEncounterClock macro.
 * Keep browser timers called on globalThis, never rebound to this clock object. */
export class RealTimeClock {
  constructor({advance, now = () => performance.now(),
    schedule = (callback, delay) => globalThis.setInterval(callback, delay),
    cancel = timer => globalThis.clearInterval(timer)}) {
    Object.assign(this, {advance, now, schedule, cancel});
    this.running = false; this.pending = Promise.resolve();
  }
  start() {
    if (this.running) return;
    this.running = true; this.started = this.now(); this.advanced = 0;
    try {this.timer = this.schedule(() => this.tick().catch(error => console.error('Real Time could not advance world time', error)), 1000);}
    catch (error) {this.running = false; throw error;}
  }
  tick() {
    const elapsed = Math.floor((this.now() - this.started) / 1000);
    this.pending = this.pending.catch(() => {}).then(async () => {
      const seconds = elapsed - this.advanced;
      if (seconds > 0) {await this.advance(seconds); this.advanced = elapsed;}
    });
    return this.pending;
  }
  async stop() {
    if (!this.running) return this.pending;
    this.running = false; this.cancel(this.timer);
    return this.tick();
  }
}

export function installRealTime() {
  const channel = `module.${ID}`;
  const authority = () => game.user.isGM && game.users.activeGM?.id === game.user.id;
  // Ended/deactivated encounters can retain their round and therefore started=true.
  const prohibited = () => game.paused ? 'paused' : Array.from(game.combats ?? []).some(combat => combat.active && combat.started && !combat.ended) ? 'combat' : null;
  const clock = new RealTimeClock({advance: seconds => authority() ? game.time.advance(seconds) : Promise.resolve()});
  let running = false, requesting = false;
  const show = active => {running = active; ui.controls?.render();};
  const broadcast = () => {show(clock.running); game.socket.emit(channel, {type: "kwm-real-time-state", running: clock.running});};
  const stop = async () => {const pending = clock.stop(); broadcast(); await pending;};
  const toggle = async () => {
    if (clock.running) return stop();
    const blocked=prohibited();
    if (blocked) return ui.notifications.warn(blocked==='paused' ? "Unpause the world before starting Real Time." : "End the active encounter before starting Real Time.");
    clock.start(); broadcast();
  };
  const request = () => {
    if (authority()) return toggle();
    if (!game.users.activeGM) return ui.notifications.warn("An active GM is required for Real Time.");
    game.socket.emit(channel, {type: "kwm-real-time-request", user: game.user.id, stop: running});
    ui.notifications.info(running ? "Real Time stop requested." : "Real Time start requested from the GM.");
  };
  Hooks.once("ready", () => {
    game.socket.on(channel, async packet => {
      if (packet?.type === "kwm-real-time-state") {show(!!packet.running); return;}
      if (!authority()) return;
      if (packet?.type === "kwm-real-time-query") {broadcast(); return;}
      if (packet?.type !== "kwm-real-time-request") return;
      const user = game.users.get(packet.user); if (!user?.active) return;
      if (packet.stop) {if (clock.running) await stop(); return;}
      if (clock.running || requesting || prohibited()) return;
      requesting = true;
      try {
        const approved = await foundry.applications.api.DialogV2.confirm({window: {title: "Start Real Time?"},
          content: `<p>${foundry.utils.escapeHTML(user.name)} requests starting Real Time. World time will advance once per real second.</p>`});
        if (approved && authority() && !clock.running && !prohibited()) await toggle();
      } finally {requesting = false;}
    });
    if (authority()) broadcast(); else game.socket.emit(channel, {type: "kwm-real-time-query"});
  });
  const halt = () => {if (clock.running) stop().catch(console.error);};
  Hooks.on("pauseGame", paused => {if (paused) halt();});
  Hooks.on("combatStart", halt);
  Hooks.on("updateCombat", () => {if (prohibited()) halt();});
  Hooks.on("updateUser", () => {if (!authority()) halt();});
  Hooks.on("getSceneControlButtons", controls => {
    const token = Array.isArray(controls) ? controls.find(group => ["token", "tokens"].includes(group.name)) : controls.tokens ?? controls.token;
    if (!token) return;
    const tool = {name: "kwm-real-time", title: running ? "Stop Real Time" : "Start Real Time", icon: "fa-solid fa-clock",
      visible: true, button: true, order: 100, onChange: request};
    // v13 and v14 invoke BOTH callbacks when onChange and legacy onClick exist.
    // That emitted duplicate player requests and toggled GM starts straight off.
    if (Array.isArray(token.tools)) {
      const index = token.tools.findIndex(item => item.name === tool.name);
      if (index < 0) token.tools.push(tool); else token.tools[index] = tool;
    } else (token.tools ??= {})[tool.name] = tool;
  });
  Hooks.on("renderSceneControls", (app, html) => {
    const root = html?.[0] ?? html;
    const button = root?.querySelector?.('[data-tool="kwm-real-time"]');
    if (!button) return;
    button.classList.toggle("active", running);
    const icon = button.querySelector("i");
    if (icon) {const img = document.createElement("img"); img.src = "icons/svg/clockwork.svg"; img.alt = "";
      img.style.cssText = "width:24px;height:24px;border:0"; icon.replaceWith(img);}
  });
  game.keybindings.register(ID, "realTime", {name: "Real Time", hint: "Start (players request GM approval) or stop Real Time.",
    editable: [], restricted: false, onDown: () => {request(); return true;}});
}
