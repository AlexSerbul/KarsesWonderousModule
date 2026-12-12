import {MODULE_ID as ID} from './settings.mjs';
const registrations=new WeakMap();
/** One managed chain per method, including multiple features in this package. */
export function chainMethod(object,key,path,adapt,type='MIXED'){
  if(typeof object?.[key]!=='function')return false;
  let methods=registrations.get(object);if(!methods)registrations.set(object,methods=new Map());
  const existing=methods.get(key);
  if(existing){if(!existing.adapters.includes(adapt))existing.adapters.push(adapt);return true;}
  const record={adapters:[adapt],chains:new WeakMap()};
  const run=function(next,...args){
    let chain=record.chains.get(next);
    if(!chain||chain.count!==record.adapters.length){chain={count:record.adapters.length,fn:record.adapters.reduce((fn,adapter)=>adapter(fn),next)};record.chains.set(next,chain);}
    return chain.fn.apply(this,args);
  };
  if(globalThis.libWrapper?.register)globalThis.libWrapper.register(ID,path.replace(/\[(\d+)\]/g,'["$1"]'),run,type);
  else {const original=object[key];object[key]=function(...args){return run.call(this,original,...args);};}
  methods.set(key,record);return true;
}
