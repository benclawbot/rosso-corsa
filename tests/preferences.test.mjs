import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, lapStorageKey, validatedPreferences, loadPreferences, savePreferences } from '../dist/preferences.js';

test('preferences validate without touching or mutating the defaults',()=>{
 assert.deepEqual(validatedPreferences({track:'alpi',assists:'sim',trans:'manual',graphics:'balanced',muted:true,ghost:[1]}),
 {track:'alpi',assists:'sim',trans:'manual',graphics:'balanced',muted:true,cornerAssist:false,steering:'balanced'});
 assert.deepEqual(validatedPreferences({track:'typo',assists:6,trans:null,muted:'false'}),defaults);
 assert.notEqual(validatedPreferences(null),defaults);
});
test('missing local storage falls back without stopping setup',()=>{
 assert.deepEqual(loadPreferences(),defaults);
 assert.doesNotThrow(()=>savePreferences({}));
});

test('Build 08 settings gain Balanced without resetting the driver; bad presets cannot get stuck',()=>{
 const old={track:'costa',assists:'sport',trans:'manual',graphics:'high',muted:true,cornerAssist:true};
 for(const steering of [undefined,'raw','invalid',null,2])assert.deepEqual(
  validatedPreferences({...old,steering}),{...old,steering:'balanced'});
 for(const steering of ['gentle','balanced','quick'])assert.deepEqual(
  validatedPreferences({...old,steering}),{...old,steering});
});

test('preferences round-trip without overwriting the best lap or ghost',()=>{
 const storage=new Map([['rosso-corsa/v1/lap/alpi/sim/manual','{"time":90.5,"record":[[1,2]]}']]);
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
 try{
  const prefs={track:'alpi',assists:'sim',trans:'manual',graphics:'high',muted:true,cornerAssist:true,steering:'quick'};
  savePreferences(prefs);
  assert.deepEqual(loadPreferences(),prefs);
  assert.equal(storage.get('rosso-corsa/v1/lap/alpi/sim/manual'),'{"time":90.5,"record":[[1,2]]}');
 }finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;
 }
});

test('legacy times stay in the old corner-aided bucket and direct laps start separately',()=>{
 assert.equal(lapStorageKey('alpi','easy',true,true),'rosso-corsa/v1/lap/alpi/easy/auto');
 assert.equal(lapStorageKey('alpi','easy',true,false),'rosso-corsa/v1/lap/alpi/easy/auto/direct');
 assert.equal(lapStorageKey('alpi','sim',false,false),'rosso-corsa/v1/lap/alpi/sim/manual');
 assert.equal(validatedPreferences({assists:'easy'}).cornerAssist,false);
});
