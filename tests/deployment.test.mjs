import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deploymentState} from '../static/admin/deployment.js';
const compare=async()=>({status:'behind'});
const run=conclusion=>async()=>({workflow_runs:[{status:'completed',conclusion}]});
test('wait for Pages even if the build succeeded',async()=>{
  assert.equal(await deploymentState('new','old',compare,run('success')),'waiting');
  assert.equal(await deploymentState('new','new',compare,run('success')),'live');
});
test('failed build or unreachable API never confirms publication',async()=>{
  assert.equal(await deploymentState('new',null,compare,run('failure')),'failed');
  const offline=async()=>{throw Error('offline')};
  assert.equal(await deploymentState('new','old',offline,offline),'waiting');
});
test('later deployment can include the submitted revision',async()=>{
  assert.equal(await deploymentState('new','later',async()=>({status:'ahead'}),run('cancelled')),'live');
});
