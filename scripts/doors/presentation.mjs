import {escapeHTML as escape} from '../stealth-ui.mjs';
const ACTIONS={open:['fa-door-open','Open','Open the door'],close:['fa-door-closed','Close','Close the door'],
  peek:['fa-eye','Peek Inside','Look through without opening'],pick:['fa-key','Pick a Lock','Use your thieves’ toolkit'],
  force:['fa-hammer','Force Open','Break through the lock'],lock:['fa-lock','Lock','Use an assigned key'],
  unlock:['fa-unlock','Unlock','Use an assigned key'],disable:['fa-tools','Disable a Device','Disarm the discovered trap']};
export function doorActionsHTML(actions){
  return actions.length?actions.map(action=>{const data=ACTIONS[action];if(!data)return '';
    return `<button type="button" class="kwm-door-action" data-door-action="${action}"><i class="fas ${data[0]}" inert></i><span><strong>${data[1]}</strong><small>${data[2]}</small></span><i class="fas fa-chevron-right" inert></i></button>`;
  }).join(''):'<p class="kwm-door-empty">No actions available.</p>';
}
export function doorMenuHTML(wall,token){
  const state=wall.ds===1?'Open':wall.ds===2?'Locked':'Closed';
  return `<section class="kwm-door-menu"><header><i class="fas fa-door-closed" inert></i><div><strong>Door interactions</strong><small>${escape(token.name??'Selected creature')} · <span data-door-state>${state}</span></small></div></header><section data-door-actions></section></section>`;
}
