import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, validatedPreferences, loadPreferences, savePreferences } from '../dist/preferences.js';

test('preferences validate without touching or mutating the defaults',()=>{
 assert.deepEqual(validatedPreferences({track:'alpi',assists:'sim',trans:'manual',graphics:'balanced',muted:true,ghost:[1]}),
 {track:'alpi',assists:'sim',trans:'manual',graphics:'balanced',muted:true});
 assert.deepEqual(validatedPreferences({track:'typo',assists:6,trans:null,muted:'false'}),defaults);
 assert.notEqual(validatedPreferences(null),defaults);
});
test('missing local storage falls back without stopping setup',()=>{
 assert.deepEqual(loadPreferences(),defaults);
 assert.doesNotThrow(()=>savePreferences({}));
});

test('preferences round-trip without overwriting the best lap or ghost',()=>{
 const storage=new Map([['rosso-corsa/v1/lap/alpi/sim/manual','{"time":90.5,"record":[[1,2]]}']]);
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
 try{
  const prefs={track:'alpi',assists:'sim',trans:'manual',graphics:'high',muted:true};
  savePreferences(prefs);
  assert.deepEqual(loadPreferences(),prefs);
  assert.equal(storage.get('rosso-corsa/v1/lap/alpi/sim/manual'),'{"time":90.5,"record":[[1,2]]}');
 }finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;
 }
});
