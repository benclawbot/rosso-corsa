import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockstr, loadLap, saveLap, maxGhostSamples } from '../dist/lap-record.js';

const ghost=[[0,2,3,-1],[.18,3,4,1]];
function storage(t){
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const memory=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:memory});
  memory.getItem=k=>memory.get(k)??null;
  memory.setItem=(k,v)=>memory.set(k,v);
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage;});
  return memory;
}

test('lap time survives malformed samples without allowing unsafe interpolation',t=>{
  const memory=storage(t);
  for(const record of [null,[null,null],{},[ghost[0]],[ghost[0],[1,2,3]],[ghost[0],[.1,2,'3',4]],
    [ghost[0],[1,2,Infinity,4]],[ghost[0],[.2,1e308,2,3]],[ghost[0],ghost[0]],[[-1,1,1,1],ghost[1]],
    [...ghost].reverse(),[ghost[0],[92,1,2,3]],Array(maxGhostSamples+1).fill(ghost[0])]){
    memory.set('c',JSON.stringify({time:90,record}));
    assert.deepEqual(loadLap('c'),{time:90,record:[]});
  }
  memory.set('c','not JSON');
  assert.ok(Number.isNaN(loadLap('c').time));
  assert.equal(saveLap('c',90,ghost),true);
  assert.deepEqual(loadLap('c'),{time:90,record:ghost});
});

test('quota failure keeps only a session best, scoped to the same rules',t=>{
  const memory=storage(t),save=memory.setItem;
  assert.equal(saveLap('a',99,ghost),true);
  memory.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};
  assert.equal(saveLap('a',87,ghost),false);
  assert.equal(JSON.parse(memory.get('a')).time,99);
  assert.deepEqual(loadLap('a'),{time:87,record:ghost});
  assert.ok(Number.isNaN(loadLap('b').time));
  memory.setItem=save;
  assert.equal(saveLap('a',83,ghost),true);
  assert.equal(loadLap('a').time,83);
});

test('all clocks round the whole lap before splitting minutes from seconds',()=>{
  for(const [time,label] of [[0,'0:00.000'],[59.9994,'0:59.999'],[59.9996,'1:00.000'],[60,'1:00.000'],[119.9996,'2:00.000'],[NaN,'—']]){
    assert.equal(clockstr(time),label);
  }
});
