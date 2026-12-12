import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chainMethod} from '../scripts/wrappers.mjs';
test('managed features register once and preserve another module chain, receiver, arguments and async return',async()=>{
 const old=globalThis.libWrapper,registered=[],events=[];let native=0;
 const object={tag:'receiver'};
 Object.defineProperty(object,'method',{configurable:true,get(){return function(value){native++;return this.tag+value;};},set(){assert.fail('do not replace a libWrapper-managed method directly');}});
 globalThis.libWrapper={register:(...args)=>registered.push(args)};
 try{
  const first=next=>async function(...args){events.push('first');return (await next.apply(this,args))+'A';};
  chainMethod(object,'method','test.method',first);
  chainMethod(object,'method','test.method',first);
  chainMethod(object,'method','test.method',next=>async function(...args){events.push('second');return (await next.apply(this,args))+'B';});
  assert.equal(registered.length,1);assert.equal(registered[0][3],'MIXED');
  const foreign=function(value){events.push('foreign');return object.method.call(this,value);};
  assert.equal(await registered[0][2].call(object,foreign,'!'),'receiver!AB');
  assert.deepEqual(events,['second','first','foreign']);assert.equal(native,1);
 }finally{if(old===undefined)delete globalThis.libWrapper;else globalThis.libWrapper=old;}
});
test('mixed managed adapters may cancel without calling the native chain',()=>{
 const old=globalThis.libWrapper;let handler,type;
 globalThis.libWrapper={register:(_id,_path,fn,kind)=>{handler=fn;type=kind;}};
 try{chainMethod({method(){}},'method','test.cancel',()=>()=>null);assert.equal(type,'MIXED');assert.equal(handler(()=>assert.fail('cancelled')),null);}
 finally{if(old===undefined)delete globalThis.libWrapper;else globalThis.libWrapper=old;}
});
test('without libWrapper the same features compose without losing this or return values',()=>{
 const old=globalThis.libWrapper;delete globalThis.libWrapper;
 try{const object={value:4,method(n){return this.value+n;}};chainMethod(object,'method','test.fallback',next=>function(n){return next.call(this,n)*2;});chainMethod(object,'method','test.fallback',next=>function(n){return next.call(this,n)+1;});assert.equal(object.method(3),15);}
 finally{if(old!==undefined)globalThis.libWrapper=old;}
});

test('numeric array paths use the quoted property syntax required by libWrapper',()=>{
 const old=globalThis.libWrapper;let path;
 globalThis.libWrapper={register:(_id,p)=>{path=p;assert.equal(p,'CONFIG.Dice.rolls["1"].prototype.toMessage');}};
 try{chainMethod({toMessage(){}},'toMessage','CONFIG.Dice.rolls[1].prototype.toMessage',next=>next);assert.ok(path);}
 finally{if(old===undefined)delete globalThis.libWrapper;else globalThis.libWrapper=old;}
});

test('wrapper adapters compile once per native continuation and rebuild only when the managed chain changes',()=>{const previous=globalThis.libWrapper;let run,built=0,outerBuilt=0,calls=0;globalThis.libWrapper={register:(_id,_path,handler)=>{run=handler;}};const object={method(){}};try{const adapter=next=>{built++;return function(n){return next.call(this,n)+this.extra;};};chainMethod(object,'method','audit.cached',adapter);const native=function(n){calls++;return n;};for(let i=0;i<1000;i++)assert.equal(run.call({extra:2},native,i),i+2);assert.equal(calls,1000);assert.equal(built,1);chainMethod(object,'method','audit.cached',adapter);assert.equal(run.call({extra:3},native,4),7);assert.equal(built,1);chainMethod(object,'method','audit.cached',next=>{outerBuilt++;return function(n){return next.call(this,n)*2;};});assert.equal(run.call({extra:3},native,4),14);assert.equal(built,2);assert.equal(outerBuilt,1);assert.equal(run.call({extra:3},n=>n+1,4),16);assert.equal(built,3);}finally{if(previous===undefined)delete globalThis.libWrapper;else globalThis.libWrapper=previous;}});
