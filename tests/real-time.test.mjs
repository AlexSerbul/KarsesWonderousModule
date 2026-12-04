import {test} from "node:test";
import assert from "node:assert/strict";
import {RealTimeClock, installRealTime} from "../scripts/real-time.mjs";

test('browser timers receive the global receiver, and the started clock advances world time', async () => {
  const saved = {setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval};
  let callback, cancelled = false, time = 0, advanced = 0;
  globalThis.setInterval = function(fn) {assert.equal(this, globalThis, 'Firefox Window.setInterval requires its Window receiver'); callback = fn; return 123;};
  globalThis.clearInterval = function(id) {assert.equal(this, globalThis, 'Firefox Window.clearInterval requires its Window receiver'); assert.equal(id, 123); cancelled = true;};
  try {
    const clock = new RealTimeClock({advance: async seconds => {advanced += seconds;}, now: () => time});
    clock.start(); assert.equal(clock.running, true); time = 3000; callback(); await clock.pending;
    assert.equal(advanced, 3); await clock.stop(); assert.equal(cancelled, true); assert.equal(clock.running, false);
  } finally {Object.assign(globalThis, saved);}
});

test('failed timer installation never leaves a phantom running clock', () => {
  const clock = new RealTimeClock({advance: async () => {}, schedule: () => {throw Error('browser rejected timer');}});
  assert.throws(() => clock.start(), /rejected timer/); assert.equal(clock.running, false);
});

test("Real Time serializes slow ticks, accounts for elapsed time, and flushes stop once", async () => {
  let time = 0, callback, cancelled = 0;
  const advances = [];
  const clock = new RealTimeClock({advance: async seconds => advances.push(seconds), now: () => time,
    schedule: fn => {callback = fn; return 1;}, cancel: () => cancelled++});
  clock.start(); clock.start();
  time = 1500; callback(); time = 3200; callback();
  await clock.stop(); await clock.stop();
  assert.deepEqual(advances, [1, 2]); assert.equal(cancelled, 1); assert.equal(clock.running, false);
  time = 10000; clock.start(); time = 11000; await clock.stop();
  assert.deepEqual(advances, [1, 2, 1]);
});

test("Real Time retries failed advances without counting them as completed", async () => {
  let time = 0, fail = true, advanced = 0;
  const clock = new RealTimeClock({advance: async seconds => {if (fail) throw Error("offline"); advanced += seconds;},
    now: () => time, schedule: () => 1, cancel: () => {}});
  clock.start(); time = 2000; await assert.rejects(clock.tick());
  fail = false; time = 4000; await clock.stop(); assert.equal(advanced, 4);
});

test("player control requests approval; active GM starts and pause/combat stop the clock", async () => {
  const hooks = new Map(), sent = [], advances = [], prompts = [];
  let receive, binding, approve = true;
  globalThis.Hooks = {on: (name, fn) => hooks.set(name, [...(hooks.get(name) ?? []), fn]),
    once: (name, fn) => hooks.set(name, [...(hooks.get(name) ?? []), fn])};
  const gm = {id: "gm", isGM: true, active: true}, player = {id: "pc", isGM: false, name: "Player", active: true};
  const users = new Map([[gm.id, gm], [player.id, player]]); users.activeGM = gm;
  globalThis.game = {user: player, users, paused: false, combats: [], time: {advance: async s => advances.push(s)},
    socket: {on: (_channel, fn) => {receive = fn;}, emit: (_channel, packet) => sent.push(packet)},
    keybindings: {register: (_id, _key, config) => {binding = config;}}};
  globalThis.ui = {controls: {render() {}}, notifications: {info() {}, warn() {}}};
  globalThis.foundry = {utils: {escapeHTML: s => s}, applications: {api: {DialogV2: {confirm: async config => {prompts.push(config); return approve;}}}}};
  installRealTime(); await hooks.get("ready")[0]();
  const controls = {tokens: {tools: {}}}; hooks.get("getSceneControlButtons")[0](controls);
  assert.equal(controls.tokens.tools["kwm-real-time"].visible, true); assert.equal(binding.restricted, false);
  const tool = controls.tokens.tools["kwm-real-time"];
  assert.equal(tool.onClick, undefined, 'v13/v14 must not dispatch both modern and legacy handlers');
  const before = sent.length;
  // Mirror native SceneControls: it invokes both callbacks if both are present.
  tool.onChange?.({}, true); tool.onClick?.(true);
  assert.equal(sent.length, before + 1); assert.equal(sent.at(-1).type, "kwm-real-time-request"); assert.equal(prompts.length, 0);
  game.user = gm;
  approve = false; await receive(sent.at(-1)); assert.equal(prompts.length, 1);
  approve = true; await receive({type: "kwm-real-time-request", user: "pc"});
  assert.equal(sent.at(-1).running, true);
  game.paused = true; hooks.get("pauseGame")[0](true); assert.equal(sent.at(-1).running, false);
  game.paused = false; await tool.onChange?.({}, true); await tool.onClick?.(true);
  assert.equal(sent.at(-1).running, true);
  hooks.get("combatStart")[0](); assert.equal(sent.at(-1).running, false);
  game.combats=[{active:false,started:true,round:8}];
  await tool.onChange({},true);assert.equal(sent.at(-1).running,true,'inactive encounter history must not block Real Time');
  hooks.get('updateCombat')[0](game.combats[0]);assert.equal(sent.at(-1).running,true,'editing an inactive encounter must not stop Real Time');
  await tool.onChange({},true);assert.equal(sent.at(-1).running,false);
  game.combats[0].active=true;await tool.onChange({},true);assert.equal(sent.at(-1).running,false,'a genuinely active started encounter still blocks Real Time');
  const legacy = {tokens: {tools: []}};
  hooks.get("getSceneControlButtons")[0](legacy); hooks.get("getSceneControlButtons")[0](legacy);
  assert.equal(legacy.tokens.tools.length, 1, 'repeated control preparation does not add duplicate buttons');
  await Promise.resolve();
});
