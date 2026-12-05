import {MODULE_ID as ID} from './settings.mjs';
const registrations=new WeakMap();
/** One managed chain per method, including multiple features in this package. */
export function chainMethod(object,key,path,adapt,type='MIXED'){
  if(typeof object?.[key]!=='function')return false;
  let methods=registrations.get(object);if(!methods)registrations.set(object,methods=new Map());
  const existing=methods.get(key);
  if(existing){if(!existing.adapters.includes(adapt))existing.adapters.push(adapt);return true;}
  const record={adapters:[adapt]};
  const run=function(next,...args){return record.adapters.reduce((fn,adapter)=>adapter(fn),next).apply(this,args);};
  if(globalThis.libWrapper?.register)globalThis.libWrapper.register(ID,path.replace(/\[(\d+)\]/g,'["$1"]'),run,type);
  else {const original=object[key];object[key]=function(...args){return run.call(this,original,...args);};}
  methods.set(key,record);return true;
}
