import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deploymentState} from '../static/admin/deployment.js';
import {articleRecord,numberWarning,recount} from '../static/admin/numbering.js';
const path='content/wild/a.md';
const run=conclusion=>async()=>({workflow_runs:[{status:'completed',conclusion}]});
const offline=async()=>{throw Error('offline')};
function state(sha,read=async()=>'text',entries=[{path}],result='success',compare=async()=>({status:sha==='later'?'ahead':'behind'})){
  return deploymentState('new',{sha,entries},compare,run(result),path,'text',read);
}
test('wait for Pages even if build succeeded',async()=>{
  assert.equal(await state('old'),'waiting');
  assert.equal(await state('new'),'live');
});
test('failed build and unavailable APIs',async()=>{
  assert.equal(await state(null,offline,[],'failure'),'failed');
  assert.equal(await state('old',offline,[],'success',offline),'waiting');
  assert.equal(await state('new',offline),'waiting');
});
test('only the submitted article version counts as live',async()=>{
  assert.equal(await state('later',async(p,ref)=>{assert.equal(p,path);assert.equal(ref,'later');return 'text'}),'live');
  assert.equal(await state('later',async()=>'reverted',undefined,'failure'),'changed');
  assert.equal(await state('later',undefined,[]),'changed');
  assert.equal(await state('new',async()=>'different'),'changed');
});
test('backdating, deleting and changing dates warn without modifying the catalog',()=>{
  const entry=(name,date)=>articleRecord(name,name,'---\nslug: "/'+name+'"\nmuseum_hall: wild\ncategory: "LIVE夜记"\nspecimen: "001"\ndate: "'+date+'"\n---\n');
  const catalog={categories:{wild:['LIVE夜记']},categoryCodes:{'wild/LIVE夜记':'live'},entries:[entry('a','2026-04-04'),entry('b','2026-12-20')]};
  recount(catalog);
  assert.match(numberWarning(catalog,'c',entry('c','2025-01-01')),/wild-live-001 → wild-live-002/);
  assert.match(numberWarning(catalog,'a'),/wild-live-002 → wild-live-001/);
  assert.match(numberWarning(catalog,'b',entry('b','2024-01-01')),/2 篇/);
  assert.equal(numberWarning(catalog,'c',entry('c','2027-01-01')),'');
  assert.equal(catalog.entries[0].slug,'wild-live-001');
});
